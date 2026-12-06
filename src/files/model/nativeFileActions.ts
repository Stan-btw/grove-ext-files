/**
 * Native actions owned by the Files extension itself (zero dependency on other extensions).
 */

import type {
  FileContextAction,
  FileContextActionContext,
  FileContextActionEntry,
} from '../../types';
const t = (k: string, _p?: any) => k;

const TRANSCRIBABLE_KINDS = new Set(['audio', 'video']);
const RASTER_IMAGE_EXTENSIONS = [
  'png',
  'jpg',
  'jpeg',
  'heic',
  'webp',
  'gif',
  'bmp',
  'tiff',
  'tif',
  'avif',
];

interface ConvertTarget {
  format: string;
  label: string;
  description: string;
}

const IMAGE_CONVERT_TARGETS: Array<ConvertTarget & { id: string; priority: number }> = [
  {
    id: 'files.convert-png',
    format: 'png',
    label: 'PNG',
    description: 'Create a lossless PNG copy in this folder',
    priority: 40,
  },
  {
    id: 'files.convert-jpg',
    format: 'jpg',
    label: 'JPEG',
    description: 'Create a compressed JPEG copy in this folder',
    priority: 41,
  },
  {
    id: 'files.convert-heic',
    format: 'heic',
    label: 'HEIC',
    description: 'Create a HEIC copy in this folder',
    priority: 42,
  },
  {
    id: 'files.convert-tiff',
    format: 'tiff',
    label: 'TIFF',
    description: 'Create a TIFF copy in this folder',
    priority: 43,
  },
  {
    id: 'files.convert-bmp',
    format: 'bmp',
    label: 'BMP',
    description: 'Create a BMP copy in this folder',
    priority: 44,
  },
];

const AUDIO_CONVERT_TARGETS: ConvertTarget[] = [
  { format: 'mp3', label: 'MP3', description: 'Convert to MP3' },
  { format: 'm4a', label: 'M4A', description: 'Convert to AAC/M4A' },
  { format: 'wav', label: 'WAV', description: 'Convert to WAV PCM' },
  { format: 'flac', label: 'FLAC', description: 'Convert to lossless FLAC' },
  { format: 'aiff', label: 'AIFF', description: 'Convert to AIFF' },
];

const VIDEO_CONVERT_TARGETS: ConvertTarget[] = [
  { format: 'mp4', label: 'MP4', description: 'Convert to MP4 H.264' },
  { format: 'mov', label: 'MOV', description: 'Convert to QuickTime MOV' },
  { format: 'm4v', label: 'M4V', description: 'Convert to M4V' },
  { format: 'webm', label: 'WebM', description: 'Convert to WebM VP9' },
  { format: 'gif', label: 'GIF', description: 'Convert to animated GIF (no audio)' },
];

function getContextEntries(ctx: FileContextActionContext): FileContextActionEntry[] {
  return ctx.entries.length > 0 ? ctx.entries : ctx.entry ? [ctx.entry] : [];
}

function getImageEntries(ctx: FileContextActionContext): FileContextActionEntry[] {
  return getContextEntries(ctx).filter((e) => !e.isDirectory && e.kind === 'image');
}

function getTranscribableEntries(ctx: FileContextActionContext): FileContextActionEntry[] {
  return getContextEntries(ctx).filter((e) => !e.isDirectory && TRANSCRIBABLE_KINDS.has(e.kind));
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function transcribeMediaEntries(ctx: FileContextActionContext): Promise<void> {
  const entries = getTranscribableEntries(ctx);
  if (entries.length === 0 || !window.grove?.files?.transcribeMedia) return;

  let succeeded = 0;
  const errors: string[] = [];

  for (const [index, entry] of entries.entries()) {
    try {
      ctx.notify(
        entries.length > 1
          ? t('files.actions.transcribeProgressMany', {
              index: index + 1,
              total: entries.length,
              name: entry.name,
            })
          : t('files.actions.transcribeProgressOne', { name: entry.name })
      );
      const result = await window.grove.files.transcribeMedia(entry.path);
      succeeded += 1;
      if (entries.length === 1) {
        ctx.notify(t('files.actions.transcribeWritten', { name: result.entry.name }));
      }
    } catch (err) {
      errors.push(`${entry.name} : ${errorText(err)}`);
    }
  }

  await ctx.refresh([ctx.targetDir]);

  if (errors.length > 0) {
    ctx.notify(
      succeeded > 0
        ? t('files.actions.transcribePartialError', {
            succeeded,
            failed: errors.length,
            error: errors[0],
          })
        : t('files.actions.transcribeFailed', { error: errors[0] })
    );
  } else if (entries.length > 1) {
    ctx.notify(t('files.actions.transcribeDoneMany', { count: succeeded }));
  }
}

async function cutoutSubjectEntries(ctx: FileContextActionContext): Promise<void> {
  const images = getImageEntries(ctx);
  if (images.length === 0 || !window.grove?.files?.cutoutSubject) return;

  let succeeded = 0;
  const errors: string[] = [];

  for (const [index, image] of images.entries()) {
    try {
      ctx.notify(
        images.length > 1
          ? t('files.actions.cutoutProgressMany', {
              index: index + 1,
              total: images.length,
              name: image.name,
            })
          : t('files.actions.cutoutProgressOne', { name: image.name })
      );
      await window.grove.files.cutoutSubject(image.path);
      succeeded += 1;
    } catch (err) {
      errors.push(`${image.name} : ${errorText(err)}`);
    }
  }

  await ctx.refresh([ctx.targetDir]);

  if (errors.length > 0) {
    ctx.notify(
      succeeded > 0
        ? t('files.actions.cutoutPartialError', {
            succeeded,
            failed: errors.length,
            error: errors[0],
          })
        : t('files.actions.cutoutFailed', { error: errors[0] })
    );
  } else {
    ctx.notify(
      images.length === 1
        ? t('files.actions.cutoutDoneOne', {
            name: images[0].name.replace(/\.[^.]+$/, ''),
          })
        : t('files.actions.cutoutDoneMany', { count: succeeded })
    );
  }
}

function entryExtension(entry: FileContextActionEntry | null | undefined): string {
  return (entry?.extension ?? '').toLowerCase();
}

function isAlreadyInFormat(extension: string, format: string): boolean {
  if (extension === format) return true;
  if (format === 'jpg') return extension === 'jpeg';
  if (format === 'tiff') return extension === 'tif';
  return false;
}

async function convertImageFormat(ctx: FileContextActionContext, format: string): Promise<void> {
  const images = getImageEntries(ctx);
  if (images.length === 0 || !window.grove?.files?.convertImage) return;
  try {
    ctx.notify(t('files.actions.convertingTo', { format: format.toUpperCase() }));
    for (const [index, img] of images.entries()) {
      if (images.length > 1) {
        ctx.notify(
          t('files.actions.convertingMany', {
            index: index + 1,
            total: images.length,
            format: format.toUpperCase(),
            name: img.name,
          })
        );
      }
      await window.grove.files.convertImage(img.path, format);
    }
    await ctx.refresh([ctx.targetDir]);
    ctx.notify(
      images.length === 1
        ? t('files.actions.convertedOne', { format: format.toUpperCase() })
        : t('files.actions.convertedImages', {
            count: images.length,
            format: format.toUpperCase(),
          })
    );
  } catch (err) {
    ctx.notify(t('files.actions.convertFailed', { error: String(err) }));
  }
}

async function convertMediaFormat(ctx: FileContextActionContext, format: string): Promise<void> {
  const entries = getTranscribableEntries(ctx);
  if (entries.length === 0 || !window.grove?.files?.convertMedia) return;

  let succeeded = 0;
  const errors: string[] = [];

  for (const [index, entry] of entries.entries()) {
    try {
      ctx.notify(
        entries.length > 1
          ? t('files.actions.convertingMany', {
              index: index + 1,
              total: entries.length,
              format: format.toUpperCase(),
              name: entry.name,
            })
          : t('files.actions.convertingOne', {
              name: entry.name,
              format: format.toUpperCase(),
            })
      );
      await window.grove.files.convertMedia(entry.path, format);
      succeeded += 1;
    } catch (err) {
      errors.push(`${entry.name} : ${errorText(err)}`);
    }
  }

  await ctx.refresh([ctx.targetDir]);

  if (errors.length > 0) {
    ctx.notify(
      succeeded > 0
        ? t('files.actions.convertPartialError', {
            succeeded,
            failed: errors.length,
            error: errors[0],
          })
        : t('files.actions.convertFailed', { error: errors[0] })
    );
  } else if (entries.length > 1) {
    ctx.notify(
      t('files.actions.convertedFiles', {
        count: succeeded,
        format: format.toUpperCase(),
      })
    );
  }
}

const IMAGE_CONVERT_ACTIONS: FileContextAction[] = IMAGE_CONVERT_TARGETS.map((target) => ({
  id: target.id,
  extensionId: 'files',
  label: target.label,
  description: target.description,
  icon: 'file',
  group: 'convert',
  priority: target.priority,
  match: {
    target: 'file',
    kinds: ['image'],
    extensions: RASTER_IMAGE_EXTENSIONS,
  },
  isAvailable: () => typeof window !== 'undefined' && Boolean(window.grove?.files?.convertImage),
  when: ({ entry }) => !isAlreadyInFormat(entryExtension(entry), target.format),
  run: (ctx) => convertImageFormat(ctx, target.format),
}));

const AUDIO_CONVERT_ACTIONS: FileContextAction[] = AUDIO_CONVERT_TARGETS.map((target, index) => ({
  id: `files.convert-audio-${target.format}`,
  extensionId: 'files',
  label: target.label,
  description: target.description,
  icon: 'file',
  group: 'convert',
  priority: 60 + index,
  match: { target: 'file', kinds: ['audio'] },
  isAvailable: () => typeof window !== 'undefined' && Boolean(window.grove?.files?.convertMedia),
  when: ({ entry }) => !isAlreadyInFormat(entryExtension(entry), target.format),
  run: (ctx) => convertMediaFormat(ctx, target.format),
}));

const VIDEO_AUDIO_CONVERT_ACTIONS: FileContextAction[] = AUDIO_CONVERT_TARGETS.map(
  (target, index) => ({
    id: `files.extract-audio-${target.format}`,
    extensionId: 'files',
    label: target.label,
    description: `Extract audio as ${target.label}`,
    icon: 'transcript',
    group: 'convert',
    priority: 60 + index,
    match: { target: 'file', kinds: ['video'] },
    isAvailable: () => typeof window !== 'undefined' && Boolean(window.grove?.files?.convertMedia),
    run: (ctx) => convertMediaFormat(ctx, target.format),
  })
);

const VIDEO_CONVERT_ACTIONS: FileContextAction[] = VIDEO_CONVERT_TARGETS.map((target, index) => ({
  id: `files.convert-video-${target.format}`,
  extensionId: 'files',
  label: target.label,
  description: target.description,
  icon: 'file',
  group: 'convert',
  priority: 70 + index,
  match: { target: 'file', kinds: ['video'] },
  isAvailable: () => typeof window !== 'undefined' && Boolean(window.grove?.files?.convertMedia),
  when: ({ entry }) => !isAlreadyInFormat(entryExtension(entry), target.format),
  run: (ctx) => convertMediaFormat(ctx, target.format),
}));

export const NATIVE_FILE_CONTEXT_ACTIONS: FileContextAction[] = [
  {
    id: 'files.transcribe-media',
    extensionId: 'files',
    label: (ctx) => {
      const count = getTranscribableEntries(ctx).length;
      if (count > 1) return t('files.actions.transcribeMany', { count });
      return ctx.entry?.kind === 'video'
        ? t('files.actions.transcribeVideo')
        : t('files.actions.transcribeAudio');
    },
    description: 'Transcribe locally with Whisper and write a .txt file beside the media',
    icon: 'transcript',
    group: 'utility',
    priority: 10,
    match: { target: 'file', kinds: ['audio', 'video'] },
    isAvailable: () =>
      typeof window !== 'undefined' && Boolean(window.grove?.files?.transcribeMedia),
    run: transcribeMediaEntries,
  },
  {
    id: 'files.cutout-subject',
    extensionId: 'files',
    label: (ctx) => {
      const count = getImageEntries(ctx).length;
      return count > 1
        ? t('files.actions.cutoutMany', { count })
        : t('files.actions.cutoutSubject');
    },
    description: 'Remove background using macOS Vision and create a transparent PNG',
    icon: 'cutout',
    group: 'utility',
    priority: 20,
    match: {
      target: 'file',
      kinds: ['image'],
      extensions: ['png', 'jpg', 'jpeg', 'heic', 'webp', 'gif', 'bmp', 'tiff', 'tif', 'avif'],
    },
    isAvailable: () => typeof window !== 'undefined' && Boolean(window.grove?.files?.cutoutSubject),
    run: cutoutSubjectEntries,
  },
  ...IMAGE_CONVERT_ACTIONS,
  ...AUDIO_CONVERT_ACTIONS,
  ...VIDEO_AUDIO_CONVERT_ACTIONS,
  ...VIDEO_CONVERT_ACTIONS,
  {
    id: 'files.share-airdrop',
    extensionId: 'files',
    label: 'Share (AirDrop…)',
    description: 'Open the native macOS share menu (AirDrop, Mail, Messages…)',
    icon: 'share',
    group: 'send',
    priority: 90,
    match: { target: 'any' },
    isAvailable: () => typeof window !== 'undefined' && Boolean(window.grove?.files?.shareNative),
    run: async (ctx) => {
      const paths =
        ctx.entries.length > 0 ? ctx.entries.map((e) => e.path) : ctx.entry ? [ctx.entry.path] : [];
      if (paths.length === 0) return;
      try {
        await window.grove?.files?.shareNative?.(paths);
      } catch (err) {
        ctx.notify(t('files.actions.shareFailed', { error: String(err) }));
      }
    },
  },
];
