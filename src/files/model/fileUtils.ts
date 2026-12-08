const formatI18nDateTime = (ts: number | string | Date, opts?: Intl.DateTimeFormatOptions) =>
  new Date(ts).toLocaleString(undefined, opts);
import type {
  FilesEntry,
  FilesSortDir,
  FilesSortKey,
} from './types';

export interface BreadcrumbSegment {
  label: string;
  path: string;
}

export interface ParsedSshPath {
  authority: string;
  remotePath: string;
}

/** True when `input` is a remote SSH URI (`ssh://<authority><remotePath>`). */
export function isSshPath(input: string): boolean {
  return input.trim().startsWith('ssh://');
}

/** Parse `ssh://<authority><remotePath>` into its authority and normalized POSIX remote path. */
export function parseSshPath(input: string): ParsedSshPath | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith('ssh://')) return null;
  const rest = trimmed.slice('ssh://'.length);
  if (!rest) return null;
  const slashIdx = rest.indexOf('/');
  const authority = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
  if (!authority) return null;
  const rawRemote = slashIdx === -1 ? '/' : rest.slice(slashIdx);
  const cleanRemote = rawRemote === '/' ? '/' : rawRemote.replace(/\/+$/, '') || '/';
  return { authority, remotePath: cleanRemote };
}

/** Normalize a POSIX or `ssh://` path by stripping trailing slashes (except root `/`). */
export function normalizePath(input: string): string {
  const trimmed = input.trim();
  if (!trimmed || trimmed === '/') return '/';
  const ssh = parseSshPath(trimmed);
  if (ssh) {
    return `ssh://${ssh.authority}${ssh.remotePath}`;
  }
  return trimmed.replace(/\/+$/, '');
}

/** Return the basename of a POSIX or `ssh://` path. */
export function baseName(input: string): string {
  const norm = normalizePath(input);
  const ssh = parseSshPath(norm);
  if (ssh) {
    if (ssh.remotePath === '/') return ssh.authority;
    const idx = ssh.remotePath.lastIndexOf('/');
    return idx === -1 ? ssh.remotePath : ssh.remotePath.slice(idx + 1);
  }
  if (norm === '/') return '/';
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? norm : norm.slice(idx + 1);
}

/** Return the parent directory of a POSIX or `ssh://` path (or null if already at root). */
export function parentPath(input: string): string | null {
  const norm = normalizePath(input);
  const ssh = parseSshPath(norm);
  if (ssh) {
    if (ssh.remotePath === '/') return null;
    const idx = ssh.remotePath.lastIndexOf('/');
    const parentRemote = idx <= 0 ? '/' : ssh.remotePath.slice(0, idx);
    return `ssh://${ssh.authority}${parentRemote}`;
  }
  if (norm === '/') return null;
  const idx = norm.lastIndexOf('/');
  if (idx <= 0) return '/';
  return norm.slice(0, idx);
}

/** True when `candidate` equals `ancestor` or is strictly inside `ancestor`. */
export function isPathInside(candidate: string, ancestor: string): boolean {
  const normCand = normalizePath(candidate);
  const normAnc = normalizePath(ancestor);
  if (normCand === normAnc) return true;
  const sshCand = parseSshPath(normCand);
  const sshAnc = parseSshPath(normAnc);
  if (sshCand || sshAnc) {
    if (!sshCand || !sshAnc || sshCand.authority !== sshAnc.authority) return false;
    if (sshAnc.remotePath === '/') return sshCand.remotePath.startsWith('/');
    return sshCand.remotePath.startsWith(`${sshAnc.remotePath}/`);
  }
  if (normAnc === '/') return normCand.startsWith('/');
  return normCand.startsWith(`${normAnc}/`);
}

/**
 * Compute the ordered list of directory paths to render as Miller columns
 * starting from `rootPath` down to `currentPath`.
 * If `currentPath` is not inside `rootPath`, falls back to `[currentPath]`.
 */
export function computeMillerColumnPaths(rootPath: string, currentPath: string): string[] {
  const normRoot = normalizePath(rootPath);
  const normCurrent = normalizePath(currentPath);

  if (!isPathInside(normCurrent, normRoot)) {
    return [normCurrent];
  }
  if (normRoot === normCurrent) {
    return [normRoot];
  }

  const sshRoot = parseSshPath(normRoot);
  const sshCurrent = parseSshPath(normCurrent);
  if (sshRoot && sshCurrent) {
    const relative = sshRoot.remotePath === '/'
      ? sshCurrent.remotePath.slice(1)
      : sshCurrent.remotePath.slice(sshRoot.remotePath.length + 1);
    const parts = relative.split('/').filter(Boolean);
    const columns: string[] = [normRoot];
    let acc = sshRoot.remotePath === '/' ? '' : sshRoot.remotePath;
    for (const part of parts) {
      acc = `${acc}/${part}`;
      columns.push(`ssh://${sshRoot.authority}${acc}`);
    }
    return columns;
  }

  const relative = normRoot === '/'
    ? normCurrent.slice(1)
    : normCurrent.slice(normRoot.length + 1);
  const parts = relative.split('/').filter(Boolean);

  const columns: string[] = [normRoot];
  let acc = normRoot === '/' ? '' : normRoot;
  for (const part of parts) {
    acc = `${acc}/${part}`;
    columns.push(acc);
  }
  return columns;
}

/** Build clickable breadcrumb segments, shortening `$HOME` to `~` when applicable. */
export function buildBreadcrumbs(path: string, homePath?: string): BreadcrumbSegment[] {
  const normPath = normalizePath(path);
  const ssh = parseSshPath(normPath);
  if (ssh) {
    const rootUri = `ssh://${ssh.authority}/`;
    const segments: BreadcrumbSegment[] = [{ label: `SSH · ${ssh.authority}`, path: rootUri }];
    if (ssh.remotePath === '/') return segments;
    let acc = '';
    for (const part of ssh.remotePath.split('/').filter(Boolean)) {
      acc = `${acc}/${part}`;
      segments.push({ label: part, path: `ssh://${ssh.authority}${acc}` });
    }
    return segments;
  }

  const normHome = homePath ? normalizePath(homePath) : '';

  if (normHome && isPathInside(normPath, normHome)) {
    const segments: BreadcrumbSegment[] = [{ label: '~', path: normHome }];
    if (normPath === normHome) return segments;
    const rel = normPath.slice(normHome.length + 1);
    let acc = normHome;
    for (const part of rel.split('/').filter(Boolean)) {
      acc = `${acc}/${part}`;
      segments.push({ label: part, path: acc });
    }
    return segments;
  }

  if (normPath === '/') {
    return [{ label: '/', path: '/' }];
  }

  const parts = normPath.split('/').filter(Boolean);
  const segments: BreadcrumbSegment[] = [];
  let acc = '';
  for (const part of parts) {
    acc = `${acc}/${part}`;
    segments.push({ label: part, path: acc });
  }
  return segments;
}

/** Format byte sizes into human-readable French units. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} o`;
  const units = ['Ko', 'Mo', 'Go', 'To'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  const formatted = value >= 10 ? value.toFixed(0) : value.toFixed(1);
  return `${formatted.replace('.', ',')} ${units[unitIdx]}`;
}

/** Format epoch ms into a compact local date/time string. */
export function formatDateTime(ms?: number | null): string {
  if (!ms) return '—';
  return formatI18nDateTime(ms, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const KIND_LABELS: Record<string, string> = {
  folder: 'Dossier',
  image: 'Image',
  code: 'Code source',
  text: 'Document texte',
  pdf: 'Document PDF',
  audio: 'Audio',
  video: 'Vidéo',
  archive: 'Archive',
  app: 'Application',
  file: 'Fichier',
};

export function formatKindLabel(entry: FilesEntry): string {
  const base = KIND_LABELS[entry.kind] ?? 'Fichier';
  if (!entry.isDirectory && entry.extension) {
    return `${base} (${entry.extension.toUpperCase()})`;
  }
  return base;
}

/** Filter and sort directory entries, keeping folders first on name/kind sort. */
export function filterAndSortEntries(
  entries: FilesEntry[],
  opts: {
    query: string;
    showHidden: boolean;
    sortKey: FilesSortKey;
    sortDir: FilesSortDir;
  }
): FilesEntry[] {
  const q = opts.query.trim().toLowerCase();
  const filtered = entries.filter((entry) => {
    if (!opts.showHidden && entry.isHidden) return false;
    if (q && !entry.name.toLowerCase().includes(q)) return false;
    return true;
  });

  const dirFactor = opts.sortDir === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    // Always keep folders grouped before files
    if (a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1;
    }

    let cmp = 0;
    switch (opts.sortKey) {
      case 'name':
        cmp = a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' });
        break;
      case 'modified':
        cmp = (a.modifiedMs ?? 0) - (b.modifiedMs ?? 0);
        break;
      case 'size':
        cmp = a.size - b.size;
        break;
      case 'kind':
        cmp = a.kind.localeCompare(b.kind, 'fr') ||
          (a.extension ?? '').localeCompare(b.extension ?? '', 'fr');
        break;
    }

    if (cmp !== 0) return cmp * dirFactor;
    return a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' });
  });
}
