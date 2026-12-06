/**
 * Files agent tools — rich inspection & discovery.
 *
 * `files_inspect` is the one-call answer to "what is this path?": for a file it
 * reports metadata + a text excerpt (or points at `files_describe_image`); for
 * a folder it lists children, category counts, and auto-reads up to three key
 * entry files (README, package.json, Cargo.toml…) so small models can describe
 * a whole project without a second round-trip.
 */
import type { ToolDef } from '../../types';
import { argString } from '../../ui/toolShared';
import type { FilesEntry, FilesPreview, FilesResolvedPath } from '../model/types';
import {
  clip,
  errorMessage,
  fileAccessError,
  formatEntryList,
  formatEntrySummary,
  formatTagList,
  summarizeKinds,
} from './filesShared';

const DIRECTORY_CHILD_LIMIT = 60;
const FILE_EXCERPT_CHARS = 4_000;
const KEY_FILE_EXCERPT_CHARS = 1_200;
const MAX_KEY_FILES = 3;

/** Entry files read automatically when inspecting a folder (lowercase names). */
const KEY_FILES = [
  'readme.md',
  'readme.txt',
  'readme',
  'package.json',
  'cargo.toml',
  'pyproject.toml',
  'requirements.txt',
  'config.json',
  'tsconfig.json',
  'docker-compose.yml',
  'docker-compose.yaml',
  'makefile',
];

function isKeyFile(entry: FilesEntry): boolean {
  if (entry.isDirectory) return false;
  const lower = entry.name.toLowerCase();
  return KEY_FILES.includes(lower) || lower.startsWith('readme.');
}

function keyFileRank(entry: FilesEntry): number {
  const lower = entry.name.toLowerCase();
  const idx = KEY_FILES.indexOf(lower);
  return idx === -1 ? KEY_FILES.length : idx;
}

async function describeFile(
  resolved: FilesResolvedPath,
  preview: FilesPreview,
  tagsText: string
): Promise<string> {
  const entry = resolved.entry;
  const lines = [`File: ${entry.name}`, `Path: ${resolved.path}`, formatEntrySummary(entry)];
  lines.push(`Finder tags: ${tagsText}`);
  if (preview.mimeType) lines.push(`MIME: ${preview.mimeType}`);

  if (preview.kind === 'image') {
    lines.push(
      'Content: raster image. Call files_describe_image {"path": "' +
        resolved.path +
        '"} to inspect it visually, or use files_search_images to find an image by description.'
    );
  } else if (preview.kind === 'binary') {
    lines.push('Content: binary file (not text). Use a dedicated viewer/converter if needed.');
  } else if (preview.kind === 'too_large') {
    lines.push('Content: file is too large to preview in Grove.');
  } else if (typeof preview.text === 'string') {
    const totalLines = preview.lineCount ?? preview.text.split('\n').length;
    lines.push(`Lines: ${totalLines}${preview.truncated ? ' (preview truncated)' : ''}`);
    lines.push('--- content excerpt ---');
    lines.push(clip(preview.text, FILE_EXCERPT_CHARS));
  } else {
    lines.push('Content: no textual preview available.');
  }
  return lines.join('\n');
}

async function collectKeyFileExcerpts(dirPath: string, entries: FilesEntry[]): Promise<string[]> {
  const candidates = entries
    .filter((entry) => !entry.isHidden && isKeyFile(entry))
    .sort((a, b) => keyFileRank(a) - keyFileRank(b))
    .slice(0, MAX_KEY_FILES);
  if (candidates.length === 0) return [];

  const sections: string[] = [];
  for (const entry of candidates) {
    try {
      const preview = await window.grove.files.preview(entry.path);
      if (typeof preview.text !== 'string' || !preview.text.trim()) continue;
      sections.push(`### ${entry.name} (excerpt from ${dirPath})`);
      sections.push(clip(preview.text.trim(), KEY_FILE_EXCERPT_CHARS));
    } catch {
      // A key file may be unreadable (permissions); skip it silently.
    }
  }
  return sections;
}

async function describeDirectory(resolved: FilesResolvedPath, tagsText: string): Promise<string> {
  const entries = await window.grove.files.listDir(resolved.path);
  const visible = entries.filter((entry) => !entry.isHidden);
  const directories = visible.filter((entry) => entry.isDirectory).length;
  const files = visible.length - directories;

  const lines = [
    `Folder: ${resolved.entry.name}`,
    `Path: ${resolved.path}`,
    `Children: ${visible.length} (${directories} folder(s), ${files} file(s))`,
  ];
  if (resolved.entry.createdMs || resolved.entry.modifiedMs) {
    lines.push(formatEntrySummary(resolved.entry));
  }
  lines.push(`Finder tags: ${tagsText}`);
  if (visible.length > 0) lines.push(`Categories: ${summarizeKinds(visible)}`);

  // Folders first, then files, so the shape of the folder is obvious at a glance.
  const ordered = [
    ...visible.filter((entry) => entry.isDirectory),
    ...visible.filter((entry) => !entry.isDirectory),
  ];
  lines.push('Contents:');
  lines.push(formatEntryList(ordered, DIRECTORY_CHILD_LIMIT));

  const excerpts = await collectKeyFileExcerpts(resolved.path, visible);
  if (excerpts.length > 0) {
    lines.push('', 'Key entry files (read automatically):');
    lines.push(...excerpts);
  }

  lines.push(
    '',
    'Next steps: use files_inspect on a child path for details, files_move/files_copy to organise, or files_search_images to find a picture.'
  );
  return lines.join('\n');
}

export const filesInspectTools: ToolDef[] = [
  {
    name: 'files_inspect',
    category: 'file',
    promptLine:
      'files_inspect {"path": "/absolute/path"} — inspect a file (metadata, tags, text excerpt) or a folder (children, category counts, key entry files auto-read). Use this instead of read_file on a directory.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute path to the file or folder.' },
      },
      required: ['path'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const rawPath = argString(args, 'path', 'file', 'dir', 'directory');
      if (!rawPath) return 'files_inspect requires a "path" argument (absolute path).';

      try {
        const resolved = await window.grove.files.resolvePath(rawPath);
        const [tags, preview] = await Promise.all([
          window.grove.files.getTags(resolved.path).catch(() => []),
          window.grove.files.preview(resolved.path),
        ]);
        const tagsText = formatTagList(tags);
        if (resolved.isDirectory) return await describeDirectory(resolved, tagsText);
        return await describeFile(resolved, preview, tagsText);
      } catch (err) {
        return `Error inspecting ${rawPath}: ${errorMessage(err)}`;
      }
    },
  },
  {
    name: 'files_smart_query',
    category: 'file',
    promptLine:
      'files_smart_query {"kind": "recent|images|large"} — list Spotlight smart-folder results: recently modified files, all images, or files larger than 50 MB.',
    parameters: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          enum: ['recent', 'images', 'large'],
          description: 'Smart folder kind: recent (7 days), images, or large (> 50 MB).',
        },
      },
      required: ['kind'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const raw = argString(args, 'kind', 'type', 'query').toLowerCase();
      const kind = raw === 'image' ? 'images' : raw === 'screenshots' ? 'images' : raw;
      if (!['recent', 'images', 'large'].includes(kind)) {
        return 'files_smart_query requires "kind" to be one of: recent, images, large.';
      }
      try {
        const entries = await window.grove.files.smartQuery(
          kind as 'recent' | 'images' | 'large'
        );
        if (entries.length === 0) return `No files found for smart query "${kind}".`;
        return `Smart query "${kind}": ${entries.length} result(s)\n${formatEntryList(entries, 40, true)}`;
      } catch (err) {
        return `Error running smart query "${kind}": ${errorMessage(err)}`;
      }
    },
  },
  {
    name: 'files_locations',
    category: 'file',
    promptLine:
      'files_locations {} — list the standard folders (Home, Desktop, Documents, Downloads, volumes) with their absolute paths and disk space.',
    parameters: { type: 'object', properties: {}, additionalProperties: true },
    execute: async (_args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      try {
        const [locations, disk] = await Promise.all([
          window.grove.files.getLocations(),
          window.grove.files.getDiskInfo().catch(() => null),
        ]);
        const lines = ['Standard locations:'];
        if (locations.length === 0) lines.push('(none)');
        for (const location of locations) {
          lines.push(`- ${location.label} (${location.kind}): ${location.path}`);
        }
        if (disk) {
          lines.push(
            '',
            `Disk: ${disk.name} — ${(disk.availableBytes / 1_073_741_824).toFixed(1)} GB free of ${(disk.totalBytes / 1_073_741_824).toFixed(1)} GB at ${disk.mountPath}`
          );
        }
        return lines.join('\n');
      } catch (err) {
        return `Error listing locations: ${errorMessage(err)}`;
      }
    },
  },
  {
    name: 'files_search_by_tag',
    category: 'file',
    promptLine:
      'files_search_by_tag {"tag": "Rouge"} — find every file/folder carrying a macOS Finder tag (color name or custom tag).',
    parameters: {
      type: 'object',
      properties: {
        tag: { type: 'string', description: 'Finder tag name, e.g. "Rouge", "Important".' },
      },
      required: ['tag'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const tag = argString(args, 'tag', 'tagName', 'name');
      if (!tag) return 'files_search_by_tag requires a "tag" argument.';
      try {
        const entries = await window.grove.files.searchByTag(tag);
        if (entries.length === 0) return `No files tagged "${tag}".`;
        return `Files tagged "${tag}": ${entries.length}\n${formatEntryList(entries, 60, true)}`;
      } catch (err) {
        return `Error searching tag "${tag}": ${errorMessage(err)}`;
      }
    },
  },
];
