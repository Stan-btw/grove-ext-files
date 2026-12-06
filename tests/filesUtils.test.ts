import { describe, expect, it } from 'vitest';
import {
  baseName,
  buildBreadcrumbs,
  computeMillerColumnPaths,
  filterAndSortEntries,
  formatBytes,
  formatKindLabel,
  isPathInside,
  isSshPath,
  normalizePath,
  parentPath,
  parseSshPath,
} from '../../src/renderer/src/features/files/model/fileUtils';
import type { FilesEntry } from '../../src/renderer/src/features/files/model/types';

function makeEntry(overrides: Partial<FilesEntry> & { name: string }): FilesEntry {
  return {
    path: `/Users/demo/${overrides.name}`,
    isDirectory: false,
    isSymlink: false,
    isHidden: overrides.name.startsWith('.'),
    size: 0,
    modifiedMs: 1_700_000_000_000,
    createdMs: 1_700_000_000_000,
    extension: null,
    kind: 'file',
    readonly: false,
    ...overrides,
  };
}

describe('files path helpers', () => {
  it('normalizes paths and extracts basename/parent', () => {
    expect(normalizePath('/Users/demo/Docs/')).toBe('/Users/demo/Docs');
    expect(normalizePath('/')).toBe('/');
    expect(baseName('/Users/demo/Docs')).toBe('Docs');
    expect(baseName('/')).toBe('/');
    expect(parentPath('/Users/demo/Docs')).toBe('/Users/demo');
    expect(parentPath('/Users')).toBe('/');
    expect(parentPath('/')).toBeNull();
  });

  it('checks ancestry strictly without prefix false positives', () => {
    expect(isPathInside('/Users/demo/Docs', '/Users/demo')).toBe(true);
    expect(isPathInside('/Users/demo', '/Users/demo')).toBe(true);
    expect(isPathInside('/Users/demo2', '/Users/demo')).toBe(false);
    expect(isPathInside('/Applications', '/')).toBe(true);
  });

  it('computes Miller column paths from root to current', () => {
    expect(
      computeMillerColumnPaths('/Users/demo', '/Users/demo/Documents/Projects/grove')
    ).toEqual([
      '/Users/demo',
      '/Users/demo/Documents',
      '/Users/demo/Documents/Projects',
      '/Users/demo/Documents/Projects/grove',
    ]);

    expect(computeMillerColumnPaths('/Users/demo', '/Users/demo')).toEqual(['/Users/demo']);
    expect(computeMillerColumnPaths('/Users/demo', '/Applications')).toEqual(['/Applications']);
  });

  it('builds breadcrumbs with home shortening', () => {
    expect(buildBreadcrumbs('/Users/demo/Documents/Notes', '/Users/demo')).toEqual([
      { label: '~', path: '/Users/demo' },
      { label: 'Documents', path: '/Users/demo/Documents' },
      { label: 'Notes', path: '/Users/demo/Documents/Notes' },
    ]);

    expect(buildBreadcrumbs('/Applications/Safari.app', '/Users/demo')).toEqual([
      { label: 'Applications', path: '/Applications' },
      { label: 'Safari.app', path: '/Applications/Safari.app' },
    ]);
  });

  it('handles ssh:// URIs across normalize, parent, ancestry, Miller columns, and breadcrumbs', () => {
    expect(isSshPath('ssh://node/home/stan')).toBe(true);
    expect(isSshPath('/Users/demo')).toBe(false);
    expect(parseSshPath('ssh://stan@prod:2222/var/www/')).toEqual({
      authority: 'stan@prod:2222',
      remotePath: '/var/www',
    });

    expect(normalizePath('ssh://node/home/stan/')).toBe('ssh://node/home/stan');
    expect(normalizePath('ssh://node/')).toBe('ssh://node/');
    expect(baseName('ssh://node/home/stan')).toBe('stan');
    expect(baseName('ssh://node/')).toBe('node');
    expect(parentPath('ssh://node/home/stan')).toBe('ssh://node/home');
    expect(parentPath('ssh://node/home')).toBe('ssh://node/');
    expect(parentPath('ssh://node/')).toBeNull();

    expect(isPathInside('ssh://node/home/stan/docs', 'ssh://node/home/stan')).toBe(true);
    expect(isPathInside('ssh://node/home/stan', 'ssh://node/')).toBe(true);
    expect(isPathInside('ssh://other/home/stan', 'ssh://node/')).toBe(false);
    expect(isPathInside('ssh://node/home/stan', '/home/stan')).toBe(false);

    expect(
      computeMillerColumnPaths('ssh://node/home/stan', 'ssh://node/home/stan/apps/grove')
    ).toEqual([
      'ssh://node/home/stan',
      'ssh://node/home/stan/apps',
      'ssh://node/home/stan/apps/grove',
    ]);

    expect(buildBreadcrumbs('ssh://node/home/stan/docs', '/Users/demo')).toEqual([
      { label: 'SSH · node', path: 'ssh://node/' },
      { label: 'home', path: 'ssh://node/home' },
      { label: 'stan', path: 'ssh://node/home/stan' },
      { label: 'docs', path: 'ssh://node/home/stan/docs' },
    ]);
  });
});

describe('files formatting and sorting', () => {
  it('formats byte sizes and kind labels', () => {
    expect(formatBytes(512)).toBe('512 o');
    expect(formatBytes(2048)).toBe('2,0 Ko');
    expect(formatBytes(15 * 1024 * 1024)).toBe('15 Mo');
    expect(formatKindLabel(makeEntry({ name: 'app.ts', kind: 'code', extension: 'ts' }))).toBe(
      'Code source (TS)'
    );
    expect(formatKindLabel(makeEntry({ name: 'src', isDirectory: true, kind: 'folder' }))).toBe(
      'Dossier'
    );
  });

  it('filters hidden/query and sorts with folders first', () => {
    const entries: FilesEntry[] = [
      makeEntry({ name: 'zebra.txt', size: 100, modifiedMs: 200 }),
      makeEntry({ name: '.env', size: 10, modifiedMs: 300 }),
      makeEntry({ name: 'alpha', isDirectory: true, kind: 'folder', modifiedMs: 100 }),
      makeEntry({ name: 'beta.ts', size: 500, modifiedMs: 400 }),
    ];

    const defaultSorted = filterAndSortEntries(entries, {
      query: '',
      showHidden: false,
      sortKey: 'name',
      sortDir: 'asc',
    });
    expect(defaultSorted.map((e) => e.name)).toEqual(['alpha', 'beta.ts', 'zebra.txt']);

    const bySizeDesc = filterAndSortEntries(entries, {
      query: '',
      showHidden: true,
      sortKey: 'size',
      sortDir: 'desc',
    });
    expect(bySizeDesc.map((e) => e.name)).toEqual(['alpha', 'beta.ts', 'zebra.txt', '.env']);

    const queried = filterAndSortEntries(entries, {
      query: 'bet',
      showHidden: false,
      sortKey: 'name',
      sortDir: 'asc',
    });
    expect(queried.map((e) => e.name)).toEqual(['beta.ts']);
  });
});
