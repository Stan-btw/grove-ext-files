import { describe, expect, it } from 'vitest';
import {
  FINDER_TAG_COLORS,
  getTagColorHex,
  hasTag,
  isPresetTag,
  mergeSidebarTags,
  normalizeTagName,
  removeTagByName,
  toggleTag,
} from '../../src/renderer/src/features/files/model/tags';
import type { FileTag } from '../../src/renderer/src/features/files/model/types';

describe('files Finder tags helpers', () => {
  it('exposes the 7 canonical macOS Finder colors', () => {
    expect(FINDER_TAG_COLORS).toHaveLength(7);
    expect(getTagColorHex(6)).toBe('#ef4444'); // Red
    expect(getTagColorHex(4)).toBe('#3b82f6'); // Blue
    expect(getTagColorHex(99)).toBe('#a1a1aa'); // Fallback
  });

  it('normalizes names and identifies preset Finder tags', () => {
    expect(normalizeTagName('  Urgent\t\n ')).toBe('Urgent');
    expect(isPresetTag('Rouge')).toBe(true);
    expect(isPresetTag('rouge')).toBe(true);
    expect(isPresetTag('Design')).toBe(false);
  });

  it('toggles and removes tags case-insensitively', () => {
    const initial: FileTag[] = [{ name: 'Rouge', color: 6 }];
    expect(hasTag(initial, 'rouge')).toBe(true);

    const added = toggleTag(initial, { name: 'Design', color: 3 });
    expect(added).toEqual([
      { name: 'Rouge', color: 6 },
      { name: 'Design', color: 3 },
    ]);

    const toggledOff = toggleTag(added, { name: 'ROUGE', color: 6 });
    expect(toggledOff).toEqual([{ name: 'Design', color: 3 }]);

    expect(removeTagByName(added, 'design')).toEqual([{ name: 'Rouge', color: 6 }]);
  });

  it('merges preset, custom, and discovered tags without duplicates', () => {
    const merged = mergeSidebarTags(
      [
        { name: 'Design', color: 3 },
        { name: 'rouge', color: 6 },
      ],
      [
        { name: 'design', color: 4 },
        { name: 'Factures', color: 2 },
      ]
    );
    expect(merged.slice(0, 7).map((t) => t.name)).toEqual([
      'Rouge',
      'Orange',
      'Jaune',
      'Vert',
      'Bleu',
      'Violet',
      'Gris',
    ]);
    expect(merged.slice(7)).toEqual([
      { name: 'Design', color: 3 },
      { name: 'Factures', color: 2 },
    ]);
  });
});
