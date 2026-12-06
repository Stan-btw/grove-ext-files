import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { REGISTERED_EXTENSIONS } from '../../ui/extensionRegistryStub';
import type { FileContextAction, FileContextActionContext } from '../../types';
import {
  getFileContextRegistryVersion,
  resolveDefaultFileOpenAction,
  resolveFileContextActions,
  subscribeFileContextActions,
} from '../../ui/fileActionsRegistry';

/** Only Files' own native actions are always enabled inside Files. */
const ALWAYS_ENABLED_EXTENSION_IDS = new Set<string>(['files']);

export function useFileContextActions() {
  const registryVersion = useSyncExternalStore(
    subscribeFileContextActions,
    getFileContextRegistryVersion,
    getFileContextRegistryVersion
  );

  const [enabledExtensionIds, setEnabledExtensionIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    let active = true;
    const loadEnabled = async () => {
      try {
        const list = await window.grove?.extensions?.list?.();
        if (!active || !Array.isArray(list)) return;
        const disabledInDisk = new Set<string>();
        const enabled = new Set<string>(['files']);
        for (const ext of list) {
          if (ext.enabled) enabled.add(ext.id);
          else disabledInDisk.add(ext.id);
        }
        for (const ext of REGISTERED_EXTENSIONS) {
          if (!disabledInDisk.has(ext.id)) {
            enabled.add(ext.id);
          }
        }
        setEnabledExtensionIds(enabled);
      } catch {
        // Outside Tauri or before bridge init: fall back to runtime `isAvailable()` checks.
      }
    };

    void loadEnabled();
    const onFocus = () => void loadEnabled();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const getActionsFor = useCallback(
    (ctx: FileContextActionContext): FileContextAction[] => {
      void registryVersion;
      return resolveFileContextActions(ctx, {
        extensions: REGISTERED_EXTENSIONS,
        enabledExtensionIds,
        alwaysEnabledIds: ALWAYS_ENABLED_EXTENSION_IDS,
      });
    },
    [registryVersion, enabledExtensionIds]
  );

  const getDefaultOpenActionFor = useCallback(
    (ctx: FileContextActionContext): FileContextAction | null => {
      void registryVersion;
      return resolveDefaultFileOpenAction(ctx, {
        extensions: REGISTERED_EXTENSIONS,
        enabledExtensionIds,
        alwaysEnabledIds: ALWAYS_ENABLED_EXTENSION_IDS,
      });
    },
    [registryVersion, enabledExtensionIds]
  );

  return { getActionsFor, getDefaultOpenActionFor };
}
