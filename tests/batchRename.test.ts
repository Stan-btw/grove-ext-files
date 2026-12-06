import { describe, expect, it } from 'vitest';
import {
  computeBatchRenamePreview,
  DEFAULT_BATCH_RENAME_OPTIONS,
} from '../../src/renderer/src/features/files/model/batchRename';

const sampleEntries = [
  { path: '/tmp/photo-a.png', name: 'photo-a.png', isDirectory: false },
  { path: '/tmp/photo-b.jpg', name: 'photo-b.jpg', isDirectory: false },
  { path: '/tmp/notes', name: 'notes', isDirectory: true },
];

describe('files batch rename engine', () => {
  it('adds prefix and suffix while preserving file extensions', () => {
    const rows = computeBatchRenamePreview(sampleEntries, {
      ...DEFAULT_BATCH_RENAME_OPTIONS,
      mode: 'add',
      prefix: '2026-',
      suffix: '-v1',
      preserveExtension: true,
    });
    expect(rows.map((r) => r.nextName)).toEqual([
      '2026-photo-a-v1.png',
      '2026-photo-b-v1.jpg',
      '2026-notes-v1',
    ]);
    expect(rows.every((r) => r.changed && r.conflict === null)).toBe(true);
  });

  it('replaces text case-insensitively and flags duplicates', () => {
    const rows = computeBatchRenamePreview(
      [
        { path: '/tmp/IMG_1.png', name: 'IMG_1.png', isDirectory: false },
        { path: '/tmp/img_1.png', name: 'img_1.png', isDirectory: false },
      ],
      {
        ...DEFAULT_BATCH_RENAME_OPTIONS,
        mode: 'replace',
        findText: 'img',
        replaceText: 'shot',
        caseSensitive: false,
      }
    );
    expect(rows.map((r) => r.nextName)).toEqual(['shot_1.png', 'shot_1.png']);
    expect(rows[0].conflict).toBe('Doublon dans le lot');
    expect(rows[1].conflict).toBe('Doublon dans le lot');
  });

  it('numbers files sequentially with zero padding', () => {
    const rows = computeBatchRenamePreview(sampleEntries.slice(0, 2), {
      ...DEFAULT_BATCH_RENAME_OPTIONS,
      mode: 'number',
      baseName: 'Slide-',
      startNumber: 1,
      padDigits: 2,
      preserveExtension: true,
    });
    expect(rows.map((r) => r.nextName)).toEqual(['Slide-01.png', 'Slide-02.jpg']);
    expect(rows.every((r) => r.conflict === null)).toBe(true);
  });
});
