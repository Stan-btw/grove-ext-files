/**
 * Shared helpers for the Files agent tools.
 *
 * Kept in its own module (rather than in `index.ts`) so the three tool groups
 * can import them without a circular dependency on the registry aggregator.
 */
import type { ToolContext } from '../../types';
import { FILE_ACCESS_DISABLED } from '../../ui/toolShared';
import type { FilesEntry, FileTag } from '../model/types';
import { formatBytes, formatDateTime, formatKindLabel } from '../model/fileUtils';

export const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'tif',
  'tiff',
  'heic',
  'avif',
]);

export function extensionOf(path: string): string {
  const name = path.split('/').pop() ?? path;
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function isImagePath(path: string): boolean {
  return IMAGE_EXTENSIONS.has(extensionOf(path));
}

/** Returns the shared permission error, or `null` when file access is enabled. */
export function fileAccessError(ctx: ToolContext): string | null {
  return ctx.settings?.aiFileAccess ? null : FILE_ACCESS_DISABLED;
}

/** Reads an argument that may be a single string or an array of strings. */
export function argStringArray(
  args: Record<string, unknown>,
  ...keys: string[]
): string[] {
  for (const key of keys) {
    const value = args[key];
    if (typeof value === 'string' && value.trim()) return [value.trim()];
    if (Array.isArray(value)) {
      const items = value
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean);
      if (items.length) return items;
    }
  }
  return [];
}

/** Tolerant boolean parsing (`true`, `"true"`, `1`, `"oui"`…). */
export function argBoolean(args: Record<string, unknown>, ...keys: string[]): boolean {
  for (const key of keys) {
    const value = args[key];
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
      return /^(true|1|yes|oui|yep|ok)$/i.test(value.trim());
    }
  }
  return false;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** One line per entry, compact enough for small local models. */
export function formatEntryLine(entry: FilesEntry, includePath = false): string {
  const suffix = entry.isDirectory ? '/' : '';
  const size = entry.isDirectory ? '' : `, ${formatBytes(entry.size)}`;
  const kind = entry.kind || (entry.isDirectory ? 'folder' : 'file');
  const ext = !entry.isDirectory && entry.extension ? ` .${entry.extension}` : '';
  const label = includePath ? entry.path : `${entry.name}${suffix}`;
  return `- ${label} (${kind}${ext}${size})`;
}

export function formatEntryList(
  entries: FilesEntry[],
  limit = 60,
  includePath = false
): string {
  if (!entries.length) return '(empty)';
  const shown = entries.slice(0, limit).map((entry) => formatEntryLine(entry, includePath));
  if (entries.length > limit) {
    shown.push(`… and ${entries.length - limit} more item(s).`);
  }
  return shown.join('\n');
}

export function formatEntrySummary(entry: FilesEntry): string {
  const bits = [
    `Type: ${formatKindLabel(entry)}`,
    entry.isDirectory ? 'Size: —' : `Size: ${formatBytes(entry.size)}`,
  ];
  if (entry.createdMs) bits.push(`Created: ${formatDateTime(entry.createdMs)}`);
  if (entry.modifiedMs) bits.push(`Modified: ${formatDateTime(entry.modifiedMs)}`);
  if (entry.readonly) bits.push('Read-only');
  return bits.join(' | ');
}

export function formatTagList(tags: FileTag[] | undefined): string {
  if (!tags || tags.length === 0) return 'none';
  return tags.map((tag) => `${tag.name} (color ${tag.color})`).join(', ');
}

/** Sorted category counts for a folder listing, e.g. `images: 3, code: 5`. */
export function summarizeKinds(entries: FilesEntry[]): string {
  const counts = new Map<string, number>();
  let totalSize = 0;
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const kind = entry.kind || 'file';
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    totalSize += entry.size;
  }
  const parts = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([kind, count]) => `${kind}: ${count}`);
  parts.push(`total size: ${formatBytes(totalSize)}`);
  return parts.join(', ');
}

/** Clamp a 0..7 macOS Finder tag color code. */
export function clampTagColor(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(7, Math.trunc(n)));
}

/** First N characters with an explicit marker, so models don't assume the rest. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n…[truncated ${text.length - max} characters]`;
}
