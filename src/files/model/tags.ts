import type { FileTag, FinderTagColorCode } from './types';

export interface FinderTagColorDef {
  code: FinderTagColorCode;
  defaultName: string;
  hex: string;
}

/**
 * Canonical macOS Finder tag color palette ordered like Finder's UI
 * (Red, Orange, Yellow, Green, Blue, Purple, Gray).
 * Color codes match Apple's `_kMDItemUserTags` / `FinderInfo` specification.
 */
export const FINDER_TAG_COLORS: readonly FinderTagColorDef[] = [
  { code: 6, defaultName: 'Rouge', hex: '#ef4444' },
  { code: 7, defaultName: 'Orange', hex: '#f97316' },
  { code: 5, defaultName: 'Jaune', hex: '#eab308' },
  { code: 2, defaultName: 'Vert', hex: '#22c55e' },
  { code: 4, defaultName: 'Bleu', hex: '#3b82f6' },
  { code: 3, defaultName: 'Violet', hex: '#a855f7' },
  { code: 1, defaultName: 'Gris', hex: '#71717a' },
] as const;

const COLOR_HEX_BY_CODE: Record<number, string> = {
  0: '#a1a1aa',
  1: '#71717a',
  2: '#22c55e',
  3: '#a855f7',
  4: '#3b82f6',
  5: '#eab308',
  6: '#ef4444',
  7: '#f97316',
};

const CUSTOM_TAGS_STORAGE_KEY = 'grove.files.customTags.v1';

export function getTagColorHex(color: number): string {
  return COLOR_HEX_BY_CODE[color] ?? COLOR_HEX_BY_CODE[0];
}

export function normalizeTagName(name: string): string {
  return name.replace(/[\t\n\r]+/g, ' ').trim();
}

export function isPresetTag(tagName: string): boolean {
  const lower = tagName.trim().toLowerCase();
  return FINDER_TAG_COLORS.some((c) => c.defaultName.toLowerCase() === lower);
}

export function hasTag(tags: readonly FileTag[] | undefined, tagName: string): boolean {
  if (!tags || tags.length === 0) return false;
  const lower = tagName.trim().toLowerCase();
  return tags.some((t) => t.name.trim().toLowerCase() === lower);
}

/** Toggle a tag on a tag list (case-insensitive match by name). */
export function toggleTag(tags: readonly FileTag[] | undefined, target: FileTag): FileTag[] {
  const cleanName = normalizeTagName(target.name);
  if (!cleanName) return [...(tags ?? [])];
  const lower = cleanName.toLowerCase();
  const list = tags ?? [];
  if (list.some((t) => t.name.trim().toLowerCase() === lower)) {
    return list.filter((t) => t.name.trim().toLowerCase() !== lower);
  }
  return [...list, { name: cleanName, color: target.color }];
}

/** Remove a tag by name (case-insensitive). */
export function removeTagByName(tags: readonly FileTag[] | undefined, tagName: string): FileTag[] {
  const lower = tagName.trim().toLowerCase();
  return (tags ?? []).filter((t) => t.name.trim().toLowerCase() !== lower);
}

/** Merge Finder's 7 default color tags with user-created and disk-discovered tags. */
export function mergeSidebarTags(
  customTags: readonly FileTag[],
  discoveredTags: readonly FileTag[]
): FileTag[] {
  const result: FileTag[] = FINDER_TAG_COLORS.map((c) => ({
    name: c.defaultName,
    color: c.code,
  }));
  const seen = new Set(result.map((t) => t.name.toLowerCase()));

  for (const tag of [...customTags, ...discoveredTags]) {
    const clean = normalizeTagName(tag.name);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push({ name: clean, color: tag.color });
    }
  }
  return result;
}

export function loadCustomTags(): FileTag[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TAGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is FileTag =>
          Boolean(item) && typeof item.name === 'string' && typeof item.color === 'number'
      )
      .map((item) => ({
        name: normalizeTagName(item.name),
        color: Math.max(0, Math.min(7, Math.trunc(item.color))),
      }))
      .filter((item) => item.name.length > 0);
  } catch {
    return [];
  }
}

export function saveCustomTags(tags: readonly FileTag[]): void {
  try {
    localStorage.setItem(CUSTOM_TAGS_STORAGE_KEY, JSON.stringify(tags));
  } catch {
    // ignore storage errors
  }
}
