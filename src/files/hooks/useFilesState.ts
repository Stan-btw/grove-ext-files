import { useCallback, useEffect, useMemo, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import type {
  FilesClipboard,
  FilesDiskInfo,
  FilesEntry,
  FilesFavorite,
  FilesLocation,
  FilesPreview,
  FilesSortDir,
  FilesSortKey,
  FilesSshLocation,
  FilesTab,
  FilesViewMode,
  FileTag,
} from '../model/types';
import {
  baseName,
  computeMillerColumnPaths,
  filterAndSortEntries,
  isPathInside,
  isSshPath,
  normalizePath,
  parentPath,
  parseSshPath,
} from '../model/fileUtils';

const FAVORITES_STORAGE_KEY = 'grove.files.favorites.v1';

function loadFavorites(): FilesFavorite[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function makeTab(rootPath: string, currentPath?: string): FilesTab {
  const normRoot = normalizePath(rootPath);
  const normCurrent = normalizePath(currentPath ?? rootPath);
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    rootPath: normRoot,
    currentPath: normCurrent,
    selectedPath: null,
    history: [normCurrent],
    historyIndex: 0,
  };
}

export function useFilesState(initialPath?: string) {
  const [homePath, setHomePath] = useState<string>('');
  const [locations, setLocations] = useState<FilesLocation[]>([]);
  const [diskInfo, setDiskInfo] = useState<FilesDiskInfo | null>(null);
  const [sshLocations, setSshLocations] = useState<FilesSshLocation[]>([]);
  const [sshLoading, setSshLoading] = useState<boolean>(false);
  const [favorites, setFavorites] = useState<FilesFavorite[]>(() => loadFavorites());
  const [tabs, setTabs] = useState<FilesTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>('');
  const [rawEntriesByDir, setRawEntriesByDir] = useState<Record<string, FilesEntry[]>>({});
  const [loadingDirs, setLoadingDirs] = useState<Record<string, boolean>>({});
  const [viewMode, setViewMode] = useState<FilesViewMode>('columns');
  const [sortKey, setSortKey] = useState<FilesSortKey>('name');
  const [sortDir, setSortDir] = useState<FilesSortDir>('asc');
  const [showHidden, setShowHidden] = useState<boolean>(false);
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [clipboard, setClipboard] = useState<FilesClipboard | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [preview, setPreview] = useState<FilesPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null,
    [tabs, activeTabId]
  );

  const loadDir = useCallback(
    async (dirPath: string) => {
      const norm = normalizePath(dirPath);
      if (!norm.startsWith('/') && !isSshPath(norm)) return;
      if (!window.grove?.files?.listDir) return;
      setLoadingDirs((prev) => ({ ...prev, [norm]: true }));
      try {
        const list = await window.grove.files.listDir(norm, true);
        setRawEntriesByDir((prev) => ({ ...prev, [norm]: list }));
      } catch (err) {
        flashStatus(`Erreur : ${String(err)}`);
      } finally {
        setLoadingDirs((prev) => ({ ...prev, [norm]: false }));
      }
    },
    [flashStatus]
  );

  // Bootstrap locations & initial tab
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [home, locs, disk] = await Promise.all([
          window.grove?.getHome?.() ?? Promise.resolve(''),
          window.grove?.files?.getLocations?.() ?? Promise.resolve([]),
          window.grove?.files?.getDiskInfo?.().catch(() => null) ?? Promise.resolve(null),
        ]);
        if (cancelled) return;
        const resolvedHome = normalizePath(home || locs[0]?.path || '/');
        setHomePath(resolvedHome);
        setLocations(locs);
        setDiskInfo(disk);
        const rawInitial = initialPath?.trim() ?? '';
        const expandedInitial =
          rawInitial === '~'
            ? resolvedHome
            : rawInitial.startsWith('~/')
              ? `${resolvedHome}/${rawInitial.slice(2)}`
              : rawInitial && !rawInitial.startsWith('/') && !isSshPath(rawInitial)
                ? `${resolvedHome}/${rawInitial}`
                : rawInitial;
        const startPath = expandedInitial ? normalizePath(expandedInitial) : resolvedHome;
        const rootAnchor = isPathInside(startPath, resolvedHome) ? resolvedHome : startPath;
        const firstTab = makeTab(rootAnchor, startPath);
        setTabs([firstTab]);
        setActiveTabId(firstTab.id);
      } catch (err) {
        if (!cancelled) flashStatus(`Initialisation impossible : ${String(err)}`);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [initialPath, flashStatus]);

  const refreshSshLocations = useCallback(
    async (opts?: { notifyIfEmpty?: boolean }) => {
      if (!window.grove?.files?.getSshLocations) return;
      setSshLoading(true);
      try {
        const list = await window.grove.files.getSshLocations();
        setSshLocations(list);
        if (opts?.notifyIfEmpty && list.length === 0) {
          flashStatus('Aucune session SSH active détectée (connectez-vous via `ssh <hôte>`).');
        }
      } catch (err) {
        if (opts?.notifyIfEmpty) {
          flashStatus(`Détection SSH impossible : ${String(err)}`);
        }
      } finally {
        setSshLoading(false);
      }
    },
    [flashStatus]
  );

  // Poll active SSH sessions on mount, window focus, and every 10s
  useEffect(() => {
    void refreshSshLocations();
    const interval = window.setInterval(() => {
      void refreshSshLocations();
    }, 10_000);
    const handleFocus = () => {
      void refreshSshLocations();
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [refreshSshLocations]);

  // Persist favorites
  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // ignore storage errors
    }
  }, [favorites]);

  const columnPaths = useMemo(() => {
    if (!activeTab) return [];
    return computeMillerColumnPaths(activeTab.rootPath, activeTab.currentPath);
  }, [activeTab]);

  // Ensure every visible column directory is loaded
  useEffect(() => {
    for (const dir of columnPaths) {
      if (rawEntriesByDir[dir] === undefined && !loadingDirs[dir]) {
        void loadDir(dir);
      }
    }
  }, [columnPaths, rawEntriesByDir, loadingDirs, loadDir]);

  // Live FSEvents directory watcher: sync watched dirs & auto-refresh on external changes
  const watchedDirsKey = columnPaths.join('|');
  useEffect(() => {
    if (columnPaths.length === 0 || !window.grove?.files?.watchDirs) return;
    void window.grove.files.watchDirs(columnPaths).catch(() => {});
  }, [watchedDirsKey, columnPaths]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;
    let active = true;
    let unlisten: (() => void) | null = null;
    listen<{ path?: string }>('grove://files-dir-changed', ({ payload }) => {
      if (!active || !payload?.path) return;
      void loadDir(payload.path);
    })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});
    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, [loadDir]);

  const entriesByDir = useMemo(() => {
    const out: Record<string, FilesEntry[]> = {};
    for (const [dir, list] of Object.entries(rawEntriesByDir)) {
      const isRightmost = activeTab && normalizePath(dir) === normalizePath(activeTab.currentPath);
      out[dir] = filterAndSortEntries(list, {
        query: isRightmost || viewMode !== 'columns' ? searchQuery : '',
        showHidden,
        sortKey,
        sortDir,
      });
    }
    return out;
  }, [rawEntriesByDir, activeTab, viewMode, searchQuery, showHidden, sortKey, sortDir]);

  const selectedEntry = useMemo<FilesEntry | null>(() => {
    if (!activeTab?.selectedPath) return null;
    const target = normalizePath(activeTab.selectedPath);
    for (const list of Object.values(rawEntriesByDir)) {
      const found = list.find((item) => normalizePath(item.path) === target);
      if (found) return found;
    }
    return null;
  }, [activeTab?.selectedPath, rawEntriesByDir]);

  const selectedEntryPath = selectedEntry?.path ?? activeTab?.selectedPath ?? null;
  const selectedEntryModified = selectedEntry?.modifiedMs ?? null;

  // Load preview whenever selectedEntry changes
  useEffect(() => {
    if (!showPreview || !selectedEntryPath || !window.grove?.files?.preview) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setPreviewLoading(true);
    window.grove.files
      .preview(selectedEntryPath)
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showPreview, selectedEntryPath, selectedEntryModified]);

  const updateActiveTab = useCallback(
    (updater: (tab: FilesTab) => FilesTab) => {
      setTabs((prev) =>
        prev.map((tab) => (tab.id === activeTab?.id ? updater(tab) : tab))
      );
    },
    [activeTab?.id]
  );

  const navigateTo = useCallback(
    (destPath: string, opts?: { resetRoot?: boolean; selectPath?: string | null }) => {
      const norm = normalizePath(destPath);
      setRenamingPath(null);
      setSelectedPaths(opts?.selectPath ? [normalizePath(opts.selectPath)] : []);
      updateActiveTab((tab) => {
        const nextRoot = opts?.resetRoot
          ? norm
          : isPathInside(norm, tab.rootPath)
            ? tab.rootPath
            : norm;
        const slicedHistory = tab.history.slice(0, tab.historyIndex + 1);
        const pushHistory = slicedHistory[slicedHistory.length - 1] !== norm;
        const nextHistory = pushHistory ? [...slicedHistory, norm] : slicedHistory;
        return {
          ...tab,
          rootPath: nextRoot,
          currentPath: norm,
          selectedPath: opts?.selectPath !== undefined ? opts.selectPath : tab.selectedPath,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
        };
      });
      void loadDir(norm);
    },
    [updateActiveTab, loadDir]
  );

  const selectLocation = useCallback(
    (locPath: string) => {
      setSearchQuery('');
      navigateTo(locPath, { resetRoot: true, selectPath: null });
    },
    [navigateTo]
  );

  const goBack = useCallback(() => {
    if (!activeTab || activeTab.historyIndex <= 0) return;
    const nextIdx = activeTab.historyIndex - 1;
    const target = activeTab.history[nextIdx];
    updateActiveTab((tab) => ({
      ...tab,
      rootPath: isPathInside(target, tab.rootPath) ? tab.rootPath : target,
      currentPath: target,
      historyIndex: nextIdx,
    }));
    void loadDir(target);
  }, [activeTab, updateActiveTab, loadDir]);

  const goForward = useCallback(() => {
    if (!activeTab || activeTab.historyIndex >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIndex + 1;
    const target = activeTab.history[nextIdx];
    updateActiveTab((tab) => ({
      ...tab,
      rootPath: isPathInside(target, tab.rootPath) ? tab.rootPath : target,
      currentPath: target,
      historyIndex: nextIdx,
    }));
    void loadDir(target);
  }, [activeTab, updateActiveTab, loadDir]);

  const goUp = useCallback(() => {
    if (!activeTab) return;
    const parent = parentPath(activeTab.currentPath);
    if (!parent) return;
    navigateTo(parent, { selectPath: activeTab.currentPath });
  }, [activeTab, navigateTo]);

  const selectEntry = useCallback(
    (
      entry: FilesEntry,
      sourceDir?: string,
      opts?: { metaKey?: boolean; shiftKey?: boolean; list?: FilesEntry[] }
    ) => {
      const normPath = normalizePath(entry.path);
      if (opts?.metaKey) {
        setSelectedPaths((prev) => {
          const exists = prev.some((p) => normalizePath(p) === normPath);
          const next = exists
            ? prev.filter((p) => normalizePath(p) !== normPath)
            : [...prev, normPath];
          updateActiveTab((tab) => ({
            ...tab,
            selectedPath: next[next.length - 1] ?? null,
          }));
          return next;
        });
        return;
      }

      if (opts?.shiftKey && opts.list && opts.list.length > 0 && activeTab?.selectedPath) {
        const anchorNorm = normalizePath(activeTab.selectedPath);
        const anchorIdx = opts.list.findIndex((i) => normalizePath(i.path) === anchorNorm);
        const targetIdx = opts.list.findIndex((i) => normalizePath(i.path) === normPath);
        if (anchorIdx !== -1 && targetIdx !== -1) {
          const [start, end] = anchorIdx < targetIdx ? [anchorIdx, targetIdx] : [targetIdx, anchorIdx];
          const rangePaths = opts.list.slice(start, end + 1).map((i) => normalizePath(i.path));
          setSelectedPaths(rangePaths);
          updateActiveTab((tab) => ({ ...tab, selectedPath: normPath }));
          return;
        }
      }

      setSelectedPaths([normPath]);
      if (viewMode === 'columns') {
        if (entry.isDirectory && entry.kind !== 'app') {
          navigateTo(entry.path, { selectPath: entry.path });
        } else {
          updateActiveTab((tab) => ({
            ...tab,
            currentPath: sourceDir ? normalizePath(sourceDir) : tab.currentPath,
            selectedPath: entry.path,
          }));
        }
      } else {
        updateActiveTab((tab) => ({ ...tab, selectedPath: entry.path }));
      }
    },
    [viewMode, navigateTo, updateActiveTab, activeTab?.selectedPath]
  );

  const selectAllEntries = useCallback(
    (entries: FilesEntry[]) => {
      const paths = entries.map((e) => normalizePath(e.path));
      setSelectedPaths(paths);
      if (paths.length > 0) {
        updateActiveTab((tab) => ({ ...tab, selectedPath: paths[0] }));
      }
    },
    [updateActiveTab]
  );

  const clearMultiSelection = useCallback(() => {
    setSelectedPaths([]);
  }, []);

  const openEntry = useCallback(
    (entry: FilesEntry) => {
      if (entry.isDirectory && entry.kind !== 'app') {
        navigateTo(entry.path, { selectPath: null });
      } else if (isSshPath(entry.path)) {
        updateActiveTab((tab) => ({ ...tab, selectedPath: entry.path }));
        setShowPreview(true);
      } else {
        void window.grove?.openPath?.(entry.path);
      }
    },
    [navigateTo, updateActiveTab]
  );

  const addTab = useCallback(() => {
    const base = activeTab?.currentPath || homePath || '/';
    const root = activeTab?.rootPath || base;
    const next = makeTab(root, base);
    setTabs((prev) => [...prev, next]);
    setActiveTabId(next.id);
  }, [activeTab, homePath]);

  const closeTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const idx = prev.findIndex((t) => t.id === tabId);
        const next = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          const fallback = next[Math.max(0, idx - 1)] ?? next[0];
          if (fallback) setActiveTabId(fallback.id);
        }
        return next;
      });
    },
    [activeTabId]
  );

  const refreshDirs = useCallback(
    async (dirs?: string[]) => {
      const unique = new Set<string>(dirs ?? columnPaths);
      await Promise.all([...unique].map((d) => loadDir(d)));
    },
    [columnPaths, loadDir]
  );

  const createFolder = useCallback(
    async (parentDir: string, name: string) => {
      try {
        const created = await window.grove.files.createDir(parentDir, name);
        await loadDir(parentDir);
        updateActiveTab((tab) => ({ ...tab, selectedPath: created.path }));
        flashStatus(`Dossier « ${created.name} » créé`);
      } catch (err) {
        flashStatus(`Création impossible : ${String(err)}`);
      }
    },
    [loadDir, updateActiveTab, flashStatus]
  );

  const createFile = useCallback(
    async (parentDir: string, name: string) => {
      try {
        const created = await window.grove.files.createFile(parentDir, name);
        await loadDir(parentDir);
        updateActiveTab((tab) => ({ ...tab, selectedPath: created.path }));
        flashStatus(`Fichier « ${created.name} » créé`);
      } catch (err) {
        flashStatus(`Création impossible : ${String(err)}`);
      }
    },
    [loadDir, updateActiveTab, flashStatus]
  );

  const commitRename = useCallback(
    async (targetPath: string, newName: string) => {
      setRenamingPath(null);
      const trimmed = newName.trim();
      if (!trimmed || trimmed === baseName(targetPath)) return;
      try {
        const renamed = await window.grove.files.rename(targetPath, trimmed);
        const dir = parentPath(targetPath);
        if (dir) await loadDir(dir);
        updateActiveTab((tab) => ({
          ...tab,
          selectedPath: tab.selectedPath === targetPath ? renamed.path : tab.selectedPath,
          currentPath: tab.currentPath === targetPath ? renamed.path : tab.currentPath,
        }));
        flashStatus(`Renommé en « ${renamed.name} »`);
      } catch (err) {
        flashStatus(`Renommage impossible : ${String(err)}`);
      }
    },
    [loadDir, updateActiveTab, flashStatus]
  );

  const duplicateEntry = useCallback(
    async (entry: FilesEntry) => {
      try {
        const created = await window.grove.files.duplicate([entry.path]);
        const dir = parentPath(entry.path);
        if (dir) await loadDir(dir);
        if (created[0]) {
          updateActiveTab((tab) => ({ ...tab, selectedPath: created[0].path }));
          flashStatus(`Dupliqué : « ${created[0].name} »`);
        }
      } catch (err) {
        flashStatus(`Duplication impossible : ${String(err)}`);
      }
    },
    [loadDir, updateActiveTab, flashStatus]
  );

  const pasteInto = useCallback(
    async (destDir: string) => {
      if (!clipboard || clipboard.paths.length === 0) return;
      try {
        const sourceParents = clipboard.paths
          .map((p) => parentPath(p))
          .filter((p): p is string => Boolean(p));

        const results =
          clipboard.mode === 'copy'
            ? await window.grove.files.copy(clipboard.paths, destDir)
            : await window.grove.files.move(clipboard.paths, destDir);

        if (clipboard.mode === 'cut') {
          setClipboard(null);
        }
        await refreshDirs([destDir, ...sourceParents]);
        if (results[0]) {
          updateActiveTab((tab) => ({ ...tab, selectedPath: results[0].path }));
        }
        flashStatus(
          clipboard.mode === 'copy'
            ? `${results.length} élément(s) copié(s)`
            : `${results.length} élément(s) déplacé(s)`
        );
      } catch (err) {
        flashStatus(`Collage impossible : ${String(err)}`);
      }
    },
    [clipboard, refreshDirs, updateActiveTab, flashStatus]
  );

  const moveEntries = useCallback(
    async (sourcePaths: string[], destDir: string) => {
      try {
        const sourceParents = sourcePaths
          .map((p) => parentPath(p))
          .filter((p): p is string => Boolean(p));
        const moved = await window.grove.files.move(sourcePaths, destDir);
        await refreshDirs([destDir, ...sourceParents]);
        flashStatus(`${moved.length} élément(s) déplacé(s) vers ${baseName(destDir)}`);
      } catch (err) {
        flashStatus(`Déplacement impossible : ${String(err)}`);
      }
    },
    [refreshDirs, flashStatus]
  );

  const trashEntry = useCallback(
    async (entry: FilesEntry) => {
      try {
        const remote = isSshPath(entry.path);
        if (remote) {
          await window.grove.files.sshDelete(entry.path);
        } else {
          await window.grove.trashItem(entry.path);
        }
        const dir = parentPath(entry.path);
        if (dir) await loadDir(dir);
        updateActiveTab((tab) => ({
          ...tab,
          selectedPath: tab.selectedPath === entry.path ? null : tab.selectedPath,
          currentPath:
            tab.currentPath === entry.path && dir ? dir : tab.currentPath,
        }));
        flashStatus(
          remote
            ? `« ${entry.name} » supprimé sur le serveur SSH`
            : `« ${entry.name} » placé dans la corbeille`
        );
      } catch (err) {
        flashStatus(`Suppression impossible : ${String(err)}`);
      }
    },
    [loadDir, updateActiveTab, flashStatus]
  );

  const toggleFavorite = useCallback((entry: FilesEntry) => {
    const norm = normalizePath(entry.path);
    setFavorites((prev) => {
      const exists = prev.some((f) => normalizePath(f.path) === norm);
      if (exists) return prev.filter((f) => normalizePath(f.path) !== norm);
      return [...prev, { path: norm, label: entry.name }];
    });
  }, []);

  const removeFavorite = useCallback((favPath: string) => {
    const norm = normalizePath(favPath);
    setFavorites((prev) => prev.filter((f) => normalizePath(f.path) !== norm));
  }, []);

  const isFavorite = useCallback(
    (path: string) => favorites.some((f) => normalizePath(f.path) === normalizePath(path)),
    [favorites]
  );

  const copyPathToClipboard = useCallback(
    async (path: string) => {
      try {
        await window.grove?.writeClipboard?.(path);
        flashStatus('Chemin copié dans le presse-papiers');
      } catch {
        navigator.clipboard?.writeText(path).catch(() => {});
        flashStatus('Chemin copié');
      }
    },
    [flashStatus]
  );

  const patchEntryTags = useCallback((entryPath: string, nextTags: FileTag[]) => {
    const target = normalizePath(entryPath);
    setRawEntriesByDir((prev) => {
      let changed = false;
      const next: Record<string, FilesEntry[]> = {};
      for (const [dir, list] of Object.entries(prev)) {
        const idx = list.findIndex((item) => normalizePath(item.path) === target);
        if (idx === -1) {
          next[dir] = list;
        } else {
          changed = true;
          const copy = [...list];
          copy[idx] = { ...copy[idx], tags: nextTags };
          next[dir] = copy;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const listSubdirs = useCallback(
    async (dirPath: string): Promise<FilesEntry[]> => {
      const norm = normalizePath(dirPath);
      const cached = rawEntriesByDir[norm];
      if (cached) {
        return filterAndSortEntries(cached, {
          query: '',
          showHidden,
          sortKey: 'name',
          sortDir: 'asc',
        });
      }
      if (!window.grove?.files?.listDir) return [];
      const list = await window.grove.files.listDir(norm, true);
      setRawEntriesByDir((prev) => ({ ...prev, [norm]: list }));
      return filterAndSortEntries(list, {
        query: '',
        showHidden,
        sortKey: 'name',
        sortDir: 'asc',
      });
    },
    [rawEntriesByDir, showHidden]
  );

  const navigateByInput = useCallback(
    async (rawInput: string): Promise<string | null> => {
      const trimmed = rawInput.trim();
      if (!trimmed) return 'Veuillez saisir un chemin.';

      let candidate = trimmed;
      const activeSsh = activeTab?.currentPath ? parseSshPath(activeTab.currentPath) : null;
      if (isSshPath(candidate)) {
        candidate = normalizePath(candidate);
      } else if (activeSsh) {
        if (candidate === '~') {
          candidate = `ssh://${activeSsh.authority}/~`;
        } else if (candidate.startsWith('~/')) {
          candidate = `ssh://${activeSsh.authority}/${candidate}`;
        } else if (candidate.startsWith('/')) {
          candidate = normalizePath(`ssh://${activeSsh.authority}${candidate}`);
        } else if (candidate === '..') {
          candidate = parentPath(activeTab.currentPath) ?? `ssh://${activeSsh.authority}/`;
        } else {
          const baseRemote = activeSsh.remotePath === '/' ? '' : activeSsh.remotePath;
          candidate = normalizePath(
            `ssh://${activeSsh.authority}${baseRemote}/${candidate.replace(/^\.\//, '')}`
          );
        }
      } else if (candidate === '~') {
        candidate = homePath || '/';
      } else if (candidate.startsWith('~/')) {
        candidate = `${normalizePath(homePath || '/')}/${candidate.slice(2)}`;
      } else if (!candidate.startsWith('/')) {
        const base = activeTab?.currentPath || homePath || '/';
        if (candidate === '..') {
          candidate = parentPath(base) ?? '/';
        } else {
          candidate = `${normalizePath(base)}/${candidate.replace(/^\.\//, '')}`;
        }
      }

      if (window.grove?.files?.resolvePath) {
        try {
          const resolved = await window.grove.files.resolvePath(candidate);
          if (resolved.isDirectory) {
            navigateTo(resolved.path, { selectPath: null });
          } else {
            const parent = resolved.parentPath ?? parentPath(resolved.path) ?? homePath;
            if (parent) {
              navigateTo(parent, { selectPath: resolved.path });
            }
          }
          return null;
        } catch (err) {
          const msg = String(err);
          if (msg.toLowerCase().includes('no such file')) {
            return `Chemin introuvable : « ${trimmed} »`;
          }
          if (msg.toLowerCase().includes('outside the allowed')) {
            return `Accès refusé hors du périmètre autorisé : « ${trimmed} »`;
          }
          return msg;
        }
      }

      navigateTo(candidate, { selectPath: null });
      return null;
    },
    [activeTab?.currentPath, homePath, navigateTo]
  );

  const selectPathOnly = useCallback(
    (path: string | null) => {
      setSelectedPaths(path ? [normalizePath(path)] : []);
      updateActiveTab((tab) => ({ ...tab, selectedPath: path }));
    },
    [updateActiveTab]
  );

  const duplicateEntries = useCallback(
    async (entries: FilesEntry[]) => {
      if (entries.length === 0) return;
      try {
        const created = await window.grove.files.duplicate(entries.map((e) => e.path));
        const parents = Array.from(
          new Set(entries.map((e) => parentPath(e.path)).filter((p): p is string => Boolean(p)))
        );
        await refreshDirs(parents);
        flashStatus(`${created.length} élément(s) dupliqué(s)`);
      } catch (err) {
        flashStatus(`Duplication impossible : ${String(err)}`);
      }
    },
    [refreshDirs, flashStatus]
  );

  const downloadSshEntries = useCallback(
    async (entries: FilesEntry[], opts?: { chooseFolder?: boolean }) => {
      const sshEntries = entries.filter((e) => isSshPath(e.path));
      if (sshEntries.length === 0) return;
      if (!window.grove?.files?.sshDownload) {
        flashStatus('Téléchargement SSH indisponible.');
        return;
      }
      try {
        let targetDir: string | null = null;
        if (opts?.chooseFolder) {
          if (!window.grove?.files?.pickFolder) {
            flashStatus('Sélection de dossier indisponible.');
            return;
          }
          const defaultDownloads = homePath ? `${normalizePath(homePath)}/Downloads` : null;
          const picked = await window.grove.files.pickFolder(defaultDownloads);
          if (!picked) return;
          targetDir = picked;
        }

        flashStatus(
          sshEntries.length === 1
            ? `Téléchargement de « ${sshEntries[0].name} »…`
            : `Téléchargement de ${sshEntries.length} éléments…`
        );

        const downloaded = await window.grove.files.sshDownload(
          sshEntries.map((e) => e.path),
          targetDir
        );

        const destFolder =
          targetDir ?? (homePath ? `${normalizePath(homePath)}/Downloads` : null);
        if (destFolder && rawEntriesByDir[normalizePath(destFolder)] !== undefined) {
          await loadDir(destFolder);
        }

        const destLabel = targetDir ? baseName(targetDir) : 'Téléchargements';
        if (downloaded.length === 1) {
          flashStatus(`« ${downloaded[0].name} » téléchargé dans ${destLabel}`);
        } else {
          flashStatus(`${downloaded.length} éléments téléchargés dans ${destLabel}`);
        }
      } catch (err) {
        flashStatus(`Téléchargement SSH impossible : ${String(err)}`);
      }
    },
    [flashStatus, homePath, loadDir, rawEntriesByDir]
  );

  const trashEntries = useCallback(
    async (entries: FilesEntry[]) => {
      if (entries.length === 0) return;
      try {
        const hasRemote = entries.some((e) => isSshPath(e.path));
        for (const entry of entries) {
          if (isSshPath(entry.path)) {
            await window.grove.files.sshDelete(entry.path);
          } else {
            await window.grove.trashItem(entry.path);
          }
        }
        const parents = Array.from(
          new Set(entries.map((e) => parentPath(e.path)).filter((p): p is string => Boolean(p)))
        );
        await refreshDirs(parents);
        setSelectedPaths([]);
        updateActiveTab((tab) => ({ ...tab, selectedPath: null }));
        flashStatus(
          hasRemote
            ? entries.length === 1
              ? `« ${entries[0].name} » supprimé sur le serveur SSH`
              : `${entries.length} éléments supprimés sur le serveur SSH`
            : entries.length === 1
              ? `« ${entries[0].name} » placé dans la corbeille`
              : `${entries.length} éléments placés dans la corbeille`
        );
      } catch (err) {
        flashStatus(`Suppression impossible : ${String(err)}`);
      }
    },
    [refreshDirs, updateActiveTab, flashStatus]
  );

  const copyEntriesTo = useCallback(
    async (sourcePaths: string[], destDir: string) => {
      if (sourcePaths.length === 0) return;
      try {
        const created = await window.grove.files.copy(sourcePaths, destDir);
        await refreshDirs([destDir]);
        flashStatus(`${created.length} élément(s) copié(s) vers ${baseName(destDir)}`);
      } catch (err) {
        flashStatus(`Copie impossible : ${String(err)}`);
      }
    },
    [refreshDirs, flashStatus]
  );

  const compressEntries = useCallback(
    async (sourcePaths: string[], destDir: string, archiveName?: string) => {
      if (sourcePaths.length === 0 || !window.grove?.files?.compressZip) return;
      try {
        flashStatus('Compression en cours…');
        const created = await window.grove.files.compressZip(sourcePaths, destDir, archiveName);
        await loadDir(destDir);
        updateActiveTab((tab) => ({ ...tab, selectedPath: created.path }));
        setSelectedPaths([normalizePath(created.path)]);
        flashStatus(`Archive « ${created.name} » créée`);
      } catch (err) {
        flashStatus(`Compression impossible : ${String(err)}`);
      }
    },
    [loadDir, updateActiveTab, flashStatus]
  );

  const extractArchiveEntry = useCallback(
    async (entry: FilesEntry) => {
      if (!window.grove?.files?.extractArchive) return;
      try {
        flashStatus(`Extraction de « ${entry.name} »…`);
        const extracted = await window.grove.files.extractArchive(entry.path);
        const dir = parentPath(entry.path);
        if (dir) await loadDir(dir);
        updateActiveTab((tab) => ({ ...tab, selectedPath: extracted.path }));
        setSelectedPaths([normalizePath(extracted.path)]);
        flashStatus(`Extrait dans « ${extracted.name} »`);
      } catch (err) {
        flashStatus(`Extraction impossible : ${String(err)}`);
      }
    },
    [loadDir, updateActiveTab, flashStatus]
  );

  const batchRenameEntries = useCallback(
    async (items: Array<{ path: string; newName: string }>) => {
      if (items.length === 0 || !window.grove?.files?.batchRename) return;
      try {
        const res = await window.grove.files.batchRename(items);
        const parents = Array.from(
          new Set(items.map((i) => parentPath(i.path)).filter((p): p is string => Boolean(p)))
        );
        await refreshDirs(parents);
        setSelectedPaths(res.renamed.map((e) => normalizePath(e.path)));
        if (res.errors.length > 0) {
          flashStatus(`${res.renamed.length} renommé(s), ${res.errors.length} erreur(s)`);
        } else {
          flashStatus(`${res.renamed.length} élément(s) renommé(s)`);
        }
      } catch (err) {
        flashStatus(`Renommage par lot impossible : ${String(err)}`);
      }
    },
    [refreshDirs, flashStatus]
  );

  return {
    homePath,
    locations,
    diskInfo,
    sshLocations,
    sshLoading,
    refreshSshLocations,
    favorites,
    tabs,
    activeTab,
    activeTabId,
    setActiveTabId,
    columnPaths,
    entriesByDir,
    loadingDirs,
    selectedEntry,
    selectedPaths,
    setSelectedPaths,
    viewMode,
    setViewMode,
    sortKey,
    setSortKey,
    sortDir,
    setSortDir,
    showHidden,
    setShowHidden,
    showPreview,
    setShowPreview,
    searchQuery,
    setSearchQuery,
    clipboard,
    setClipboard,
    renamingPath,
    setRenamingPath,
    preview,
    previewLoading,
    statusMessage,
    flashStatus,
    navigateTo,
    navigateByInput,
    listSubdirs,
    selectLocation,
    selectPathOnly,
    selectAllEntries,
    clearMultiSelection,
    goBack,
    goForward,
    goUp,
    selectEntry,
    openEntry,
    addTab,
    closeTab,
    refreshDirs,
    createFolder,
    createFile,
    commitRename,
    duplicateEntry,
    duplicateEntries,
    pasteInto,
    moveEntries,
    copyEntriesTo,
    trashEntry,
    trashEntries,
    downloadSshEntries,
    compressEntries,
    extractArchiveEntry,
    batchRenameEntries,
    toggleFavorite,
    removeFavorite,
    isFavorite,
    copyPathToClipboard,
    patchEntryTags,
  };
}
