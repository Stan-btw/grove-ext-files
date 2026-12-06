/**
 * AI agent tools for the Files / Finder extension.
 *
 * Aggregates the three tool groups and re-exports the shared helpers so callers
 * (and tests) only need to import from `features/files/agent`.
 */
import type { ToolDef } from '../../types';
import { filesInspectTools } from './filesInspectTools';
import { filesCrudTools } from './filesCrudTools';
import { filesVisionTools } from './filesVisionTools';

export const filesTools: ToolDef[] = [
  ...filesInspectTools,
  ...filesCrudTools,
  ...filesVisionTools,
];

export * from './filesShared';
