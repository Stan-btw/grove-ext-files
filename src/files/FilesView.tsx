import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Eye,
  File as FileIcon,
  Folder,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  PanelLeft,
  Plus,
  Server,
  Tag,
  X,
} from 'lucide-react';
import { WindowQuickSearch } from '../ui/WindowQuickSearch';
import type { QuickSearchItem } from '../ui/quickSearchModel';
import type { FileContextActionContext } from '../types';
import type {
  FilesContextMenuState,
  FilesEntry,
  FilesSmartFolderKind,
  FilesSortKey,
  FileTag,
} from './model/types';
import {
  baseName,
  filterAndSortEntries,
  formatBytes,
  isSshPath,
  normalizePath,
  parentPath,
} from './model/fileUtils';
import { resolveActionLabel } from './model/contextMenuRegistry';
import { useFilesState } from './hooks/useFilesState';
import { useFilesTags } from './hooks/useFilesTags';
import { useFilesSmartSearch } from './hooks/useFilesSmartSearch';
import { useI18n } from '@grove/ui';
import { useFileContextActions } from './hooks/useFileContextActions';
import { FilesSidebar } from './components/FilesSidebar';
import { FilesToolbar } from './components/FilesToolbar';
import { FilesAddressBar } from './components/FilesAddressBar';
import { MillerColumnsView } from './components/MillerColumnsView';
import { FilesListView } from './components/FilesListView';
import { FilesGridView } from './components/FilesGridView';
import { FilesPreviewPane } from './components/FilesPreviewPane';
import { FilesContextMenu } from './components/FilesContextMenu';
import { TagManagerDialog } from './components/TagManagerDialog';
import { BatchRenameDialog } from './components/BatchRenameDialog';
import { FilesShelfBar } from './components/FilesShelfBar';
import { FilesSecondaryPane } from './components/FilesSecondaryPane';

interface FilesViewProps {
  initialPath?: string;
  standalone?: boolean;
}

interface CreatePromptState {
  kind: 'folder' | 'file';
  parentDir: string;
  value: string;
}

export function FilesView({ initialPath, standalone = false }: FilesViewProps) {
  const { t } = useI18n();
  const translateSmart = (key: string, fallback: string) => {
    const val = t(key);
    return val && val !== key ? val : fallback;
  };
  const smartFolderLabels: Record<FilesSmartFolderKind, string> = {
    recent: translateSmart('files.smartFolders.recent', 'Récents (7 jours)'),
    images: translateSmart('files.smartFolders.images', 'Images'),
    large: translateSmart('files.smartFolders.large', 'Gros fichiers (> 50 Mo)'),
  };
  const state = useFilesState(initialPath);
  const tagsState = useFilesTags({
    onPatchEntryTags: state.patchEntryTags,
    onStatus: state.flashStatus,
  });
  const smartState = useFilesSmartSearch({
    searchQuery: state.searchQuery,
    onStatus: state.flashStatus,
  });
  const { getActionsFor, getDefaultOpenActionFor } = useFileContextActions();

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const addressInputRef = useRef<HTMLInputElement | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [dualPane, setDualPane] = useState(false);
  const [shelfOpen, setShelfOpen] = useState(false);
  const [shelfItems, setShelfItems] = useState<FilesEntry[]>([]);
  const [addressEditing, setAddressEditing] = useState(false);
  const [contextMenu, setContextMenu] = useState<FilesContextMenuState | null>(null);
  const [createPrompt, setCreatePrompt] = useState<CreatePromptState | null>(null);
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const [tagDialogState, setTagDialogState] = useState<{
    open: boolean;
    entryPath: string | null;
  }>({ open: false, entryPath: null });

  const activeTab = state.activeTab;
  const currentPath = activeTab?.currentPath ?? state.homePath;
  const currentEntries = useMemo(
    () => state.entriesByDir[currentPath] ?? [],
    [state.entriesByDir, currentPath]
  );

  // Determine whether a virtual flat view is active (Global Search / Tag / Smart Folder)
  const virtualView = useMemo<{
    kind: 'search' | 'tag' | 'smart';
    label: string;
    entries: FilesEntry[];
    loading: boolean;
  } | null>(() => {
    if (smartState.isGlobalSearchActive) {
      return {
        kind: 'search',
        label:
          smartState.searchScope === 'content'
            ? `Contenu : « ${state.searchQuery.trim()} »`
            : `Spotlight : « ${state.searchQuery.trim()} »`,
        entries: filterAndSortEntries(smartState.globalSearchResults, {
          query: '',
          showHidden: state.showHidden,
          sortKey: state.sortKey,
          sortDir: state.sortDir,
        }),
        loading: smartState.globalSearchLoading,
      };
    }
    if (tagsState.activeTag) {
      return {
        kind: 'tag',
        label: `Tag : ${tagsState.activeTag.name}`,
        entries: filterAndSortEntries(tagsState.tagResults, {
          query: state.searchQuery,
          showHidden: state.showHidden,
          sortKey: state.sortKey,
          sortDir: state.sortDir,
        }),
        loading: tagsState.tagLoading,
      };
    }
    if (smartState.activeSmartFolder) {
      return {
        kind: 'smart',
        label: smartFolderLabels[smartState.activeSmartFolder],
        entries: filterAndSortEntries(smartState.smartResults, {
          query: state.searchQuery,
          showHidden: state.showHidden,
          sortKey: state.sortKey,
          sortDir: state.sortDir,
        }),
        loading: smartState.smartLoading,
      };
    }
    return null;
  }, [
    smartState.isGlobalSearchActive,
    smartState.searchScope,
    smartState.globalSearchResults,
    smartState.globalSearchLoading,
    smartState.activeSmartFolder,
    smartState.smartResults,
    smartState.smartLoading,
    tagsState.activeTag,
    tagsState.tagResults,
    tagsState.tagLoading,
    state.searchQuery,
    state.showHidden,
    state.sortKey,
    state.sortDir,
  ]);

  const activeList = virtualView ? virtualView.entries : currentEntries;
  const visibleCount = activeList.length;
  const isAnyLoading =
    Object.values(state.loadingDirs).some(Boolean) || Boolean(virtualView?.loading);

  // Lookup any known entry by normalized path across dirs + virtual views
  const findEntryByPath = useCallback(
    (targetPath: string): FilesEntry | null => {
      const norm = normalizePath(targetPath);
      for (const list of Object.values(state.entriesByDir)) {
        const found = list.find((item) => normalizePath(item.path) === norm);
        if (found) return found;
      }
      if (virtualView) {
        const found = virtualView.entries.find((item) => normalizePath(item.path) === norm);
        if (found) return found;
      }
      return null;
    },
    [state.entriesByDir, virtualView]
  );

  const selectedPathSet = useMemo(
    () => new Set(state.selectedPaths.map((p) => normalizePath(p))),
    [state.selectedPaths]
  );

  const selectedEntries = useMemo<FilesEntry[]>(() => {
    const out: FilesEntry[] = [];
    for (const p of state.selectedPaths) {
      const found = findEntryByPath(p);
      if (found) out.push(found);
    }
    return out;
  }, [state.selectedPaths, findEntryByPath]);

  const effectiveSelectedEntry = useMemo<FilesEntry | null>(() => {
    if (state.selectedEntry) return state.selectedEntry;
    if (!activeTab?.selectedPath) return null;
    return findEntryByPath(activeTab.selectedPath);
  }, [state.selectedEntry, activeTab?.selectedPath, findEntryByPath]);

  const tagDialogEntry = useMemo<FilesEntry | null>(() => {
    if (!tagDialogState.open || !tagDialogState.entryPath) return null;
    return findEntryByPath(tagDialogState.entryPath);
  }, [tagDialogState, findEntryByPath]);

  const cutPaths = useMemo(
    () => new Set(state.clipboard?.mode === 'cut' ? state.clipboard.paths : []),
    [state.clipboard]
  );

  const clearVirtualViews = useCallback(() => {
    tagsState.selectTag(null);
    void smartState.selectSmartFolder(null);
    if (smartState.searchScope !== 'folder') {
      smartState.setSearchScope('folder');
    }
  }, [tagsState, smartState]);

  const refreshAll = useCallback(
    async (dirs?: string[]) => {
      await Promise.all([state.refreshDirs(dirs), state.refreshSshLocations()]);
      tagsState.refreshActiveTag();
      if (smartState.activeSmartFolder) {
        await smartState.selectSmartFolder(smartState.activeSmartFolder);
      }
    },
    [state, tagsState, smartState]
  );

  const openCreatePrompt = useCallback(
    (kind: 'folder' | 'file', parentDir?: string) => {
      const dir = parentDir ?? currentPath;
      if (!dir) return;
      setCreatePrompt({
        kind,
        parentDir: dir,
        value: kind === 'folder' ? 'Nouveau dossier' : 'nouveau-fichier.txt',
      });
    },
    [currentPath]
  );

  const submitCreatePrompt = async () => {
    if (!createPrompt) return;
    const { kind, parentDir, value } = createPrompt;
    const trimmed = value.trim();
    setCreatePrompt(null);
    if (!trimmed) return;
    if (kind === 'folder') {
      await state.createFolder(parentDir, trimmed);
    } else {
      await state.createFile(parentDir, trimmed);
    }
  };

  // Shelf helpers
  const addEntriesToShelf = useCallback(
    (entries: FilesEntry[]) => {
      if (entries.length === 0) return;
      setShelfItems((prev) => {
        const existing = new Set(prev.map((i) => normalizePath(i.path)));
        const added = entries.filter((e) => !existing.has(normalizePath(e.path)));
        return [...prev, ...added];
      });
      setShelfOpen(true);
      state.flashStatus(`${entries.length} élément(s) ajouté(s) à l’étagère`);
    },
    [state]
  );

  const addPathsToShelf = useCallback(
    (paths: string[]) => {
      const found = paths
        .map((p) => findEntryByPath(p))
        .filter((e): e is FilesEntry => Boolean(e));
      addEntriesToShelf(found);
    },
    [findEntryByPath, addEntriesToShelf]
  );

  const handleSelectLocation = useCallback(
    (locPath: string) => {
      clearVirtualViews();
      state.selectLocation(locPath);
    },
    [clearVirtualViews, state]
  );

  const handleSelectTag = useCallback(
    (tag: FileTag) => {
      void smartState.selectSmartFolder(null);
      state.selectPathOnly(null);
      tagsState.selectTag(tag);
    },
    [smartState, state, tagsState]
  );

  const handleSelectSmartFolder = useCallback(
    (kind: FilesSmartFolderKind) => {
      tagsState.selectTag(null);
      state.selectPathOnly(null);
      void smartState.selectSmartFolder(kind);
    },
    [tagsState, state, smartState]
  );

  const handleNavigateBreadcrumb = useCallback(
    (path: string) => {
      clearVirtualViews();
      state.navigateTo(path, { selectPath: null });
    },
    [clearVirtualViews, state]
  );

  const handleSubmitAddressPath = useCallback(
    async (rawPath: string) => {
      const err = await state.navigateByInput(rawPath);
      if (!err) clearVirtualViews();
      return err;
    },
    [state, clearVirtualViews]
  );

  const handleGoUp = useCallback(() => {
    if (virtualView) {
      clearVirtualViews();
      return;
    }
    state.goUp();
  }, [virtualView, clearVirtualViews, state]);

  const handleOpenEntry = useCallback(
    (entry: FilesEntry) => {
      if (entry.isDirectory && entry.kind !== 'app') {
        clearVirtualViews();
        state.openEntry(entry);
        return;
      }

      const openCtx: FileContextActionContext = {
        entry,
        entries: [entry],
        targetDir: parentPath(entry.path) ?? currentPath,
        notify: state.flashStatus,
        refresh: refreshAll,
      };
      const groveOpener = getDefaultOpenActionFor(openCtx);
      if (groveOpener) {
        void groveOpener.run(openCtx);
        return;
      }

      state.openEntry(entry);
    },
    [clearVirtualViews, currentPath, getDefaultOpenActionFor, refreshAll, state]
  );

  const handleToggleTagForSelection = useCallback(
    async (entry: FilesEntry, tag: FileTag) => {
      const targets =
        selectedEntries.length > 1 && selectedPathSet.has(normalizePath(entry.path))
          ? selectedEntries
          : [entry];
      for (const item of targets) {
        await tagsState.toggleEntryTag(item, tag);
      }
    },
    [selectedEntries, selectedPathSet, tagsState]
  );

  const handleOpenInTerminal = (dirOrEntry: string | FilesEntry) => {
    const dir =
      typeof dirOrEntry === 'string'
        ? dirOrEntry
        : dirOrEntry.isDirectory
          ? dirOrEntry.path
          : parentPath(dirOrEntry.path) ?? currentPath;
    void window.grove?.openTerminal?.(dir);
  };

  const handleQuickLook = (entry: FilesEntry) => {
    void window.grove?.quickLook?.(entry.path);
  };

  const handleOpenWith = (entry: FilesEntry) => {
    void window.grove?.openWith?.(entry.path);
  };

  const handleShowInFinder = (targetPath: string) => {
    void window.grove?.showInFinder?.(targetPath);
  };

  const handleOpenTrash = () => {
    if (state.homePath) {
      void window.grove?.openPath?.(`${state.homePath}/.Trash`);
    }
  };

  const handleChangeSort = (key: FilesSortKey) => {
    if (state.sortKey === key) {
      state.setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      state.setSortKey(key);
      state.setSortDir('asc');
    }
  };

  // Context menu targets: full multi-selection when right-clicking a selected item
  const menuTargetEntries = useMemo<FilesEntry[]>(() => {
    if (!contextMenu?.entry) return [];
    const norm = normalizePath(contextMenu.entry.path);
    if (selectedEntries.length > 1 && selectedPathSet.has(norm)) {
      return selectedEntries;
    }
    return [contextMenu.entry];
  }, [contextMenu, selectedEntries, selectedPathSet]);

  const isSshMenuSelection = useMemo(
    () => menuTargetEntries.length > 0 && menuTargetEntries.every((e) => isSshPath(e.path)),
    [menuTargetEntries]
  );

  const menuActionContext = useMemo<FileContextActionContext | undefined>(() => {
    if (!contextMenu) return undefined;
    return {
      entry: contextMenu.entry,
      entries: menuTargetEntries,
      targetDir: contextMenu.targetDir,
      notify: state.flashStatus,
      refresh: refreshAll,
    };
  }, [contextMenu, menuTargetEntries, state.flashStatus, refreshAll]);

  const menuExtensionActions = useMemo(
    () => (menuActionContext ? getActionsFor(menuActionContext) : []),
    [menuActionContext, getActionsFor]
  );

  const menuDefaultOpenLabel = useMemo(() => {
    if (!menuActionContext) return undefined;
    const action = getDefaultOpenActionFor(menuActionContext);
    return action ? resolveActionLabel(action, menuActionContext) : undefined;
  }, [menuActionContext, getDefaultOpenActionFor]);

  const previewActionContext = useMemo<FileContextActionContext | undefined>(() => {
    if (!effectiveSelectedEntry) return undefined;
    return {
      entry: effectiveSelectedEntry,
      entries: selectedEntries.length > 1 ? selectedEntries : [effectiveSelectedEntry],
      targetDir: parentPath(effectiveSelectedEntry.path) ?? currentPath,
      notify: state.flashStatus,
      refresh: refreshAll,
    };
  }, [effectiveSelectedEntry, selectedEntries, currentPath, state.flashStatus, refreshAll]);

  const previewExtensionActions = useMemo(
    () => (previewActionContext ? getActionsFor(previewActionContext) : []),
    [previewActionContext, getActionsFor]
  );

  const previewDefaultOpenLabel = useMemo(() => {
    if (!previewActionContext) return undefined;
    const action = getDefaultOpenActionFor(previewActionContext);
    return action ? resolveActionLabel(action, previewActionContext) : undefined;
  }, [previewActionContext, getDefaultOpenActionFor]);

  const shelfActionContext = useMemo<FileContextActionContext | undefined>(() => {
    if (shelfItems.length === 0) return undefined;
    return {
      entry: shelfItems[0] ?? null,
      entries: shelfItems,
      targetDir: currentPath,
      notify: state.flashStatus,
      refresh: refreshAll,
    };
  }, [shelfItems, currentPath, state.flashStatus, refreshAll]);

  const shelfEcosystemActions = useMemo(
    () =>
      shelfActionContext
        ? getActionsFor(shelfActionContext).filter(
            (a) => a.group === 'send' && a.extensionId !== 'files'
          )
        : [],
    [shelfActionContext, getActionsFor]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'l') ||
        (e.altKey && e.key.toLowerCase() === 'd')
      ) {
        e.preventDefault();
        setAddressEditing(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSidebarOpen(true);
        window.setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 0);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
        return;
      }

      if (inInput) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        state.selectAllEntries(activeList);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 't') {
        e.preventDefault();
        state.addTab();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'w' && state.tabs.length > 1) {
        e.preventDefault();
        if (activeTab) state.closeTab(activeTab.id);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openCreatePrompt('folder');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === '.') {
        e.preventDefault();
        state.setShowHidden((prev) => !prev);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '[') {
        e.preventDefault();
        clearVirtualViews();
        state.goBack();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ']') {
        e.preventDefault();
        clearVirtualViews();
        state.goForward();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'ArrowUp') {
        e.preventDefault();
        handleGoUp();
        return;
      }

      const sel = effectiveSelectedEntry;
      const batch = selectedEntries.length > 1 ? selectedEntries : sel ? [sel] : [];

      if (e.key === ' ' && sel) {
        e.preventDefault();
        handleQuickLook(sel);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && batch.length > 0) {
        e.preventDefault();
        state.setClipboard({ mode: 'copy', paths: batch.map((b) => b.path) });
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'x' && batch.length > 0) {
        e.preventDefault();
        state.setClipboard({ mode: 'cut', paths: batch.map((b) => b.path) });
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && state.clipboard) {
        e.preventDefault();
        void state.pasteInto(currentPath);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && batch.length > 0) {
        e.preventDefault();
        void state.duplicateEntries(batch);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Backspace' && batch.length > 0) {
        e.preventDefault();
        void state.trashEntries(batch);
        return;
      }
      if (e.key === 'Enter' && sel && !state.renamingPath) {
        e.preventDefault();
        if (selectedEntries.length > 1) {
          setBatchRenameOpen(true);
        } else {
          state.setRenamingPath(sel.path);
        }
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const list = virtualView
          ? virtualView.entries
          : state.entriesByDir[sel ? parentPath(sel.path) ?? currentPath : currentPath] ?? [];
        if (list.length === 0) return;
        e.preventDefault();
        const curIdx = sel
          ? list.findIndex((item) => normalizePath(item.path) === normalizePath(sel.path))
          : -1;
        const nextIdx =
          e.key === 'ArrowDown'
            ? Math.min(list.length - 1, curIdx + 1)
            : Math.max(0, curIdx <= 0 ? 0 : curIdx - 1);
        const nextEntry = list[nextIdx];
        if (nextEntry) {
          if (virtualView) {
            state.selectPathOnly(nextEntry.path);
          } else {
            const listDir = sel ? parentPath(sel.path) ?? currentPath : currentPath;
            state.selectEntry(nextEntry, listDir);
          }
        }
        return;
      }

      if (e.key === 'ArrowRight' && sel?.isDirectory && !virtualView) {
        e.preventDefault();
        const children = state.entriesByDir[normalizePath(sel.path)] ?? [];
        if (children[0]) state.selectEntry(children[0], sel.path);
        return;
      }

      if (e.key === 'ArrowLeft' && sel && !virtualView) {
        e.preventDefault();
        const parentDir = parentPath(sel.path);
        const grandParent = parentDir ? parentPath(parentDir) : null;
        if (parentDir && grandParent) {
          const siblings = state.entriesByDir[grandParent] ?? [];
          const parentEntry = siblings.find(
            (item) => normalizePath(item.path) === normalizePath(parentDir)
          );
          if (parentEntry) state.selectEntry(parentEntry, grandParent);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state,
    activeTab,
    activeList,
    currentPath,
    effectiveSelectedEntry,
    selectedEntries,
    virtualView,
    openCreatePrompt,
    clearVirtualViews,
    handleGoUp,
  ]);

  const quickSearchItems = useMemo<QuickSearchItem[]>(() => {
    const actionItems: QuickSearchItem[] = [
      {
        id: 'files-new-folder',
        label: 'Nouveau dossier…',
        shortcut: '⇧⌘N',
        group: 'Actions Fichiers',
        icon: <FolderPlus size={14} />,
        onSelect: () => openCreatePrompt('folder'),
      },
      {
        id: 'files-new-tab',
        label: 'Nouvel onglet',
        shortcut: '⌘T',
        group: 'Actions Fichiers',
        icon: <Plus size={14} />,
        onSelect: state.addTab,
      },
      {
        id: 'files-toggle-sidebar',
        label: sidebarOpen ? 'Masquer la barre latérale' : 'Afficher la barre latérale',
        shortcut: '⌘B',
        group: 'Actions Fichiers',
        icon: <PanelLeft size={14} />,
        onSelect: () => setSidebarOpen((v) => !v),
      },
      {
        id: 'files-toggle-hidden',
        label: state.showHidden ? 'Masquer les fichiers cachés' : 'Afficher les fichiers cachés',
        shortcut: '⇧⌘.',
        group: 'Actions Fichiers',
        icon: <Eye size={14} />,
        onSelect: () => state.setShowHidden((v) => !v),
      },
    ];

    const locationItems: QuickSearchItem[] = [
      ...state.locations.map((loc) => ({
        id: `files-loc-${loc.id}`,
        label: loc.label,
        subtitle: loc.path,
        group: 'Emplacements & Favoris',
        icon: <Folder size={14} />,
        onSelect: () => handleSelectLocation(loc.path),
      })),
      ...state.sshLocations.map((ssh) => ({
        id: `files-ssh-${ssh.id}`,
        label: `SSH · ${ssh.label}`,
        subtitle: ssh.rootPath,
        group: 'Emplacements & Favoris',
        icon: <Server size={14} />,
        onSelect: () => handleSelectLocation(ssh.rootPath),
      })),
      ...state.favorites.map((fav) => ({
        id: `files-fav-${fav.path}`,
        label: fav.label,
        subtitle: fav.path,
        group: 'Emplacements & Favoris',
        icon: <Folder size={14} />,
        onSelect: () => handleSelectLocation(fav.path),
      })),
    ];

    const smartItems: QuickSearchItem[] = [
      {
        id: 'files-smart-recent',
        label: 'Récents (7 jours)',
        group: 'Vues intelligentes',
        icon: <Clock size={14} />,
        onSelect: () => handleSelectSmartFolder('recent'),
      },
      {
        id: 'files-smart-images',
        label: 'Images',
        group: 'Vues intelligentes',
        icon: <ImageIcon size={14} />,
        onSelect: () => handleSelectSmartFolder('images'),
      },
      {
        id: 'files-smart-large',
        label: 'Gros fichiers (> 50 Mo)',
        group: 'Vues intelligentes',
        icon: <HardDrive size={14} />,
        onSelect: () => handleSelectSmartFolder('large'),
      },
    ];

    const tagItems: QuickSearchItem[] = tagsState.sidebarTags.map((tag) => ({
      id: `files-tag-${tag.name}`,
      label: tag.name,
      group: 'Tags',
      icon: <Tag size={14} />,
      onSelect: () => handleSelectTag(tag),
    }));

    const tabItems: QuickSearchItem[] =
      state.tabs.length > 1
        ? state.tabs.map((tab) => ({
            id: `files-tab-${tab.id}`,
            label: baseName(tab.currentPath),
            subtitle: tab.currentPath,
            badge: tab.id === activeTab?.id ? 'Actif' : undefined,
            group: 'Onglets ouverts',
            icon: <Folder size={14} />,
            onSelect: () => {
              clearVirtualViews();
              state.setActiveTabId(tab.id);
            },
          }))
        : [];

    const entryItems: QuickSearchItem[] = activeList.slice(0, 80).map((entry) => ({
      id: `files-entry-${entry.path}`,
      label: entry.name,
      subtitle: entry.isDirectory ? 'Dossier' : formatBytes(entry.size),
      group: `Dossier courant (${baseName(currentPath)})`,
      icon: entry.isDirectory ? <Folder size={14} /> : <FileIcon size={14} />,
      onSelect: () => handleOpenEntry(entry),
    }));

    return [
      ...actionItems,
      ...locationItems,
      ...smartItems,
      ...tagItems,
      ...tabItems,
      ...entryItems,
    ];
  }, [
    activeList,
    activeTab?.id,
    clearVirtualViews,
    currentPath,
    handleOpenEntry,
    handleSelectLocation,
    handleSelectSmartFolder,
    handleSelectTag,
    openCreatePrompt,
    sidebarOpen,
    state,
    tagsState.sidebarTags,
  ]);

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden text-foreground ${
        standalone ? 'bg-transparent' : 'bg-background'
      }`}
    >
      <FilesToolbar
        standalone={standalone}
        sidebarOpen={sidebarOpen}
        homePath={state.homePath}
        currentPath={currentPath}
        canGoBack={Boolean(activeTab && activeTab.historyIndex > 0)}
        canGoForward={Boolean(activeTab && activeTab.historyIndex < activeTab.history.length - 1)}
        viewMode={state.viewMode}
        sortKey={state.sortKey}
        sortDir={state.sortDir}
        showPreview={state.showPreview}
        dualPane={dualPane}
        shelfOpen={shelfOpen}
        shelfCount={shelfItems.length}
        loading={isAnyLoading}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onAddTab={state.addTab}
        onBack={() => {
          clearVirtualViews();
          state.goBack();
        }}
        onForward={() => {
          clearVirtualViews();
          state.goForward();
        }}
        onChangeViewMode={state.setViewMode}
        onChangeSortKey={handleChangeSort}
        onToggleSortDir={() => state.setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
        onTogglePreview={() => state.setShowPreview((v) => !v)}
        onToggleDualPane={() => setDualPane((v) => !v)}
        onToggleShelf={() => setShelfOpen((v) => !v)}
        onRefresh={() => void refreshAll()}
        onCreateFolder={() => openCreatePrompt('folder')}
        onCreateFile={() => openCreatePrompt('file')}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {sidebarOpen && (
          <FilesSidebar
            locations={state.locations}
            diskInfo={state.diskInfo}
            sshLocations={state.sshLocations}
            sshLoading={state.sshLoading}
            favorites={state.favorites}
            tags={tagsState.sidebarTags}
            activeTag={tagsState.activeTag}
            activeSmartFolder={smartState.activeSmartFolder}
            activeRootPath={activeTab?.rootPath ?? ''}
            currentPath={currentPath}
            showHidden={state.showHidden}
            searchQuery={state.searchQuery}
            searchInputRef={searchInputRef}
            onSearchChange={state.setSearchQuery}
            onOpenQuickSearch={() => setQuickSearchOpen(true)}
            onSelectLocation={handleSelectLocation}
            onRefreshSshLocations={() => void state.refreshSshLocations({ notifyIfEmpty: true })}
            onSelectSmartFolder={handleSelectSmartFolder}
            onSelectTag={handleSelectTag}
            onCreateTag={() => setTagDialogState({ open: true, entryPath: null })}
            onDeleteCustomTag={tagsState.deleteCustomTag}
            onRemoveFavorite={state.removeFavorite}
            onToggleHidden={() => state.setShowHidden((v) => !v)}
            onOpenTrash={handleOpenTrash}
            onDropOnDir={(sources, dest) => void state.moveEntries(sources, dest)}
          />
        )}

        <div
          className={`flex-1 min-w-0 h-full flex flex-col transition-[padding] duration-200 ease-out ${
            standalone
              ? `pr-2 pb-2 ${sidebarOpen ? '' : 'pl-2'}`
              : `pr-3 pb-1.5 ${sidebarOpen ? '' : 'pl-3'}`
          }`}
        >
          {state.tabs.length > 1 && (
            <div className="shrink-0 flex items-center gap-1 pb-2 overflow-x-auto select-none">
              {state.tabs.map((tab) => {
                const isActive = tab.id === activeTab?.id;
                return (
                  <div
                    key={tab.id}
                    onClick={() => {
                      clearVirtualViews();
                      state.setActiveTabId(tab.id);
                    }}
                    className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs cursor-pointer max-w-[180px] transition-colors ${
                      isActive
                        ? 'bg-card text-foreground font-medium'
                        : 'text-muted-foreground hover:text-foreground hover:bg-card/50'
                    }`}
                    title={tab.currentPath}
                  >
                    <span className="truncate">{baseName(tab.currentPath)}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        state.closeTab(tab.id);
                      }}
                      className="opacity-60 group-hover:opacity-100 hover:bg-muted rounded p-0.5"
                      title="Fermer l’onglet (⌘W)"
                    >
                      <X size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <FilesAddressBar
            currentPath={currentPath}
            homePath={state.homePath}
            locations={state.locations}
            favorites={state.favorites}
            entriesByDir={state.entriesByDir}
            activeTag={
              tagsState.activeTag ??
              (virtualView && virtualView.kind !== 'tag'
                ? { name: virtualView.label, color: 1 }
                : null)
            }
            tagResultCount={virtualView ? virtualView.entries.length : undefined}
            canGoUp={Boolean(parentPath(currentPath)) || Boolean(virtualView)}
            inputRef={addressInputRef}
            editing={addressEditing}
            onSetEditing={setAddressEditing}
            onGoUp={handleGoUp}
            onNavigateBreadcrumb={handleNavigateBreadcrumb}
            onSubmitPath={handleSubmitAddressPath}
            onCopyPath={(p) => void state.copyPathToClipboard(p)}
            onClearTag={clearVirtualViews}
            onListSubdirs={state.listSubdirs}
          />

          {createPrompt && (
            <div className="shrink-0 mb-2 px-3 py-2 rounded-xl bg-card border border-border/60 flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">
                {createPrompt.kind === 'folder' ? 'Nouveau dossier :' : 'Nouveau fichier :'}
              </span>
              <input
                autoFocus
                value={createPrompt.value}
                onChange={(e) => setCreatePrompt({ ...createPrompt, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitCreatePrompt();
                  else if (e.key === 'Escape') setCreatePrompt(null);
                }}
                className="flex-1 max-w-xs px-2 py-1 rounded-md bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <button
                type="button"
                onClick={() => void submitCreatePrompt()}
                className="px-2.5 py-1 rounded-md bg-primary text-primary-foreground font-medium"
              >
                Créer
              </button>
              <button
                type="button"
                onClick={() => setCreatePrompt(null)}
                className="px-2 py-1 rounded-md text-muted-foreground hover:text-foreground"
              >
                Annuler
              </button>
            </div>
          )}

          {/* Main viewport + optional Dual-Pane + optional Preview Pane */}
          <div
            className={
              standalone
                ? 'grove-window-sheet flex min-h-0 flex-1 overflow-hidden rounded-[12px] bg-background'
                : 'flex min-h-0 flex-1 overflow-hidden rounded-xl border border-border/40 bg-card/60'
            }
          >
            {virtualView ? (
              state.viewMode === 'grid' ? (
                <FilesGridView
                  dirPath={currentPath}
                  entries={virtualView.entries}
                  loading={virtualView.loading}
                  selectedPath={activeTab?.selectedPath ?? null}
                  selectedPaths={selectedPathSet}
                  renamingPath={state.renamingPath}
                  cutPaths={cutPaths}
                  onSelectEntry={(entry, e) =>
                    state.selectEntry(entry, parentPath(entry.path) ?? currentPath, {
                      metaKey: Boolean(e?.metaKey || e?.ctrlKey),
                      shiftKey: Boolean(e?.shiftKey),
                      list: virtualView.entries,
                    })
                  }
                  onOpenEntry={handleOpenEntry}
                  onContextMenu={(e, entry) =>
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      entry,
                      targetDir: entry ? parentPath(entry.path) ?? currentPath : currentPath,
                    })
                  }
                  onCommitRename={(path, next) => void state.commitRename(path, next)}
                  onCancelRename={() => state.setRenamingPath(null)}
                  onDropOnDir={(sources, dest) => void state.moveEntries(sources, dest)}
                />
              ) : (
                <FilesListView
                  dirPath={currentPath}
                  entries={virtualView.entries}
                  loading={virtualView.loading}
                  selectedPath={activeTab?.selectedPath ?? null}
                  selectedPaths={selectedPathSet}
                  renamingPath={state.renamingPath}
                  cutPaths={cutPaths}
                  sortKey={state.sortKey}
                  sortDir={state.sortDir}
                  showParentPath
                  emptyLabel={`Aucun résultat pour « ${virtualView.label} »`}
                  onChangeSort={handleChangeSort}
                  onSelectEntry={(entry, e) =>
                    state.selectEntry(entry, parentPath(entry.path) ?? currentPath, {
                      metaKey: Boolean(e?.metaKey || e?.ctrlKey),
                      shiftKey: Boolean(e?.shiftKey),
                      list: virtualView.entries,
                    })
                  }
                  onOpenEntry={handleOpenEntry}
                  onContextMenu={(e, entry) =>
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      entry,
                      targetDir: entry ? parentPath(entry.path) ?? currentPath : currentPath,
                    })
                  }
                  onCommitRename={(path, next) => void state.commitRename(path, next)}
                  onCancelRename={() => state.setRenamingPath(null)}
                  onDropOnDir={(sources, dest) => void state.moveEntries(sources, dest)}
                />
              )
            ) : (
              <>
                {state.viewMode === 'columns' && (
                  <MillerColumnsView
                    columnPaths={state.columnPaths}
                    entriesByDir={state.entriesByDir}
                    loadingDirs={state.loadingDirs}
                    selectedPath={activeTab?.selectedPath ?? null}
                    selectedPaths={selectedPathSet}
                    renamingPath={state.renamingPath}
                    cutPaths={cutPaths}
                    onSelectEntry={(entry, colDir, e) =>
                      state.selectEntry(entry, colDir, {
                        metaKey: Boolean(e?.metaKey || e?.ctrlKey),
                        shiftKey: Boolean(e?.shiftKey),
                        list: state.entriesByDir[colDir] ?? [],
                      })
                    }
                    onOpenEntry={handleOpenEntry}
                    onContextMenu={(e, entry, dirPath) =>
                      setContextMenu({ x: e.clientX, y: e.clientY, entry, targetDir: dirPath })
                    }
                    onCommitRename={(path, next) => void state.commitRename(path, next)}
                    onCancelRename={() => state.setRenamingPath(null)}
                    onDropOnDir={(sources, dest) => void state.moveEntries(sources, dest)}
                  />
                )}

                {state.viewMode === 'list' && (
                  <FilesListView
                    dirPath={currentPath}
                    entries={currentEntries}
                    loading={Boolean(state.loadingDirs[currentPath])}
                    selectedPath={activeTab?.selectedPath ?? null}
                    selectedPaths={selectedPathSet}
                    renamingPath={state.renamingPath}
                    cutPaths={cutPaths}
                    sortKey={state.sortKey}
                    sortDir={state.sortDir}
                    onChangeSort={handleChangeSort}
                    onSelectEntry={(entry, e) =>
                      state.selectEntry(entry, currentPath, {
                        metaKey: Boolean(e?.metaKey || e?.ctrlKey),
                        shiftKey: Boolean(e?.shiftKey),
                        list: currentEntries,
                      })
                    }
                    onOpenEntry={handleOpenEntry}
                    onContextMenu={(e, entry, dirPath) =>
                      setContextMenu({ x: e.clientX, y: e.clientY, entry, targetDir: dirPath })
                    }
                    onCommitRename={(path, next) => void state.commitRename(path, next)}
                    onCancelRename={() => state.setRenamingPath(null)}
                    onDropOnDir={(sources, dest) => void state.moveEntries(sources, dest)}
                  />
                )}

                {state.viewMode === 'grid' && (
                  <FilesGridView
                    dirPath={currentPath}
                    entries={currentEntries}
                    loading={Boolean(state.loadingDirs[currentPath])}
                    selectedPath={activeTab?.selectedPath ?? null}
                    selectedPaths={selectedPathSet}
                    renamingPath={state.renamingPath}
                    cutPaths={cutPaths}
                    onSelectEntry={(entry, e) =>
                      state.selectEntry(entry, currentPath, {
                        metaKey: Boolean(e?.metaKey || e?.ctrlKey),
                        shiftKey: Boolean(e?.shiftKey),
                        list: currentEntries,
                      })
                    }
                    onOpenEntry={handleOpenEntry}
                    onContextMenu={(e, entry, dirPath) =>
                      setContextMenu({ x: e.clientX, y: e.clientY, entry, targetDir: dirPath })
                    }
                    onCommitRename={(path, next) => void state.commitRename(path, next)}
                    onCancelRename={() => state.setRenamingPath(null)}
                    onDropOnDir={(sources, dest) => void state.moveEntries(sources, dest)}
                  />
                )}
              </>
            )}

            {dualPane && (
              <FilesSecondaryPane
                initialPath={currentPath || state.homePath}
                homePath={state.homePath}
                showHidden={state.showHidden}
                onClose={() => setDualPane(false)}
                onDropEntries={(sources, dest) => state.moveEntries(sources, dest)}
                onOpenExternalFile={handleOpenEntry}
              />
            )}

            {state.showPreview && (
              <FilesPreviewPane
                entry={effectiveSelectedEntry}
                preview={state.preview}
                loading={state.previewLoading}
                extensionActions={previewExtensionActions}
                actionContext={previewActionContext}
                defaultOpenLabel={previewDefaultOpenLabel}
                onToggleTag={(entry, tag) => void handleToggleTagForSelection(entry, tag)}
                onManageTags={(entry) =>
                  setTagDialogState({ open: true, entryPath: entry.path })
                }
                onOpen={handleOpenEntry}
                onQuickLook={handleQuickLook}
                onDownload={
                  effectiveSelectedEntry && isSshPath(effectiveSelectedEntry.path)
                    ? (entry) => void state.downloadSshEntries([entry])
                    : undefined
                }
                onOpenInTerminal={(entry) => handleOpenInTerminal(entry)}
                onShowInFinder={(entry) => handleShowInFinder(entry.path)}
                onCopyPath={(p) => void state.copyPathToClipboard(p)}
              />
            )}
          </div>

          {/* Yoink-style Drop Shelf */}
          {shelfOpen && (
            <FilesShelfBar
              items={shelfItems}
              currentDirName={baseName(currentPath)}
              ecosystemActions={shelfEcosystemActions}
              actionContext={shelfActionContext}
              onAddPaths={addPathsToShelf}
              onRemovePath={(p) =>
                setShelfItems((prev) =>
                  prev.filter((i) => normalizePath(i.path) !== normalizePath(p))
                )
              }
              onClear={() => setShelfItems([])}
              onMoveHere={() => {
                const paths = shelfItems.map((i) => i.path);
                void state.moveEntries(paths, currentPath).then(() => setShelfItems([]));
              }}
              onCopyHere={() => {
                const paths = shelfItems.map((i) => i.path);
                void state.copyEntriesTo(paths, currentPath);
              }}
              onZipHere={() => {
                const paths = shelfItems.map((i) => i.path);
                void state.compressEntries(paths, currentPath);
              }}
            />
          )}

          {/* Bottom status bar */}
          <footer className="shrink-0 h-7 px-1.5 flex items-center justify-between gap-4 text-[11px] text-muted-foreground/75 select-none">
            <div className="min-w-0 truncate">
              {selectedEntries.length > 1 ? (
                <span className="text-foreground/90 font-medium">
                  {selectedEntries.length} éléments sélectionnés
                </span>
              ) : effectiveSelectedEntry ? (
                <span>
                  {effectiveSelectedEntry.name}
                  {!effectiveSelectedEntry.isDirectory &&
                    ` · ${formatBytes(effectiveSelectedEntry.size)}`}
                </span>
              ) : (
                <span className="text-muted-foreground/60">
                  ⌘L barre d’adresse · ⌘+Clic multi-sélection · Espace aperçu rapide
                </span>
              )}
            </div>

            <div className="shrink-0 flex items-center gap-2 tabular-nums">
              {state.statusMessage ? (
                <span className="text-foreground/90">{state.statusMessage}</span>
              ) : (
                <>
                  {state.clipboard && (
                    <span className="text-foreground/85">
                      {state.clipboard.paths.length}{' '}
                      {state.clipboard.mode === 'cut' ? 'coupé(s)' : 'copié(s)'} ·
                    </span>
                  )}
                  <span>
                    {visibleCount} élément{visibleCount > 1 ? 's' : ''}
                    {state.diskInfo ? ` · ${formatBytes(state.diskInfo.availableBytes)} libres` : ''}
                  </span>
                </>
              )}
            </div>
          </footer>
        </div>
      </div>

      <FilesContextMenu
        menu={contextMenu}
        hasClipboard={Boolean(state.clipboard && state.clipboard.paths.length > 0)}
        isFavorite={state.isFavorite}
        selectedCount={menuTargetEntries.length}
        extensionActions={menuExtensionActions}
        actionContext={menuActionContext}
        defaultOpenLabel={menuDefaultOpenLabel}
        onToggleTag={(entry, tag) => void handleToggleTagForSelection(entry, tag)}
        onManageTags={(entry) => setTagDialogState({ open: true, entryPath: entry.path })}
        onCompressZip={(destDir) =>
          void state.compressEntries(
            menuTargetEntries.map((e) => e.path),
            destDir
          )
        }
        onExtractArchive={(entry) => void state.extractArchiveEntry(entry)}
        onBatchRename={() => setBatchRenameOpen(true)}
        onAddToShelf={() => addEntriesToShelf(menuTargetEntries)}
        onClose={() => setContextMenu(null)}
        onOpen={handleOpenEntry}
        onOpenWith={handleOpenWith}
        onQuickLook={handleQuickLook}
        onDownload={
          isSshMenuSelection ? () => void state.downloadSshEntries(menuTargetEntries) : undefined
        }
        onDownloadTo={
          isSshMenuSelection
            ? () => void state.downloadSshEntries(menuTargetEntries, { chooseFolder: true })
            : undefined
        }
        onOpenInTerminal={(dir) => handleOpenInTerminal(dir)}
        onShowInFinder={handleShowInFinder}
        onRename={(entry) => state.setRenamingPath(entry.path)}
        onDuplicate={() => void state.duplicateEntries(menuTargetEntries)}
        onCopy={() =>
          state.setClipboard({ mode: 'copy', paths: menuTargetEntries.map((e) => e.path) })
        }
        onCut={() =>
          state.setClipboard({ mode: 'cut', paths: menuTargetEntries.map((e) => e.path) })
        }
        onPaste={(destDir) => void state.pasteInto(destDir)}
        onCopyPath={(p) => void state.copyPathToClipboard(p)}
        onToggleFavorite={state.toggleFavorite}
        onTrash={() => void state.trashEntries(menuTargetEntries)}
        onCreateFolder={(dir) => openCreatePrompt('folder', dir)}
        onCreateFile={(dir) => openCreatePrompt('file', dir)}
      />

      <TagManagerDialog
        open={tagDialogState.open}
        entry={tagDialogEntry}
        availableTags={tagsState.sidebarTags}
        onClose={() => setTagDialogState({ open: false, entryPath: null })}
        onToggleEntryTag={(entry, tag) => void handleToggleTagForSelection(entry, tag)}
        onCreateCustomTag={tagsState.createCustomTag}
      />

      <BatchRenameDialog
        open={batchRenameOpen}
        entries={selectedEntries}
        onClose={() => setBatchRenameOpen(false)}
        onApply={state.batchRenameEntries}
      />

      <WindowQuickSearch
        items={quickSearchItems}
        open={quickSearchOpen}
        onOpenChange={setQuickSearchOpen}
        placeholder="Rechercher un dossier, fichier, favori ou chemin (/ ou ~)…"
        footerLabel="Fichiers · ⌘K"
        onSubmitRawQuery={(raw) => {
          if (raw.startsWith('/') || raw.startsWith('~')) {
            void handleSubmitAddressPath(raw);
          } else {
            state.setSearchQuery(raw);
          }
        }}
        submitRawQueryLabel={(raw) =>
          raw.startsWith('/') || raw.startsWith('~')
            ? `Aller au chemin « ${raw} »`
            : `Filtrer le dossier par « ${raw} »`
        }
      />
    </div>
  );
}
