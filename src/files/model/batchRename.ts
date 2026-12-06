import type { FilesEntry } from './types';

export type BatchRenameMode = 'replace' | 'add' | 'number';

export interface BatchRenameOptions {
  mode: BatchRenameMode;
  findText: string;
  replaceText: string;
  caseSensitive: boolean;
  prefix: string;
  suffix: string;
  baseName: string;
  startNumber: number;
  padDigits: number;
  preserveExtension: boolean;
}

export interface BatchRenamePreviewRow {
  path: string;
  originalName: string;
  nextName: string;
  changed: boolean;
  conflict: string | null;
}

export const DEFAULT_BATCH_RENAME_OPTIONS: BatchRenameOptions = {
  mode: 'add',
  findText: '',
  replaceText: '',
  caseSensitive: false,
  prefix: '',
  suffix: '',
  baseName: 'Fichier-',
  startNumber: 1,
  padDigits: 2,
  preserveExtension: true,
};

function splitNameAndExt(name: string, isDirectory: boolean): { stem: string; ext: string } {
  if (isDirectory) return { stem: name, ext: '' };
  if (name.startsWith('.') && name.indexOf('.', 1) === -1) {
    return { stem: name, ext: '' };
  }
  const dotIdx = name.lastIndexOf('.');
  if (dotIdx <= 0) return { stem: name, ext: '' };
  return {
    stem: name.slice(0, dotIdx),
    ext: name.slice(dotIdx),
  };
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Pure batch rename preview generator with conflict and invalid-name detection.
 */
export function computeBatchRenamePreview(
  entries: readonly Pick<FilesEntry, 'path' | 'name' | 'isDirectory'>[],
  opts: BatchRenameOptions
): BatchRenamePreviewRow[] {
  const rows: BatchRenamePreviewRow[] = entries.map((entry, idx) => {
    const { stem, ext } = opts.preserveExtension
      ? splitNameAndExt(entry.name, entry.isDirectory)
      : { stem: entry.name, ext: '' };

    let nextStem = stem;

    if (opts.mode === 'replace') {
      if (opts.findText) {
        const flags = opts.caseSensitive ? 'g' : 'gi';
        const re = new RegExp(escapeRegExp(opts.findText), flags);
        nextStem = stem.replace(re, opts.replaceText);
      }
    } else if (opts.mode === 'add') {
      nextStem = `${opts.prefix}${stem}${opts.suffix}`;
    } else if (opts.mode === 'number') {
      const seq = String(Math.max(0, opts.startNumber) + idx).padStart(
        Math.max(1, Math.min(6, opts.padDigits)),
        '0'
      );
      nextStem = `${opts.baseName}${seq}`;
    }

    const nextName = `${nextStem}${ext}`.trim();
    let conflict: string | null = null;
    if (!nextName || nextName === '.' || nextName === '..') {
      conflict = 'Nom invalide';
    } else if (nextName.includes('/') || nextName.includes('\\')) {
      conflict = 'Caractère interdit (/ ou \\)';
    }

    return {
      path: entry.path,
      originalName: entry.name,
      nextName,
      changed: nextName !== entry.name,
      conflict,
    };
  });

  // Detect duplicate target names within the same batch
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = row.nextName.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const row of rows) {
    if (!row.conflict && (counts.get(row.nextName.toLowerCase()) ?? 0) > 1) {
      row.conflict = 'Doublon dans le lot';
    }
  }

  return rows;
}
