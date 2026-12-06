import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Columns3,
  FilePlus,
  FolderPlus,
  Layers,
  LayoutGrid,
  List,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { FilesSortDir, FilesSortKey, FilesViewMode } from '../model/types';
import { baseName, normalizePath } from '../model/fileUtils';

interface FilesToolbarProps {
  standalone?: boolean;
  sidebarOpen: boolean;
  homePath: string;
  rootLabel?: string;
  currentPath: string;
  canGoBack: boolean;
  canGoForward: boolean;
  viewMode: FilesViewMode;
  sortKey: FilesSortKey;
  sortDir: FilesSortDir;
  showPreview: boolean;
  dualPane?: boolean;
  shelfOpen?: boolean;
  shelfCount?: number;
  loading: boolean;
  extraActions?: React.ReactNode;
  onToggleSidebar: () => void;
  onAddTab: () => void;
  onBack: () => void;
  onForward: () => void;
  onChangeViewMode: (mode: FilesViewMode) => void;
  onChangeSortKey: (key: FilesSortKey) => void;
  onToggleSortDir: () => void;
  onTogglePreview: () => void;
  onToggleDualPane?: () => void;
  onToggleShelf?: () => void;
  onRefresh: () => void;
  onCreateFolder: () => void;
  onCreateFile?: () => void;
}

export function FilesToolbar({
  standalone = false,
  sidebarOpen,
  homePath,
  rootLabel = 'Accueil',
  currentPath,
  canGoBack,
  canGoForward,
  viewMode,
  sortKey,
  sortDir,
  showPreview,
  dualPane = false,
  shelfOpen = false,
  shelfCount = 0,
  loading,
  extraActions,
  onToggleSidebar,
  onAddTab,
  onBack,
  onForward,
  onChangeViewMode,
  onChangeSortKey,
  onToggleSortDir,
  onTogglePreview,
  onToggleDualPane,
  onToggleShelf,
  onRefresh,
  onCreateFolder,
  onCreateFile,
}: FilesToolbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [menuOpen]);

  const title =
    homePath && normalizePath(currentPath) === normalizePath(homePath)
      ? rootLabel
      : baseName(currentPath);

  return (
    <header
      data-tauri-drag-region={standalone ? true : undefined}
      className={`z-30 flex h-11 shrink-0 items-center select-none ${
        standalone ? 'bg-transparent' : 'bg-background'
      }`}
    >
      {/* Left zone: traffic lights (standalone) + sidebar toggle — aligned with sidebar width */}
      <div
        data-tauri-drag-region={standalone ? true : undefined}
        className={`flex shrink-0 items-center gap-2 px-3.5 transition-all ${
          sidebarOpen ? 'w-56' : 'w-auto'
        }`}
      >
        {standalone && (
          <>
            <div className="flex shrink-0 items-center gap-2 py-1 pr-1" data-no-drag>
              <button
                type="button"
                onClick={() => window.grove?.window?.close?.() ?? window.close()}
                className="size-3 cursor-pointer rounded-full border border-[#e0443e] bg-[#ff5f56] opacity-85 transition-opacity hover:opacity-100"
                title="Fermer"
              />
              <button
                type="button"
                onClick={() => window.grove?.window?.minimize?.()}
                className="size-3 cursor-pointer rounded-full border border-[#dea123] bg-[#ffbd2e] opacity-85 transition-opacity hover:opacity-100"
                title="Réduire"
              />
              <button
                type="button"
                onClick={() =>
                  (window.grove as unknown as { window?: { toggleMaximize?: () => void } })?.window?.toggleMaximize?.()
                }
                className="size-3 cursor-pointer rounded-full border border-[#1aab29] bg-[#27c93f] opacity-85 transition-opacity hover:opacity-100"
                title="Agrandir"
              />
            </div>
            <div className="mx-0.5 h-3.5 w-px bg-border/60" />
          </>
        )}

        <button
          type="button"
          onClick={onToggleSidebar}
          data-no-drag
          className={`p-1.5 rounded-md transition-colors ${
            sidebarOpen
              ? 'text-foreground/80 hover:text-foreground hover:bg-card/60'
              : 'text-muted-foreground hover:text-foreground hover:bg-card/60'
          }`}
          title={sidebarOpen ? 'Masquer la barre latérale (⌘B)' : 'Afficher la barre latérale (⌘B)'}
        >
          <PanelLeft size={15} />
        </button>
      </div>

      {/* Right zone: Back/Forward + Folder Title + Discrete Controls */}
      <div
        data-tauri-drag-region={standalone ? true : undefined}
        className="flex-1 min-w-0 flex items-center justify-between gap-3 pr-3"
      >
        <div
          data-tauri-drag-region={standalone ? true : undefined}
          className="flex items-center gap-2 min-w-0"
        >
          <div className="flex items-center gap-0.5" data-no-drag>
            <button
              type="button"
              onClick={onBack}
              disabled={!canGoBack}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-card/60 disabled:opacity-25 transition-colors"
              title="Précédent (⌘[)"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={onForward}
              disabled={!canGoForward}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-card/60 disabled:opacity-25 transition-colors"
              title="Suivant (⌘])"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <h1
            data-tauri-drag-region={standalone ? true : undefined}
            className="text-[13.5px] font-semibold tracking-tight text-foreground truncate"
          >
            {title}
          </h1>
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-1" data-no-drag>
          {extraActions}

          {/* View mode switch */}
          <div className="flex items-center rounded-lg bg-card/60 p-0.5">
            {(
              [
                { id: 'columns', icon: Columns3, label: 'Colonnes Miller' },
                { id: 'list', icon: List, label: 'Liste' },
                { id: 'grid', icon: LayoutGrid, label: 'Grille' },
              ] as const
            ).map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeViewMode(id)}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === id
                    ? 'bg-background/90 text-foreground shadow-xs'
                    : 'text-muted-foreground/70 hover:text-foreground'
                }`}
                title={label}
              >
                <Icon size={13} />
              </button>
            ))}
          </div>

          {/* New tab */}
          <button
            type="button"
            onClick={onAddTab}
            className="p-1.5 rounded-md text-muted-foreground/70 hover:text-foreground hover:bg-card/60 transition-colors"
            title="Nouvel onglet (⌘T)"
          >
            <Plus size={14} />
          </button>

          {/* Options popover */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={`p-1.5 rounded-md transition-colors ${
                menuOpen
                  ? 'bg-card text-foreground'
                  : 'text-muted-foreground/70 hover:text-foreground hover:bg-card/60'
              }`}
              title="Options et tri"
            >
              <SlidersHorizontal size={13} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-card border border-border/80 shadow-xl p-1.5 z-50 text-xs">
                <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground">
                  Créer
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onCreateFolder();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted text-foreground"
                >
                  <FolderPlus size={13} className="text-muted-foreground" />
                  <span>Nouveau dossier</span>
                </button>
                {onCreateFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onCreateFile();
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted text-foreground"
                  >
                    <FilePlus size={13} className="text-muted-foreground" />
                    <span>Nouveau fichier</span>
                  </button>
                )}

                <div className="my-1 border-t border-border/50" />

                <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground flex items-center justify-between">
                  <span>Trier par</span>
                  <button
                    type="button"
                    onClick={onToggleSortDir}
                    className="flex items-center gap-1 text-foreground/80 hover:text-foreground"
                    title="Inverser l’ordre"
                  >
                    {sortDir === 'asc' ? <ArrowDownAZ size={12} /> : <ArrowUpAZ size={12} />}
                  </button>
                </div>
                {(
                  [
                    { id: 'name', label: 'Nom' },
                    { id: 'modified', label: 'Date de modification' },
                    { id: 'size', label: 'Taille' },
                    { id: 'kind', label: 'Type' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeSortKey(opt.id)}
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md transition-colors ${
                      sortKey === opt.id
                        ? 'bg-muted text-foreground font-medium'
                        : 'text-foreground/80 hover:bg-muted/60'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {sortKey === opt.id && <span className="text-[10px]">✓</span>}
                  </button>
                ))}

                <div className="my-1 border-t border-border/50" />

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onRefresh();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted text-foreground"
                >
                  <RefreshCw
                    size={12}
                    className={`text-muted-foreground ${loading ? 'animate-spin' : ''}`}
                  />
                  <span>Actualiser</span>
                </button>
              </div>
            )}
          </div>

          {/* Dual-pane split toggle */}
          {onToggleDualPane && (
            <button
              type="button"
              onClick={onToggleDualPane}
              className={`p-1.5 rounded-md transition-colors ${
                dualPane
                  ? 'bg-card text-foreground'
                  : 'text-muted-foreground/70 hover:text-foreground hover:bg-card/60'
              }`}
              title="Double panneau (glisser-déposer côte à côte)"
            >
              <Columns2 size={14} />
            </button>
          )}

          {/* Drop shelf toggle */}
          {onToggleShelf && (
            <button
              type="button"
              onClick={onToggleShelf}
              className={`relative p-1.5 rounded-md transition-colors ${
                shelfOpen || shelfCount > 0
                  ? 'bg-card text-foreground'
                  : 'text-muted-foreground/70 hover:text-foreground hover:bg-card/60'
              }`}
              title="Étagère de dépôt temporaire"
            >
              <Layers size={14} />
              {shelfCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-semibold text-primary-foreground">
                  {shelfCount}
                </span>
              )}
            </button>
          )}

          {/* Preview pane toggle */}
          <button
            type="button"
            onClick={onTogglePreview}
            className={`p-1.5 rounded-md transition-colors ${
              showPreview
                ? 'bg-card text-foreground'
                : 'text-muted-foreground/70 hover:text-foreground hover:bg-card/60'
            }`}
            title="Afficher/masquer l’aperçu"
          >
            <PanelRight size={14} />
          </button>
        </div>
      </div>
    </header>
  );
}
