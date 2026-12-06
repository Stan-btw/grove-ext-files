import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  FileContextActionContext,
  FileContextActionEntry,
} from '../../src/renderer/src/types/extensions';
import {
  resolveActionLabel,
  resolveFileContextActions,
} from '../../src/renderer/src/lib/extensions/fileActionsRegistry';
import { NATIVE_FILE_CONTEXT_ACTIONS } from '../../src/renderer/src/features/files/model/nativeFileActions';

function makeEntry(
  overrides: Partial<FileContextActionEntry> & { name: string }
): FileContextActionEntry {
  return {
    path: `/Users/demo/${overrides.name}`,
    isDirectory: false,
    isSymlink: false,
    isHidden: false,
    size: 1024,
    extension: null,
    kind: 'file',
    readonly: false,
    tags: [],
    ...overrides,
  };
}

function makeCtx(
  entries: FileContextActionEntry[],
  targetDir = '/Users/demo'
): FileContextActionContext {
  return {
    entry: entries[0] ?? null,
    entries,
    targetDir,
    notify: vi.fn(),
    refresh: vi.fn(async () => {}),
  };
}

function resolveFor(ctx: FileContextActionContext) {
  return resolveFileContextActions(ctx, {
    extensions: [
      {
        id: 'files',
        version: '1.0.0',
        capabilities: [],
        fileContextActions: NATIVE_FILE_CONTEXT_ACTIONS,
      },
    ],
    enabledExtensionIds: new Set(['files']),
    alwaysEnabledIds: new Set(['files']),
  });
}

const originalWindow = (globalThis as { window?: unknown }).window;

afterEach(() => {
  (globalThis as { window?: unknown }).window = originalWindow;
});

describe('files native media quick actions', () => {
  it('offers transcript for audio/video and cutout for raster images', () => {
    (globalThis as { window?: unknown }).window = {
      grove: {
        files: {
          transcribeMedia: vi.fn(),
          cutoutSubject: vi.fn(),
          convertImage: vi.fn(),
          convertMedia: vi.fn(),
        },
      },
    };

    const videoEntry = makeEntry({ name: 'clip.mp4', kind: 'video', extension: 'mp4' });
    const audioEntry = makeEntry({ name: 'voice.m4a', kind: 'audio', extension: 'm4a' });
    const imageEntry = makeEntry({ name: 'photo.heic', kind: 'image', extension: 'heic' });
    const svgEntry = makeEntry({ name: 'logo.svg', kind: 'image', extension: 'svg' });

    const videoActions = resolveFor(makeCtx([videoEntry]));
    const transcript = videoActions.find((action) => action.id === 'files.transcribe-media');
    expect(transcript).toBeDefined();
    expect(transcript && resolveActionLabel(transcript, makeCtx([videoEntry]))).toBe(
      'Transcribe Video'
    );

    const audioActions = resolveFor(makeCtx([audioEntry]));
    const audioTranscript = audioActions.find((action) => action.id === 'files.transcribe-media');
    expect(audioTranscript && resolveActionLabel(audioTranscript, makeCtx([audioEntry]))).toBe(
      'Transcribe Audio'
    );

    expect(videoActions.filter((action) => action.group === 'convert').map((a) => a.id)).toEqual([
      'files.extract-audio-mp3',
      'files.extract-audio-m4a',
      'files.extract-audio-wav',
      'files.extract-audio-flac',
      'files.extract-audio-aiff',
      'files.convert-video-mov',
      'files.convert-video-m4v',
      'files.convert-video-webm',
      'files.convert-video-gif',
    ]);

    expect(audioActions.filter((action) => action.group === 'convert').map((a) => a.id)).toEqual([
      'files.convert-audio-mp3',
      'files.convert-audio-wav',
      'files.convert-audio-flac',
      'files.convert-audio-aiff',
    ]);

    const imageActions = resolveFor(makeCtx([imageEntry]));
    expect(imageActions.filter((action) => action.group === 'convert').map((a) => a.id)).toEqual([
      'files.convert-png',
      'files.convert-jpg',
      'files.convert-tiff',
      'files.convert-bmp',
    ]);
    const cutout = imageActions.find((action) => action.id === 'files.cutout-subject');
    expect(cutout).toBeDefined();
    expect(cutout && resolveActionLabel(cutout, makeCtx([imageEntry]))).toBe('Remove Background');

    const svgActions = resolveFor(makeCtx([svgEntry]));
    expect(svgActions.some((action) => action.id === 'files.cutout-subject')).toBe(false);
  });

  it('runs the bridge and refreshes the folder after transcription', async () => {
    const transcriptEntry = makeEntry({
      name: 'clip-transcription.txt',
      kind: 'text',
      extension: 'txt',
    });
    const transcribeMedia = vi.fn(async () => ({ entry: transcriptEntry, text: 'bonjour' }));
    (globalThis as { window?: unknown }).window = {
      grove: { files: { transcribeMedia, cutoutSubject: vi.fn() } },
    };

    const ctx = makeCtx([makeEntry({ name: 'clip.mp4', kind: 'video', extension: 'mp4' })]);
    const action = resolveFor(ctx).find((item) => item.id === 'files.transcribe-media');
    expect(action).toBeDefined();

    await action?.run(ctx);

    expect(transcribeMedia).toHaveBeenCalledWith('/Users/demo/clip.mp4');
    expect(ctx.refresh).toHaveBeenCalledWith(['/Users/demo']);
    expect(ctx.notify).toHaveBeenCalledWith('Transcript written: clip-transcription.txt');
  });
});
