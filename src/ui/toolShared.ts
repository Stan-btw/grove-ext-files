import type { ComposerPatch } from '../types';

/**
 * Composer sink: in Anansi Composer mode the bridge passes one of these so
 * file-mutating tools queue a proposed change for the user to review instead
 * of writing to disk, and shell commands queue for approval instead of running.
 * Each method returns the tool-result string shown to the model.
 */
export interface ComposerHooks {
  queue: (patch: Omit<ComposerPatch, 'patchId'>) => Promise<string>;
  queueCommand: (command: { cmd: string; cwd?: string }) => Promise<string>;
}

export const FILE_ACCESS_DISABLED =
  'File access is disabled. The user can enable it in Settings -> AI -> Permissions.';
const MAX_TOOL_FILE_CHARS = 12_000;

export function truncateForModel(content: string): string {
  if (content.length <= MAX_TOOL_FILE_CHARS) return content;
  return `${content.slice(0, MAX_TOOL_FILE_CHARS)}\n…[truncated ${content.length - MAX_TOOL_FILE_CHARS} characters]`;
}

export function argString(args: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = args[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}
