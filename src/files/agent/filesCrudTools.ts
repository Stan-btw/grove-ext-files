/**
 * Files agent tools — safe CRUD & organisation.
 *
 * These wrap the already-implemented `window.grove.files` Rust commands instead
 * of letting the model improvise with `write_file`/`execute_command`. Every
 * confirmation message includes the real resulting absolute path(s), which is
 * what keeps small local models from hallucinating a move that never happened.
 */
import type { ToolDef } from '../../types';
import { argString } from '../../ui/toolShared';
import type { FileTag } from '../model/types';
import { baseName, formatBytes, parentPath } from '../model/fileUtils';
import { FINDER_TAG_COLORS } from '../model/tags';
import {
  argBoolean,
  argStringArray,
  clampTagColor,
  errorMessage,
  fileAccessError,
  formatTagList,
} from './filesShared';

/** Verify a destination folder exists (and optionally create its last segment). */
async function ensureDestination(path: string, create: boolean): Promise<string | null> {
  try {
    const resolved = await window.grove.files.resolvePath(path);
    if (!resolved.isDirectory) return `"${path}" exists but is not a folder.`;
    return null;
  } catch {
    if (!create) {
      return `Destination folder "${path}" does not exist. Pass "create_dest": true to create it.`;
    }
    const parent = parentPath(path);
    const name = baseName(path);
    if (!parent || !name || parent === path) {
      return `Cannot infer how to create "${path}". Pass an absolute folder path.`;
    }
    try {
      await window.grove.files.createDir(parent, name);
      return null;
    } catch (err) {
      return `Could not create destination folder "${path}": ${errorMessage(err)}`;
    }
  }
}

interface RenameItem {
  path: string;
  newName: string;
}

function parseRenameItems(args: Record<string, unknown>): RenameItem[] {
  let raw = args.items ?? args.renames ?? args.files;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  const items: RenameItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const path = String(
      record.path ?? record.old_path ?? record.oldPath ?? record.source ?? ''
    ).trim();
    const newName = String(
      record.new_name ?? record.newName ?? record.name ?? record.to ?? ''
    ).trim();
    if (path && newName) items.push({ path, newName });
  }
  return items;
}

function inferTagColor(name: string): number {
  const preset = FINDER_TAG_COLORS.find(
    (color) => color.defaultName.toLowerCase() === name.trim().toLowerCase()
  );
  return preset?.code ?? 0;
}

function parseTags(raw: unknown): FileTag[] {
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => ({ name, color: inferTagColor(name) }));
  }
  if (!Array.isArray(raw)) return [];
  const tags: FileTag[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim()) {
      const name = item.trim();
      tags.push({ name, color: inferTagColor(name) });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const name = String(record.name ?? record.tag ?? record.title ?? '').trim();
    if (!name) continue;
    const hasColor = record.color !== undefined && record.color !== null;
    tags.push({
      name,
      color: hasColor ? clampTagColor(record.color) : inferTagColor(name),
    });
  }
  return tags;
}

export const filesCrudTools: ToolDef[] = [
  {
    name: 'files_create_dir',
    category: 'file',
    promptLine:
      'files_create_dir {"parent_dir": "/absolute/parent", "name": "Factures"} — create one folder (or pass {"path": "/absolute/parent/Factures"}).',
    parameters: {
      type: 'object',
      properties: {
        parent_dir: { type: 'string', description: 'Absolute parent folder path.' },
        name: { type: 'string', description: 'New folder name (no slashes).' },
        path: { type: 'string', description: 'Alternative: full absolute folder path.' },
      },
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      let parent = argString(args, 'parent_dir', 'parentDir', 'parent', 'dir');
      let name = argString(args, 'name', 'folder_name', 'folderName');
      const fullPath = argString(args, 'path');
      if (fullPath) {
        if (!fullPath.startsWith('/')) {
          return 'files_create_dir: "path" must be an absolute path.';
        }
        parent = parentPath(fullPath) ?? parent;
        name = baseName(fullPath);
      }
      if (!parent || !name) {
        return 'files_create_dir requires "parent_dir" + "name", or an absolute "path".';
      }
      if (name.includes('/') || name.includes('\\')) {
        return 'files_create_dir: "name" must be a simple folder name without slashes.';
      }
      try {
        const entry = await window.grove.files.createDir(parent, name);
        return `Created folder ${entry.path}.`;
      } catch (err) {
        return `Error creating folder "${name}" in ${parent}: ${errorMessage(err)}`;
      }
    },
  },
  {
    name: 'files_move',
    category: 'file',
    promptLine:
      'files_move {"sources": ["/absolute/a.txt", "/absolute/b.pdf"], "dest_dir": "/absolute/Factures", "create_dest": true} — move files/folders without overwriting (unique names on collision).',
    parameters: {
      type: 'object',
      properties: {
        sources: {
          type: 'array',
          items: { type: 'string' },
          description: 'Absolute paths of the items to move.',
        },
        dest_dir: { type: 'string', description: 'Absolute destination folder.' },
        create_dest: {
          type: 'boolean',
          description: 'Create dest_dir when it does not exist (default false).',
        },
      },
      required: ['sources', 'dest_dir'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const sources = argStringArray(args, 'sources', 'source', 'paths', 'path');
      const destDir = argString(args, 'dest_dir', 'destDir', 'destination', 'dest', 'into');
      if (sources.length === 0 || !destDir) {
        return 'files_move requires "sources" (array of absolute paths) and "dest_dir".';
      }
      const normalizedDest = destDir.replace(/\/+$/, '') || '/';
      const toMove = sources.filter((src) => {
        const cleanSrc = src.replace(/\/+$/, '');
        const idx = cleanSrc.lastIndexOf('/');
        const parent = idx > 0 ? cleanSrc.slice(0, idx) : '/';
        return parent !== normalizedDest && cleanSrc !== normalizedDest;
      });
      if (toMove.length === 0) {
        return `Error: all source item(s) are already in ${destDir}, so nothing was moved. Use files_rename to rename an item, or files_trash to move it to the Trash.`;
      }
      const createDest = argBoolean(args, 'create_dest', 'createDest');
      const destError = await ensureDestination(destDir, createDest);
      if (destError) return destError;
      try {
        const moved = await window.grove.files.move(toMove, destDir);
        const lines = moved.map((entry) => `- ${entry.path}`);
        return `Moved ${moved.length} item(s) to ${destDir}:\n${lines.join('\n')}`;
      } catch (err) {
        return `Error moving ${toMove.length} item(s) to ${destDir}: ${errorMessage(err)} Nothing was overwritten.`;
      }
    },
  },
  {
    name: 'files_copy',
    category: 'file',
    promptLine:
      'files_copy {"sources": ["/absolute/a.txt"], "dest_dir": "/absolute/Backup", "create_dest": false} — copy files/folders into a destination folder.',
    parameters: {
      type: 'object',
      properties: {
        sources: {
          type: 'array',
          items: { type: 'string' },
          description: 'Absolute paths of the items to copy.',
        },
        dest_dir: { type: 'string', description: 'Absolute destination folder.' },
        create_dest: {
          type: 'boolean',
          description: 'Create dest_dir when it does not exist (default false).',
        },
      },
      required: ['sources', 'dest_dir'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const sources = argStringArray(args, 'sources', 'source', 'paths', 'path');
      const destDir = argString(args, 'dest_dir', 'destDir', 'destination', 'dest', 'into');
      if (sources.length === 0 || !destDir) {
        return 'files_copy requires "sources" (array of absolute paths) and "dest_dir".';
      }
      const createDest = argBoolean(args, 'create_dest', 'createDest');
      const destError = await ensureDestination(destDir, createDest);
      if (destError) return destError;
      try {
        const copied = await window.grove.files.copy(sources, destDir);
        const lines = copied.map((entry) => `- ${entry.path}`);
        return `Copied ${copied.length} item(s) to ${destDir}:\n${lines.join('\n')}`;
      } catch (err) {
        return `Error copying ${sources.length} item(s) to ${destDir}: ${errorMessage(err)}`;
      }
    },
  },
  {
    name: 'files_rename',
    category: 'file',
    promptLine:
      'files_rename {"path": "/absolute/old.md", "new_name": "new.md"} — rename a file/folder in place (new_name is a simple name, no path).',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute path of the item to rename.' },
        new_name: { type: 'string', description: 'New simple name, including extension.' },
      },
      required: ['path', 'new_name'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const path = argString(args, 'path', 'file', 'source');
      const newName = argString(args, 'new_name', 'newName', 'name', 'to');
      if (!path || !newName) return 'files_rename requires "path" and "new_name".';
      if (newName.includes('/')) {
        return 'files_rename: "new_name" must be a simple name without "/". Use files_move to change folders.';
      }
      try {
        const entry = await window.grove.files.rename(path, newName);
        return `Renamed ${path} -> ${entry.path}.`;
      } catch (err) {
        return `Error renaming ${path}: ${errorMessage(err)}`;
      }
    },
  },
  {
    name: 'files_batch_rename',
    category: 'file',
    promptLine:
      'files_batch_rename {"items": [{"path": "/absolute/a.txt", "new_name": "01-a.txt"}]} — rename several files/folders in one call; returns successes and per-item errors.',
    parameters: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Absolute current path.' },
              new_name: { type: 'string', description: 'New simple name.' },
            },
            required: ['path', 'new_name'],
            additionalProperties: true,
          },
          description: 'List of {path, new_name} pairs.',
        },
      },
      required: ['items'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const items = parseRenameItems(args);
      if (items.length === 0) {
        return 'files_batch_rename requires "items": [{"path": "...", "new_name": "..."}].';
      }
      try {
        const result = await window.grove.files.batchRename(
          items.map((item) => ({ path: item.path, newName: item.newName }))
        );
        const lines = [`Renamed ${result.renamed.length} of ${items.length} item(s):`];
        for (const entry of result.renamed) lines.push(`- ${entry.path}`);
        if (result.errors.length > 0) {
          lines.push('Errors:');
          for (const error of result.errors) lines.push(`- ${error}`);
        }
        return lines.join('\n');
      } catch (err) {
        return `Error batch-renaming: ${errorMessage(err)}`;
      }
    },
  },
  {
    name: 'files_trash',
    category: 'file',
    promptLine:
      'files_trash {"paths": ["/absolute/file.txt"], "confirmed": false} — move items to the macOS Trash (never a permanent rm); asks for confirmation when several items are targeted.',
    parameters: {
      type: 'object',
      properties: {
        paths: {
          type: 'array',
          items: { type: 'string' },
          description: 'Absolute paths to move to the Trash.',
        },
        confirmed: {
          type: 'boolean',
          description: 'Set true to skip the confirmation prompt for multi-item trashing.',
        },
      },
      required: ['paths'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const paths = argStringArray(args, 'paths', 'path', 'files', 'sources');
      if (paths.length === 0) return 'files_trash requires "paths" (array of absolute paths).';

      const confirmed = argBoolean(args, 'confirmed', 'confirm');
      if (paths.length > 1 && !confirmed) {
        if (typeof window.confirm !== 'function') {
          return 'files_trash: multiple paths need explicit confirmation. Retry with "confirmed": true.';
        }
        const ok = window.confirm(
          `Move ${paths.length} item(s) to the Trash?\n\n${paths.slice(0, 10).join('\n')}${paths.length > 10 ? '\n…' : ''}`
        );
        if (!ok) return 'Trash cancelled by the user. Nothing was deleted.';
      }

      const trashed: string[] = [];
      const failed: string[] = [];
      for (const path of paths) {
        try {
          await window.grove.files.trash(path);
          trashed.push(path);
        } catch (err) {
          failed.push(`${path}: ${errorMessage(err)}`);
        }
      }
      const lines: string[] = [];
      if (trashed.length > 0) {
        lines.push(`Moved ${trashed.length} item(s) to the macOS Trash:`);
        for (const path of trashed) lines.push(`- ${path}`);
      }
      if (failed.length > 0) {
        lines.push('Some items could not be trashed:');
        for (const error of failed) lines.push(`- ${error}`);
      }
      return lines.join('\n') || 'Nothing was trashed.';
    },
  },
  {
    name: 'files_set_tags',
    category: 'file',
    promptLine:
      'files_set_tags {"path": "/absolute/file.pdf", "tags": [{"name": "Important", "color": 6}]} — replace a file\'s macOS Finder tags (colors: 1 gray, 2 green, 3 purple, 4 blue, 5 yellow, 6 red, 7 orange).',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute path of the item.' },
        tags: {
          type: 'array',
          description: 'Tag list; each item is a name string or {name, color}.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Tag name.' },
              color: { type: 'integer', description: 'macOS color code 0–7 (optional).' },
            },
            required: ['name'],
            additionalProperties: true,
          },
        },
      },
      required: ['path', 'tags'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const path = argString(args, 'path', 'file', 'target');
      if (!path) return 'files_set_tags requires "path".';
      const tags = parseTags(args.tags ?? args.tag);
      if (tags.length === 0) {
        return 'files_set_tags requires "tags" (e.g. [{"name": "Important", "color": 6}]).';
      }
      try {
        const applied = await window.grove.files.setTags(path, tags);
        return `Tags for ${path}: ${formatTagList(applied)}.`;
      } catch (err) {
        return `Error setting tags on ${path}: ${errorMessage(err)}`;
      }
    },
  },
  {
    name: 'files_compress_zip',
    category: 'file',
    promptLine:
      'files_compress_zip {"sources": ["/absolute/a", "/absolute/b"], "dest_dir": "/absolute", "archive_name": "Archive"} — compress files/folders into a .zip archive.',
    parameters: {
      type: 'object',
      properties: {
        sources: {
          type: 'array',
          items: { type: 'string' },
          description: 'Absolute paths of the items to compress.',
        },
        dest_dir: {
          type: 'string',
          description: 'Absolute folder where the .zip is written (defaults to the first source parent).',
        },
        archive_name: {
          type: 'string',
          description: 'Archive base name without .zip (optional).',
        },
      },
      required: ['sources'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const sources = argStringArray(args, 'sources', 'source', 'paths', 'path');
      if (sources.length === 0) {
        return 'files_compress_zip requires "sources" (array of absolute paths).';
      }
      const destDir = argString(args, 'dest_dir', 'destDir', 'destination', 'dest') ||
        parentPath(sources[0]) ||
        '';
      if (!destDir) return 'files_compress_zip: could not infer "dest_dir".';
      const archiveName = argString(args, 'archive_name', 'archiveName', 'name');
      try {
        const entry = await window.grove.files.compressZip(
          sources,
          destDir,
          archiveName || undefined
        );
        return `Created archive ${entry.path} (${formatBytes(entry.size)}) from ${sources.length} item(s).`;
      } catch (err) {
        return `Error creating archive in ${destDir}: ${errorMessage(err)}`;
      }
    },
  },
];
