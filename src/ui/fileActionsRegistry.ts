/**
 * Host SDK — Extensible file context menu action registry.
 *
 * Lives in `lib/extensions/` so that ANY extension (first-party or Marketplace)
 * can declare or register file actions without depending on `features/files/`,
 * and `Files` can consume actions without knowing which extensions are installed.
 *
 * Two contribution modes:
 * 1. Declaratively on a `GroveExtension` via `fileContextActions: [...]`
 * 2. Dynamically at runtime via `registerFileContextAction(...)`
 */

import type {
  FileContextAction,
  FileContextActionContext,
  FileContextActionGroup,
  GroveExtension,
} from '../types';

type RegistryListener = () => void;

const dynamicActions = new Map<string, FileContextAction>();
const listeners = new Set<RegistryListener>();
let version = 0;

function notifyListeners() {
  version += 1;
  listeners.forEach((listener) => listener());
}

/** Register a single file context menu action. Returns an unregister callback. */
export function registerFileContextAction(action: FileContextAction): () => void {
  dynamicActions.set(action.id, action);
  notifyListeners();
  return () => {
    if (dynamicActions.delete(action.id)) {
      notifyListeners();
    }
  };
}

/** Register multiple file context menu actions at once. Returns an unregister callback. */
export function registerFileContextActions(actions: readonly FileContextAction[]): () => void {
  for (const action of actions) {
    dynamicActions.set(action.id, action);
  }
  notifyListeners();
  return () => {
    let changed = false;
    for (const action of actions) {
      if (dynamicActions.delete(action.id)) {
        changed = true;
      }
    }
    if (changed) notifyListeners();
  };
}

/** Unregister a dynamically registered action by its id. */
export function unregisterFileContextAction(id: string): boolean {
  const removed = dynamicActions.delete(id);
  if (removed) notifyListeners();
  return removed;
}

/** Subscribe to registry mutations (compatible with React `useSyncExternalStore`). */
export function subscribeFileContextActions(listener: RegistryListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getFileContextRegistryVersion(): number {
  return version;
}

export function listDynamicFileContextActions(): FileContextAction[] {
  return Array.from(dynamicActions.values());
}

/** Pure predicate checking whether an action applies to the current right-click context. */
export function matchesFileContextAction(
  action: FileContextAction,
  ctx: FileContextActionContext
): boolean {
  if (action.isAvailable) {
    try {
      if (!action.isAvailable()) return false;
    } catch {
      return false;
    }
  }

  const { entry } = ctx;
  const matcher = action.match;

  if (matcher) {
    const inferredTarget =
      matcher.target ?? (matcher.kinds?.length || matcher.extensions?.length ? 'file' : 'any');

    if (inferredTarget === 'background') {
      if (entry !== null) return false;
    } else {
      if (entry === null) return false;
      if (inferredTarget === 'file' && entry.isDirectory) return false;
      if (inferredTarget === 'directory' && !entry.isDirectory) return false;
    }

    if (matcher.kinds && matcher.kinds.length > 0) {
      if (!entry || !matcher.kinds.includes(entry.kind)) return false;
    }

    if (matcher.extensions && matcher.extensions.length > 0) {
      const ext = entry?.extension?.toLowerCase() ?? '';
      if (!ext || !matcher.extensions.some((allowed) => allowed.toLowerCase() === ext)) {
        return false;
      }
    }
  }

  if (action.when) {
    try {
      return Boolean(action.when(ctx));
    } catch {
      return false;
    }
  }

  return true;
}

export function resolveActionLabel(
  action: FileContextAction,
  ctx: FileContextActionContext
): string {
  return typeof action.label === 'function' ? action.label(ctx) : action.label;
}

export interface GroupedFileContextActions {
  open: FileContextAction[];
  send: FileContextAction[];
  convert: FileContextAction[];
  utility: FileContextAction[];
}

/**
 * Collect, deduplicate, filter, and sort all matching file context actions from
 * active Grove extensions and dynamic runtime registrations.
 *
 * When `enabledExtensionIds` is provided, actions belonging to uninstalled or
 * disabled extensions are automatically omitted (core built-in ids can be passed
 * in `alwaysEnabledIds`, e.g. `new Set(['files'])`).
 */
export function resolveFileContextActions(
  ctx: FileContextActionContext,
  opts?: {
    extensions?: readonly GroveExtension[];
    enabledExtensionIds?: ReadonlySet<string> | null;
    alwaysEnabledIds?: ReadonlySet<string>;
  }
): FileContextAction[] {
  const byId = new Map<string, FileContextAction>();

  if (opts?.extensions) {
    for (const ext of opts.extensions) {
      if (!ext.fileContextActions) continue;
      for (const action of ext.fileContextActions) {
        byId.set(action.id, action);
      }
    }
  }

  for (const action of dynamicActions.values()) {
    byId.set(action.id, action);
  }

  const enabledSet = opts?.enabledExtensionIds ?? null;
  const alwaysEnabled = opts?.alwaysEnabledIds;

  const matched = Array.from(byId.values()).filter((action) => {
    if (
      enabledSet &&
      !enabledSet.has(action.extensionId) &&
      !(alwaysEnabled && alwaysEnabled.has(action.extensionId))
    ) {
      return false;
    }
    return matchesFileContextAction(action, ctx);
  });

  matched.sort((a, b) => {
    const prioDiff = (a.priority ?? 50) - (b.priority ?? 50);
    if (prioDiff !== 0) return prioDiff;
    const labelA = resolveActionLabel(a, ctx);
    const labelB = resolveActionLabel(b, ctx);
    return labelA.localeCompare(labelB, 'fr');
  });

  return matched;
}

export function groupFileContextActions(
  actions: readonly FileContextAction[]
): GroupedFileContextActions {
  const grouped: GroupedFileContextActions = {
    open: [],
    send: [],
    convert: [],
    utility: [],
  };
  for (const action of actions) {
    const key: FileContextActionGroup =
      action.group === 'open' || action.group === 'send' || action.group === 'convert'
        ? action.group
        : 'utility';
    grouped[key].push(action);
  }
  return grouped;
}

/**
 * Resolve the highest-priority Grove extension action that should handle
 * opening `ctx.entry` by default (before falling back to the OS app via
 * `openPath`).
 *
 * Only non-directory, non-app files with matching `group: 'open'` actions
 * whose `defaultOpen` flag/predicate is truthy are eligible.
 */
export function resolveDefaultFileOpenAction(
  ctx: FileContextActionContext,
  opts?: {
    extensions?: readonly GroveExtension[];
    enabledExtensionIds?: ReadonlySet<string> | null;
    alwaysEnabledIds?: ReadonlySet<string>;
  }
): FileContextAction | null {
  const { entry } = ctx;
  if (!entry || entry.isDirectory || entry.kind === 'app') return null;

  const actions = resolveFileContextActions(ctx, opts);
  const candidates = actions.filter((action) => {
    if (action.group !== 'open' || !action.defaultOpen) return false;
    if (typeof action.defaultOpen === 'function') {
      try {
        return Boolean(action.defaultOpen(ctx));
      } catch {
        return false;
      }
    }
    return true;
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const prioA = a.defaultOpenPriority ?? a.priority ?? 50;
    const prioB = b.defaultOpenPriority ?? b.priority ?? 50;
    if (prioA !== prioB) return prioA - prioB;
    return resolveActionLabel(a, ctx).localeCompare(resolveActionLabel(b, ctx), 'fr');
  });

  return candidates[0] ?? null;
}
