/**
 * Files agent tools — local image vision.
 *
 * Grove already runs llama.cpp with an auto-detected mmproj, so local images can
 * be described without a cloud round-trip. Requests go through
 * `window.grove.ai.analyzeImage`, which handles role selection, mmproj restarts,
 * and the OpenAI-style `image_url` payload.
 */
import type { ToolDef } from '../../types';
import { argString } from '../../ui/toolShared';
import type { FilesEntry } from '../model/types';
import { clip, errorMessage, fileAccessError, isImagePath } from './filesShared';

const VISION_MAX_TOKENS = 320;
const SEARCH_MAX_TOKENS = 180;
const MAX_SEARCH_RESULTS = 20;

interface ImageCandidate {
  entry: FilesEntry;
  description: string;
  match: boolean;
}

function visionUnavailable(): string {
  return 'Local vision is unavailable: the GROVE AI bridge does not expose analyzeImage. Update Grove or configure a vision model in Settings -> AI.';
}

function describePrompt(question?: string): string {
  const base =
    'Décris cette image de façon factuelle et concise, en français. ' +
    'Donne le sujet principal, les couleurs dominantes, tout texte visible, et le type de scène. ' +
    'Réponds en 2 à 4 phrases maximum, sans préambule.';
  const extra = question?.trim();
  return extra ? `${base}\nQuestion spécifique : ${extra}` : base;
}

function searchPrompt(description: string): string {
  return [
    `Tu participes à une recherche visuelle. Description recherchée : "${description}".`,
    'Analyse l\'image et réponds EXACTEMENT sur deux lignes :',
    'MATCH: oui ou non',
    'DESCRIPTION: une phrase factuelle en français (sujet, couleurs dominantes, texte visible).',
  ].join('\n');
}

function parseMatch(text: string): boolean {
  const explicit = text.match(/match\s*[:=]\s*(oui|yes|true|non|no|false)/i);
  if (explicit) return /^(oui|yes|true)$/i.test(explicit[1]);
  return /^(oui|yes|true)\b/i.test(text.trim());
}

function extractDescription(text: string): string {
  const line = text
    .split('\n')
    .map((part) => part.trim())
    .find((part) => /^description\s*[:=]/i.test(part));
  return clip(line ? line.replace(/^description\s*[:=]\s*/i, '') : text, 240);
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await mapper(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

export const filesVisionTools: ToolDef[] = [
  {
    name: 'files_describe_image',
    category: 'file',
    promptLine:
      'files_describe_image {"path": "/absolute/img.png", "question": "optional focus"} — describe a local image with the on-device vision model (subject, colors, visible text, scene type).',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute path to a local raster image.' },
        question: {
          type: 'string',
          description: 'Optional specific question about the image (e.g. "what is the red shape?").',
        },
      },
      required: ['path'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const path = argString(args, 'path', 'file', 'image');
      if (!path) return 'files_describe_image requires a "path" argument.';
      if (!isImagePath(path)) {
        return `"${path}" does not look like an image file. Use files_inspect for metadata.`;
      }
      if (typeof window.grove.ai?.analyzeImage !== 'function') return visionUnavailable();

      try {
        const preview = await window.grove.files.preview(path);
        if (preview.kind !== 'image' || !preview.dataUrl) {
          return `"${path}" has no raster preview (kind: ${preview.kind}). Supported formats: png, jpg, jpeg, webp, gif, bmp.`;
        }
        const result = await window.grove.ai.analyzeImage({
          dataUrl: preview.dataUrl,
          prompt: describePrompt(argString(args, 'question', 'prompt')),
          maxTokens: VISION_MAX_TOKENS,
          agent: ctx.agent,
        });
        if (!result.ok || !result.text) {
          return `Could not describe ${path}: ${result.error ?? 'the vision model returned no text'}`;
        }
        return `Image: ${path}\nDescription:\n${result.text}`;
      } catch (err) {
        return `Error describing ${path}: ${errorMessage(err)}`;
      }
    },
  },
  {
    name: 'files_search_images',
    category: 'file',
    promptLine:
      'files_search_images {"dir": "/absolute/dir", "description": "large red circle on white background", "limit": 10} — analyze local images with the vision model and return the best visual match first.',
    parameters: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: 'Absolute folder containing the images.' },
        description: {
          type: 'string',
          description: 'Plain-language description of the image to find.',
        },
        limit: {
          type: 'integer',
          description: 'Maximum images to analyze (default 10, max 20).',
        },
      },
      required: ['dir', 'description'],
      additionalProperties: true,
    },
    execute: async (args, ctx) => {
      const denied = fileAccessError(ctx);
      if (denied) return denied;
      const dir = argString(args, 'dir', 'path', 'folder', 'directory');
      const description = argString(args, 'description', 'query', 'prompt');
      if (!dir || !description) {
        return 'files_search_images requires both "dir" and "description".';
      }
      if (typeof window.grove.ai?.analyzeImage !== 'function') return visionUnavailable();

      const limitRaw = Number(args.limit);
      const limit =
        Number.isFinite(limitRaw) && limitRaw > 0
          ? Math.min(MAX_SEARCH_RESULTS, Math.max(1, Math.trunc(limitRaw)))
          : 10;

      try {
        const entries = await window.grove.files.listDir(dir);
        const images = entries.filter((entry) => !entry.isDirectory && isImagePath(entry.path));
        if (images.length === 0) return `No supported images found in ${dir}.`;
        const selected = images.slice(0, limit);

        const candidates = await mapWithConcurrency<FilesEntry, ImageCandidate>(
          selected,
          2,
          async (entry) => {
            try {
              const preview = await window.grove.files.preview(entry.path);
              if (preview.kind !== 'image' || !preview.dataUrl) {
                return {
                  entry,
                  description: `no raster preview available (${preview.kind})`,
                  match: false,
                };
              }
              const result = await window.grove.ai.analyzeImage({
                dataUrl: preview.dataUrl,
                prompt: searchPrompt(description),
                maxTokens: SEARCH_MAX_TOKENS,
                agent: ctx.agent,
              });
              if (!result.ok || !result.text) {
                return {
                  entry,
                  description: `vision error: ${result.error ?? 'no response'}`,
                  match: false,
                };
              }
              return {
                entry,
                description: extractDescription(result.text),
                match: parseMatch(result.text),
              };
            } catch (err) {
              return { entry, description: `vision error: ${errorMessage(err)}`, match: false };
            }
          }
        );

        const matches = candidates.filter((candidate) => candidate.match);
        const ranked = [...matches, ...candidates.filter((candidate) => !candidate.match)];
        const lines = [
          `Visual search for "${description}" in ${dir} — ${selected.length} of ${images.length} image(s) analyzed.`,
        ];
        if (matches.length > 0) {
          lines.push(`Best match: ${matches[0].entry.path} — ${matches[0].description}`);
        } else {
          lines.push('No image visually matched the description. Closest candidates:');
        }
        lines.push('Results:');
        for (const candidate of ranked) {
          const tag = candidate.match ? 'MATCH' : 'no';
          lines.push(`- [${tag}] ${candidate.entry.name} — ${candidate.description}`);
        }
        return lines.join('\n');
      } catch (err) {
        return `Error searching images in ${dir}: ${errorMessage(err)}`;
      }
    },
  },
];
