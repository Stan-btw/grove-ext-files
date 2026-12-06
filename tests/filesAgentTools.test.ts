import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectRelevantCategories, executeAiTool } from '../../../lib/ai/tools';
import type { ToolContext } from '../../../lib/ai/tools/types';
import type { GroveSettings } from '../../../types';
import type { FilesEntry, FilesPreview, FileTag } from '../model/types';

const enabledSettings = { aiFileAccess: true } as unknown as GroveSettings;
const deniedSettings = { aiFileAccess: false } as unknown as GroveSettings;

const baseCtx: ToolContext = {
  settings: enabledSettings,
  agent: null,
  customTools: [],
  delegationDepth: 0,
};

function entry(path: string, over: Partial<FilesEntry> = {}): FilesEntry {
  const name = path.split('/').pop() ?? path;
  const isDirectory = over.isDirectory ?? false;
  return {
    name,
    path,
    isDirectory,
    isSymlink: false,
    isHidden: name.startsWith('.'),
    size: 12,
    modifiedMs: 1_700_000_000_000,
    createdMs: 1_700_000_000_000,
    extension: isDirectory ? null : (name.split('.').pop() ?? null),
    kind: isDirectory ? 'folder' : 'text',
    readonly: false,
    tags: [],
    ...over,
  };
}

interface GroveOverrides {
  files?: Record<string, unknown>;
  anansi?: Record<string, unknown>;
  readDir?: (path: string) => Promise<FilesEntry[]>;
}
interface GroveStub {
  grove: any;
  calls: Record<string, any>;
}

function installGrove(overrides: GroveOverrides = {}): GroveStub {
  const calls: Record<string, any> = {};
  const files: any = {
    resolvePath: vi.fn(async (path: string) => ({
      path,
      isDirectory: false,
      parentPath: path.slice(0, path.lastIndexOf('/')),
      entry: entry(path),
    })),
    preview: vi.fn(
      async (): Promise<FilesPreview> => ({
        kind: 'text',
        text: 'content',
        truncated: false,
        lineCount: 1,
        mimeType: 'text/plain',
      })
    ),
    getTags: vi.fn(async (): Promise<FileTag[]> => []),
    listDir: vi.fn(async () => []),
    createDir: vi.fn(async (parent: string, name: string) => entry(`${parent}/${name}`, { isDirectory: true })),
    move: vi.fn(async (sources: string[], dest: string) =>
      sources.map((source) => entry(`${dest}/${source.split('/').pop()}`))
    ),
    copy: vi.fn(async (sources: string[], dest: string) =>
      sources.map((source) => entry(`${dest}/${source.split('/').pop()}`))
    ),
    rename: vi.fn(async (path: string, newName: string) => {
      const parent = path.slice(0, path.lastIndexOf('/'));
      return entry(`${parent}/${newName}`);
    }),
    batchRename: vi.fn(async () => ({ renamed: [], errors: [] })),
    trash: vi.fn(async () => undefined),
    setTags: vi.fn(async (_path: string, tags: FileTag[]) => tags),
    compressZip: vi.fn(async (sources: string[], dest: string, name?: string) =>
      entry(`${dest}/${name ?? 'Archive'}.zip`)
    ),
    smartQuery: vi.fn(async () => []),
    getLocations: vi.fn(async () => []),
    getDiskInfo: vi.fn(async () => ({
      name: 'Macintosh HD',
      mountPath: '/Users/test',
      totalBytes: 1_000_000_000_000,
      availableBytes: 500_000_000_000,
      usedBytes: 500_000_000_000,
    })),
    searchByTag: vi.fn(async () => []),
    ...overrides.files,
  };

  const grove: any = {
    anansi: {
      readFile: vi.fn(async () => ({ ok: false, error: 'ENOENT' })),
      writeFile: vi.fn(async () => ({ ok: true })),
      ...overrides.anansi,
    },
    readDir: vi.fn(overrides.readDir ?? (async () => [])),
    files,
    ai: {
      analyzeImage: vi.fn(async () => ({ ok: true, text: 'Une image de test.' })),
    },
  };

  (globalThis as any).window = { grove, confirm: vi.fn(() => true) };
  return { grove, calls };
}

afterEach(() => {
  delete (globalThis as any).window;
  vi.restoreAllMocks();
});

describe('files_inspect', () => {
  it('describes a text file with metadata, Finder tags and content', async () => {
    const preview = vi.fn(
      async (): Promise<FilesPreview> => ({
        kind: 'text',
        text: '# Title\nbody\n',
        truncated: false,
        lineCount: 2,
        mimeType: 'text/plain',
      })
    );
    installGrove({
      files: {
        resolvePath: async () => ({
          path: '/Users/test/notes.md',
          isDirectory: false,
          parentPath: '/Users/test',
          entry: entry('/Users/test/notes.md', { size: 21, kind: 'text' }),
        }),
        preview,
        getTags: async () => [{ name: 'Important', color: 6 }],
      },
    });

    const res = await executeAiTool(
      'files_inspect',
      { path: '/Users/test/notes.md' },
      { ...baseCtx }
    );

    expect(res).toContain('File: notes.md');
    expect(res).toContain('Path: /Users/test/notes.md');
    expect(res).toContain('Finder tags: Important (color 6)');
    expect(res).toContain('Lines: 2');
    expect(res).toContain('# Title');
    expect(preview).toHaveBeenCalledWith('/Users/test/notes.md');
  });

  it('points to vision for images instead of dumping base64', async () => {
    const dataUrl = 'data:image/png;base64,AAAA';
    installGrove({
      files: {
        resolvePath: async () => ({
          path: '/Users/test/IMG_1.png',
          isDirectory: false,
          parentPath: '/Users/test',
          entry: entry('/Users/test/IMG_1.png', { kind: 'image' }),
        }),
        preview: async () => ({
          kind: 'image',
          truncated: false,
          dataUrl,
          mimeType: 'image/png',
        }),
      },
    });

    const res = await executeAiTool(
      'files_inspect',
      { path: '/Users/test/IMG_1.png' },
      { ...baseCtx }
    );

    expect(res).toContain('raster image');
    expect(res).toContain('files_describe_image');
    expect(res).not.toContain(dataUrl);
  });

  it('lists a folder and auto-reads key entry files', async () => {
    const readme = entry('/Users/test/projet/README.md');
    const pkg = entry('/Users/test/projet/package.json');
    const src = entry('/Users/test/projet/src', { isDirectory: true });
    const hidden = entry('/Users/test/projet/.env', { isHidden: true });

    installGrove({
      files: {
        resolvePath: async () => ({
          path: '/Users/test/projet',
          isDirectory: true,
          parentPath: '/Users/test',
          entry: entry('/Users/test/projet', { isDirectory: true }),
        }),
        listDir: async () => [src, readme, pkg, hidden],
        preview: async (path: string) => ({
          kind: 'text',
          text: path.endsWith('README.md')
            ? '# Projet Alpha\nObjectif : test'
            : '{"name":"projet-alpha","version":"2.4.0"}',
          truncated: false,
          lineCount: 2,
          mimeType: 'text/plain',
        }),
      },
    });

    const res = await executeAiTool(
      'files_inspect',
      { path: '/Users/test/projet' },
      { ...baseCtx }
    );

    expect(res).toContain('Folder: projet');
    expect(res).toContain('Children: 3 (1 folder(s), 2 file(s))');
    expect(res).toContain('README.md');
    expect(res).toContain('Projet Alpha');
    expect(res).toContain('package.json');
    expect(res).toContain('projet-alpha');
    expect(res).not.toContain('.env');
  });

  it('reports a missing path instead of throwing', async () => {
    installGrove({
      files: {
        resolvePath: async () => {
          throw new Error('ENOENT: no such file');
        },
      },
    });
    const res = await executeAiTool(
      'files_inspect',
      { path: '/Users/test/missing' },
      { ...baseCtx }
    );
    expect(res).toContain('Error inspecting /Users/test/missing');
    expect(res).toContain('ENOENT');
  });
});

describe('files discovery tools', () => {
  it('formats locations and disk space', async () => {
    installGrove({
      files: {
        getLocations: async () => [
          { id: 'home', label: 'Maison', path: '/Users/test', kind: 'home' },
        ],
      },
    });
    const res = await executeAiTool('files_locations', {}, { ...baseCtx });
    expect(res).toContain('Maison (home): /Users/test');
    expect(res).toContain('GB free');
  });

  it('validates the smart query kind', async () => {
    installGrove();
    const res = await executeAiTool('files_smart_query', { kind: 'weird' }, { ...baseCtx });
    expect(res).toContain('recent, images, large');
  });

  it('formats tag search results', async () => {
    installGrove({
      files: { searchByTag: async () => [entry('/Users/test/a.txt')] },
    });
    const res = await executeAiTool('files_search_by_tag', { tag: 'Rouge' }, { ...baseCtx });
    expect(res).toContain('Files tagged "Rouge": 1');
    expect(res).toContain('/Users/test/a.txt');
  });

  it('opens the Files window with an optional folder path', async () => {
    const openWindow = vi.fn(async () => undefined);
    installGrove({ files: { openWindow } });
    const res = await executeAiTool(
      'open_grove_window',
      { feature: 'finder', path: '/Users/test/Documents' },
      { ...baseCtx }
    );
    expect(openWindow).toHaveBeenCalledWith({ path: '/Users/test/Documents' });
    expect(res).toContain('Opened Files at /Users/test/Documents');
  });

  it('routes French organisation wording to the file tools', () => {
    expect(detectRelevantCategories('range mes fichiers dans des dossiers')?.has('file')).toBe(
      true
    );
    expect(detectRelevantCategories('mets ce doublon à la corbeille')?.has('file')).toBe(true);
  });
});

describe('files CRUD tools', () => {
  it('creates a folder from parent + name', async () => {
    const { grove } = installGrove();
    const res = await executeAiTool(
      'files_create_dir',
      { parent_dir: '/Users/test', name: 'Factures' },
      { ...baseCtx }
    );
    expect(res).toBe('Created folder /Users/test/Factures.');
    expect(grove.files.createDir).toHaveBeenCalledWith('/Users/test', 'Factures');
  });

  it('accepts a full path for files_create_dir', async () => {
    const { grove } = installGrove();
    await executeAiTool(
      'files_create_dir',
      { path: '/Users/test/Documents/Factures' },
      { ...baseCtx }
    );
    expect(grove.files.createDir).toHaveBeenCalledWith('/Users/test/Documents', 'Factures');
  });

  it('creates the destination folder before moving when create_dest is true', async () => {
    const { grove } = installGrove({
      files: {
        resolvePath: async (path: string) => {
          if (path === '/Users/test/Factures') throw new Error('ENOENT');
          return {
            path,
            isDirectory: false,
            parentPath: '/Users/test',
            entry: entry(path),
          };
        },
      },
    });

    const res = await executeAiTool(
      'files_move',
      {
        sources: ['/Users/test/a.txt', '/Users/test/b.pdf'],
        dest_dir: '/Users/test/Factures',
        create_dest: true,
      },
      { ...baseCtx }
    );

    expect(grove.files.createDir).toHaveBeenCalledWith('/Users/test', 'Factures');
    expect(grove.files.move).toHaveBeenCalledWith(
      ['/Users/test/a.txt', '/Users/test/b.pdf'],
      '/Users/test/Factures'
    );
    expect(res).toContain('Moved 2 item(s) to /Users/test/Factures');
    expect(res).toContain('/Users/test/Factures/a.txt');
  });

  it('refuses to move into a missing folder without create_dest', async () => {
    const { grove } = installGrove({
      files: {
        resolvePath: async () => {
          throw new Error('ENOENT');
        },
      },
    });
    const res = await executeAiTool(
      'files_move',
      { sources: ['/Users/test/a.txt'], dest_dir: '/Users/test/Nope' },
      { ...baseCtx }
    );
    expect(res).toContain('does not exist');
    expect(res).toContain('create_dest');
    expect(grove.files.move).not.toHaveBeenCalled();
  });

  it('renames a file in place', async () => {
    const { grove } = installGrove();
    const res = await executeAiTool(
      'files_rename',
      { path: '/Users/test/old.md', new_name: 'new.md' },
      { ...baseCtx }
    );
    expect(grove.files.rename).toHaveBeenCalledWith('/Users/test/old.md', 'new.md');
    expect(res).toBe('Renamed /Users/test/old.md -> /Users/test/new.md.');
  });

  it('rejects a rename that tries to change folders', async () => {
    installGrove();
    const res = await executeAiTool(
      'files_rename',
      { path: '/Users/test/old.md', new_name: 'sub/new.md' },
      { ...baseCtx }
    );
    expect(res).toContain('simple name without "/"');
  });

  it('batch-renames and reports per-item errors', async () => {
    const batchRename = vi.fn(async () => ({
      renamed: [entry('/Users/test/01-a.txt')],
      errors: ['/Users/test/b.txt: « c.txt » existe déjà.'],
    }));
    installGrove({ files: { batchRename } });
    const res = await executeAiTool(
      'files_batch_rename',
      {
        items: [
          { path: '/Users/test/a.txt', new_name: '01-a.txt' },
          { path: '/Users/test/b.txt', new_name: 'c.txt' },
        ],
      },
      { ...baseCtx }
    );
    expect(batchRename).toHaveBeenCalledWith([
      { path: '/Users/test/a.txt', newName: '01-a.txt' },
      { path: '/Users/test/b.txt', newName: 'c.txt' },
    ]);
    expect(res).toContain('Renamed 1 of 2 item(s)');
    expect(res).toContain('/Users/test/01-a.txt');
    expect(res).toContain('existe déjà');
  });

  it('trashes a single item without prompting', async () => {
    const { grove } = installGrove();
    const res = await executeAiTool(
      'files_trash',
      { paths: ['/Users/test/dup.txt'] },
      { ...baseCtx }
    );
    expect(grove.files.trash).toHaveBeenCalledWith('/Users/test/dup.txt');
    expect((globalThis as any).window.confirm).not.toHaveBeenCalled();
    expect(res).toContain('Moved 1 item(s) to the macOS Trash');
  });

  it('asks for confirmation before trashing several items', async () => {
    const { grove } = installGrove();
    (globalThis as any).window.confirm = vi.fn(() => false);
    const res = await executeAiTool(
      'files_trash',
      { paths: ['/Users/test/a.txt', '/Users/test/b.txt'] },
      { ...baseCtx }
    );
    expect((globalThis as any).window.confirm).toHaveBeenCalledOnce();
    expect(grove.files.trash).not.toHaveBeenCalled();
    expect(res).toContain('cancelled');
  });

  it('normalises Finder tags and infers preset colors', async () => {
    const { grove } = installGrove();
    const res = await executeAiTool(
      'files_set_tags',
      { path: '/Users/test/a.pdf', tags: [{ name: 'Important', color: 6 }, 'Rouge'] },
      { ...baseCtx }
    );
    expect(grove.files.setTags).toHaveBeenCalledWith('/Users/test/a.pdf', [
      { name: 'Important', color: 6 },
      { name: 'Rouge', color: 6 },
    ]);
    expect(res).toContain('Important (color 6)');
  });

  it('compresses sources into a zip archive', async () => {
    const { grove } = installGrove();
    const res = await executeAiTool(
      'files_compress_zip',
      {
        sources: ['/Users/test/Notes'],
        dest_dir: '/Users/test',
        archive_name: 'Notes-backup',
      },
      { ...baseCtx }
    );
    expect(grove.files.compressZip).toHaveBeenCalledWith(
      ['/Users/test/Notes'],
      '/Users/test',
      'Notes-backup'
    );
    expect(res).toContain('Created archive /Users/test/Notes-backup.zip');
  });

  it('rejects a no-op files_move when sources are already in dest_dir', async () => {
    const { grove } = installGrove();
    const res = await executeAiTool(
      'files_move',
      { sources: ['/Users/test/rapport_q4_copie.txt'], dest_dir: '/Users/test' },
      { ...baseCtx }
    );
    expect(res).toContain('already in /Users/test');
    expect(res).toContain('files_rename');
    expect(res).toContain('files_trash');
    expect(grove.files.move).not.toHaveBeenCalled();
  });

  it('blocks every CRUD tool when AI file access is disabled', async () => {
    const { grove } = installGrove();
    const res = await executeAiTool(
      'files_move',
      { sources: ['/Users/test/a.txt'], dest_dir: '/Users/test' },
      { ...baseCtx, settings: deniedSettings }
    );
    expect(res).toContain('File access is disabled');
    expect(grove.files.move).not.toHaveBeenCalled();
  });
});

describe('files vision tools', () => {
  it('describes a local image through the vision bridge', async () => {
    const { grove } = installGrove({
      files: {
        preview: async () => ({
          kind: 'image',
          truncated: false,
          dataUrl: 'data:image/png;base64,AAAA',
          mimeType: 'image/png',
        }),
      },
    });
    grove.ai.analyzeImage.mockResolvedValue({
      ok: true,
      text: 'Un grand cercle rouge sur fond blanc.',
    });

    const res = await executeAiTool(
      'files_describe_image',
      { path: '/Users/test/IMG_4821.png', question: 'Quelle forme ?' },
      { ...baseCtx }
    );

    expect(grove.ai.analyzeImage).toHaveBeenCalledOnce();
    const request = grove.ai.analyzeImage.mock.calls[0][0];
    expect(request.dataUrl).toBe('data:image/png;base64,AAAA');
    expect(request.prompt).toContain('Quelle forme ?');
    expect(res).toContain('Image: /Users/test/IMG_4821.png');
    expect(res).toContain('grand cercle rouge');
  });

  it('searches images by visual description and ranks the match first', async () => {
    const files = [
      entry('/Users/test/IMG_4821.png', { kind: 'image' }),
      entry('/Users/test/IMG_4822.png', { kind: 'image' }),
      entry('/Users/test/notes.txt', { kind: 'text' }),
    ];
    const { grove } = installGrove({
      files: {
        listDir: async () => files,
        preview: async () => ({
          kind: 'image',
          truncated: false,
          dataUrl: 'data:image/png;base64,AAAA',
          mimeType: 'image/png',
        }),
      },
    });
    grove.ai.analyzeImage
      .mockResolvedValueOnce({
        ok: true,
        text: 'MATCH: oui\nDESCRIPTION: un grand cercle rouge sur fond blanc',
      })
      .mockResolvedValueOnce({
        ok: true,
        text: 'MATCH: non\nDESCRIPTION: un paysage bleu avec des montagnes',
      });

    const res = await executeAiTool(
      'files_search_images',
      {
        dir: '/Users/test',
        description: 'grand cercle rouge sur fond blanc',
        limit: 2,
      },
      { ...baseCtx }
    );

    expect(grove.ai.analyzeImage).toHaveBeenCalledTimes(2);
    expect(res).toContain('2 of 2 image(s) analyzed');
    expect(res).toContain('Best match: /Users/test/IMG_4821.png');
    expect(res).toContain('- [MATCH] IMG_4821.png');
    expect(res).toContain('- [no] IMG_4822.png');
    expect(res).not.toContain('notes.txt');
  });

  it('rejects non-image paths for files_describe_image', async () => {
    installGrove();
    const res = await executeAiTool(
      'files_describe_image',
      { path: '/Users/test/notes.md' },
      { ...baseCtx }
    );
    expect(res).toContain('does not look like an image');
  });
});

describe('read_file hardening', () => {
  it('redirects images to the vision tool without reading bytes', async () => {
    const { grove } = installGrove();
    const res = await executeAiTool(
      'read_file',
      { path: '/Users/test/IMG_4821.png' },
      { ...baseCtx }
    );
    expect(res).toContain('is an image file');
    expect(res).toContain('files_describe_image');
    expect(grove.anansi.readFile).not.toHaveBeenCalled();
  });

  it('turns EISDIR into a folder listing with a files_inspect hint', async () => {
    installGrove({
      anansi: {
        readFile: async () => ({ ok: false, error: 'Is a directory (os error 21)' }),
      },
      readDir: async () => [
        entry('/Users/test/projet/README.md'),
        entry('/Users/test/projet/src', { isDirectory: true }),
      ],
    });

    const res = await executeAiTool(
      'read_file',
      { path: '/Users/test/projet' },
      { ...baseCtx }
    );

    expect(res).toContain('is a directory, not a file');
    expect(res).toContain('Contents (2)');
    expect(res).toContain('file\t/Users/test/projet/README.md');
    expect(res).toContain('dir \t/Users/test/projet/src');
    expect(res).toContain('files_inspect');
  });
});
