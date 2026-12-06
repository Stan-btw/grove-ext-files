import React, { useEffect, useState } from 'react';
import {
  AppWindow,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  Folder,
  HardDrive,
  Home,
  Image as ImageIcon,
  Monitor,
  PinOff,
  Plus,
  Search,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../ui/collapsible';
import { SidebarSearchInput } from '../../ui/SidebarSearchInput';
import type {
  FilesDiskInfo,
  FilesFavorite,
  FilesLocation,
  FilesSmartFolderKind,
  FilesSshLocation,
  FileTag,
} from '../model/types';
import { formatBytes, isPathInside, normalizePath, parseSshPath } from '../model/fileUtils';
import { getTagColorHex, isPresetTag } from '../model/tags';

interface FilesSidebarProps {
  locations: FilesLocation[];
  diskInfo: FilesDiskInfo | null;
  sshLocations?: FilesSshLocation[];
  sshLoading?: boolean;
  favorites: FilesFavorite[];
  tags?: FileTag[];
  activeTag?: FileTag | null;
  activeSmartFolder?: FilesSmartFolderKind | null;
  activeRootPath: string;
  currentPath: string;
  showHidden: boolean;
  searchQuery: string;
  searchInputRef: React.RefObject<HTMLInputElement>;
  onSearchChange: (q: string) => void;
  onOpenQuickSearch?: () => void;
  onSelectLocation: (path: string) => void;
  onRefreshSshLocations?: () => void;
  onSelectSmartFolder?: (kind: FilesSmartFolderKind) => void;
  onSelectTag?: (tag: FileTag) => void;
  onCreateTag?: () => void;
  onDeleteCustomTag?: (tagName: string) => void;
  onRemoveFavorite: (path: string) => void;
  onToggleHidden: () => void;
  onOpenTrash?: () => void;
  onDropOnDir: (sourcePaths: string[], destDir: string) => void;
}

type SidebarSectionId = 'favorites' | 'smart' | 'locations' | 'tags';

const SECTIONS_STORAGE_KEY = 'grove.files.sidebarSections.v1';

const DEFAULT_OPEN_SECTIONS: Record<SidebarSectionId, boolean> = {
  favorites: true,
  smart: true,
  locations: true,
  tags: true,
};

function loadOpenSections(): Record<SidebarSectionId, boolean> {
  try {
    const raw = localStorage.getItem(SECTIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_OPEN_SECTIONS;
    const parsed = JSON.parse(raw) as Partial<Record<SidebarSectionId, boolean>>;
    return {
      favorites: parsed.favorites ?? true,
      smart: parsed.smart ?? true,
      locations: parsed.locations ?? true,
      tags: parsed.tags ?? true,
    };
  } catch {
    return DEFAULT_OPEN_SECTIONS;
  }
}

function SidebarSection({
  title,
  open,
  onOpenChange,
  action,
  children,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <div className="px-2 pb-1.5 flex items-center justify-between text-[11px] font-medium text-muted-foreground/75">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="group flex items-center gap-1 text-left hover:text-foreground transition-colors"
          >
            <ChevronRight
              size={11}
              className={`shrink-0 opacity-60 group-hover:opacity-100 transition-transform duration-150 ${
                open ? 'rotate-90' : ''
              }`}
            />
            <span>{title}</span>
          </button>
        </CollapsibleTrigger>
        {action}
      </div>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  );
}

function LocationIcon({ kind }: { kind: string }) {
  switch (kind) {
    case 'home':
      return <Home size={15} className="shrink-0 opacity-75" />;
    case 'desktop':
      return <Monitor size={15} className="shrink-0 opacity-75" />;
    case 'documents':
      return <FileText size={15} className="shrink-0 opacity-75" />;
    case 'downloads':
      return <Download size={15} className="shrink-0 opacity-75" />;
    case 'applications':
      return <AppWindow size={15} className="shrink-0 opacity-75" />;
    default:
      return <HardDrive size={15} className="shrink-0 opacity-75" />;
  }
}

export function FilesSidebar({
  locations,
  diskInfo,
  sshLocations = [],
  sshLoading = false,
  favorites,
  tags,
  activeTag,
  activeSmartFolder,
  activeRootPath,
  currentPath,
  showHidden,
  searchQuery,
  searchInputRef,
  onSearchChange,
  onOpenQuickSearch,
  onSelectLocation,
  onRefreshSshLocations,
  onSelectSmartFolder,
  onSelectTag,
  onCreateTag,
  onDeleteCustomTag,
  onRemoveFavorite,
  onToggleHidden,
  onOpenTrash,
  onDropOnDir,
}: FilesSidebarProps) {
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [editingFavs, setEditingFavs] = useState(false);
  const [openSections, setOpenSections] = useState<Record<SidebarSectionId, boolean>>(() =>
    loadOpenSections()
  );

  useEffect(() => {
    try {
      localStorage.setItem(SECTIONS_STORAGE_KEY, JSON.stringify(openSections));
    } catch {
      // ignore storage errors
    }
  }, [openSections]);

  const setSectionOpen = (id: SidebarSectionId, next: boolean) => {
    setOpenSections((prev) => ({ ...prev, [id]: next }));
  };

  const handleDragOver = (e: React.DragEvent, targetPath: string) => {
    if (e.dataTransfer.types.includes('application/x-grove-files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDropTarget(targetPath);
    }
  };

  const handleDrop = (e: React.DragEvent, targetPath: string) => {
    e.preventDefault();
    setDropTarget(null);
    const raw = e.dataTransfer.getData('application/x-grove-files');
    if (!raw) return;
    try {
      const paths = JSON.parse(raw) as string[];
      if (Array.isArray(paths) && paths.length > 0) {
        onDropOnDir(paths, targetPath);
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  const usedPercent =
    diskInfo && diskInfo.totalBytes > 0
      ? Math.min(100, Math.round(((diskInfo.totalBytes - diskInfo.availableBytes) / diskInfo.totalBytes) * 100))
      : 0;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const activeSshAuthority = parseSshPath(currentPath)?.authority ?? null;
  const quickSidebarMatches = normalizedQuery
    ? [
        ...locations
          .filter((loc) => loc.label.toLowerCase().includes(normalizedQuery))
          .map((loc) => ({ key: `loc:${loc.id}`, label: loc.label, onClick: () => onSelectLocation(loc.path) })),
        ...sshLocations
          .filter(
            (ssh) =>
              'ssh'.includes(normalizedQuery) || ssh.label.toLowerCase().includes(normalizedQuery)
          )
          .map((ssh) => ({
            key: `ssh:${ssh.id}`,
            label: `SSH · ${ssh.label}`,
            onClick: () => onSelectLocation(ssh.rootPath),
          })),
        ...favorites
          .filter((fav) => fav.label.toLowerCase().includes(normalizedQuery))
          .map((fav) => ({ key: `fav:${fav.path}`, label: fav.label, onClick: () => onSelectLocation(fav.path) })),
        ...(tags ?? [])
          .filter((tag) => Boolean(onSelectTag) && tag.name.toLowerCase().includes(normalizedQuery))
          .map((tag) => ({ key: `tag:${tag.name}`, label: `#${tag.name}`, onClick: () => onSelectTag?.(tag) })),
      ]
    : [];

  return (
    <aside className="w-56 shrink-0 h-full flex flex-col select-none px-3 pt-2.5 pb-2.5">
      {/* Search pill */}
      <div className="mb-4">
        <SidebarSearchInput
          inputRef={searchInputRef}
          value={searchQuery}
          onChange={onSearchChange}
          placeholder="Rechercher…"
          ariaLabel="Rechercher dans Fichiers"
          onOpenQuickSearch={onOpenQuickSearch}
          shortcutHint={onOpenQuickSearch ? '⌘K' : '⌘F'}
        />
      </div>

      {/* Scrollable navigation */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-4">
        {quickSidebarMatches.length > 0 && (
          <div className="flex flex-col gap-0.5 border-b border-border/50 pb-2.5">
            <div className="px-2 pb-1 text-[10px] font-semibold text-muted-foreground/75">
              Accès direct
            </div>
            {quickSidebarMatches.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className="flex items-center gap-2 rounded-lg px-2.5 py-1 text-[12px] text-left text-foreground/85 hover:bg-card hover:text-foreground transition-colors"
              >
                <Folder size={13} className="shrink-0 opacity-70" />
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>
        )}
        {/* Favorites section (standard macOS places + pinned folders) */}
        <SidebarSection
          title="Favoris"
          open={openSections.favorites}
          onOpenChange={(v) => setSectionOpen('favorites', v)}
          action={
            favorites.length > 0 ? (
              <button
                type="button"
                onClick={() => setEditingFavs((v) => !v)}
                className="text-[11px] text-muted-foreground/60 hover:text-foreground transition-colors"
              >
                {editingFavs ? 'OK' : 'Éditer'}
              </button>
            ) : undefined
          }
        >
          <div className="flex flex-col gap-0.5">
            {locations.map((loc) => {
              const isActive =
                !activeTag &&
                !activeSmartFolder &&
                (normalizePath(currentPath) === normalizePath(loc.path) ||
                  (normalizePath(activeRootPath) === normalizePath(loc.path) &&
                    isPathInside(currentPath, loc.path) &&
                    locations.every(
                      (other) =>
                        other.path === loc.path ||
                        normalizePath(currentPath) !== normalizePath(other.path)
                    )));
              const isOver = dropTarget === loc.path;
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => onSelectLocation(loc.path)}
                  onDragOver={(e) => handleDragOver(e, loc.path)}
                  onDragLeave={() => setDropTarget((prev) => (prev === loc.path ? null : prev))}
                  onDrop={(e) => handleDrop(e, loc.path)}
                  className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] text-left transition-colors ${
                    isOver
                      ? 'bg-primary text-primary-foreground'
                      : isActive
                        ? 'bg-card text-foreground font-medium'
                        : 'text-foreground/75 hover:text-foreground hover:bg-card/50'
                  }`}
                  title={loc.path}
                >
                  <LocationIcon kind={loc.kind} />
                  <span className="truncate">{loc.label}</span>
                </button>
              );
            })}

            {favorites.map((fav) => {
              const isActive =
                !activeTag &&
                !activeSmartFolder &&
                normalizePath(currentPath) === normalizePath(fav.path);
              const isOver = dropTarget === fav.path;
              return (
                <div
                  key={fav.path}
                  onDragOver={(e) => handleDragOver(e, fav.path)}
                  onDragLeave={() => setDropTarget((prev) => (prev === fav.path ? null : prev))}
                  onDrop={(e) => handleDrop(e, fav.path)}
                  className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] transition-colors ${
                    isOver
                      ? 'bg-primary text-primary-foreground'
                      : isActive
                        ? 'bg-card text-foreground font-medium'
                        : 'text-foreground/75 hover:text-foreground hover:bg-card/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectLocation(fav.path)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                    title={fav.path}
                  >
                    <Folder size={15} className="shrink-0 opacity-75" />
                    <span className="truncate">{fav.label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveFavorite(fav.path);
                    }}
                    className={`${
                      editingFavs ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    } p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-opacity`}
                    title="Retirer des favoris"
                  >
                    <PinOff size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        </SidebarSection>

        {/* Smart Folders section */}
        {onSelectSmartFolder && (
          <SidebarSection
            title="Vues intelligentes"
            open={openSections.smart}
            onOpenChange={(v) => setSectionOpen('smart', v)}
          >
            <div className="flex flex-col gap-0.5">
              {(
                [
                  { id: 'recent', label: 'Récents (7j)', icon: Clock },
                  { id: 'images', label: 'Images', icon: ImageIcon },
                  { id: 'large', label: 'Gros fichiers (>50 Mo)', icon: HardDrive },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = activeSmartFolder === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectSmartFolder(id)}
                    className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] text-left transition-colors ${
                      active
                        ? 'bg-card text-foreground font-medium'
                        : 'text-foreground/75 hover:text-foreground hover:bg-card/50'
                    }`}
                  >
                    <Icon size={14} className="shrink-0 opacity-75" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </SidebarSection>
        )}

        {/* Locations / Disk & SSH section */}
        <SidebarSection
          title="Emplacements"
          open={openSections.locations}
          onOpenChange={(v) => setSectionOpen('locations', v)}
        >
          <div className="flex flex-col gap-0.5">
            {diskInfo && (
              <button
                type="button"
                onClick={() => onSelectLocation(diskInfo.mountPath)}
                className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-card/50 transition-colors flex flex-col gap-1.5"
                title={`${formatBytes(diskInfo.availableBytes)} libres sur ${formatBytes(diskInfo.totalBytes)}`}
              >
                <div className="flex items-center gap-2.5 text-[13px] text-foreground/85">
                  <HardDrive size={15} className="shrink-0 opacity-75" />
                  <span className="truncate">{diskInfo.name}</span>
                </div>
                <div className="pl-6 pr-1">
                  <div className="h-[3px] w-full rounded-full bg-foreground/12 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-foreground/45 transition-all"
                      style={{ width: `${usedPercent}%` }}
                    />
                  </div>
                </div>
              </button>
            )}

            {sshLocations.length > 0 ? (
              sshLocations.map((ssh) => {
                const isActive =
                  !activeTag && !activeSmartFolder && activeSshAuthority === ssh.authority;
                const sshUsedPercent =
                  ssh.totalBytes && ssh.totalBytes > 0 && ssh.availableBytes != null
                    ? Math.min(
                        100,
                        Math.round(((ssh.totalBytes - ssh.availableBytes) / ssh.totalBytes) * 100)
                      )
                    : null;
                const usageTitle =
                  ssh.totalBytes && ssh.availableBytes != null
                    ? `SSH (${ssh.authority}) · ${formatBytes(ssh.availableBytes)} libres sur ${formatBytes(ssh.totalBytes)}`
                    : `SSH (${ssh.authority}) · ${ssh.remoteHome}`;

                return (
                  <button
                    key={ssh.id}
                    type="button"
                    onClick={() => onSelectLocation(ssh.rootPath)}
                    className={`w-full px-2.5 py-2 rounded-lg text-left transition-colors flex flex-col gap-1.5 ${
                      isActive
                        ? 'bg-card text-foreground font-medium'
                        : 'text-foreground/80 hover:text-foreground hover:bg-card/50'
                    }`}
                    title={usageTitle}
                  >
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Server size={15} className="shrink-0 opacity-75" />
                        <span className="truncate">
                          {sshLocations.length === 1 ? 'SSH' : `SSH · ${ssh.label}`}
                        </span>
                      </div>
                      <span className="flex items-center gap-1.5 shrink-0 text-[11px] text-muted-foreground font-normal max-w-[90px]">
                        {sshLocations.length === 1 && (
                          <span className="truncate">{ssh.label}</span>
                        )}
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-foreground/75 shrink-0"
                          aria-label="Connecté"
                        />
                      </span>
                    </div>
                    {sshUsedPercent !== null && (
                      <div className="pl-6 pr-1">
                        <div className="h-[3px] w-full rounded-full bg-foreground/12 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-foreground/45 transition-all"
                            style={{ width: `${sshUsedPercent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                onClick={() => onRefreshSshLocations?.()}
                className="w-full px-2.5 py-2 rounded-lg text-left text-foreground/50 hover:text-foreground/75 hover:bg-card/40 transition-colors flex items-center justify-between gap-2 text-[13px]"
                title="Cliquez pour détecter une session SSH active"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Server size={15} className="shrink-0 opacity-60" />
                  <span className="truncate">SSH</span>
                </div>
                <span className="text-[11px] text-muted-foreground/60 shrink-0">
                  {sshLoading ? '…' : 'Hors ligne'}
                </span>
              </button>
            )}
          </div>
        </SidebarSection>

        {/* Finder-style colored Tags section */}
        {tags && tags.length > 0 && onSelectTag && (
          <SidebarSection
            title="Tags"
            open={openSections.tags}
            onOpenChange={(v) => setSectionOpen('tags', v)}
            action={
              onCreateTag ? (
                <button
                  type="button"
                  onClick={onCreateTag}
                  className="p-0.5 rounded text-muted-foreground/60 hover:text-foreground hover:bg-card/60 transition-colors"
                  title="Créer un tag personnalisé"
                  aria-label="Créer un tag personnalisé"
                >
                  <Plus size={12} />
                </button>
              ) : undefined
            }
          >
            <div className="flex flex-col gap-0.5">
              {tags.map((tag) => {
                const isSelected =
                  Boolean(activeTag) &&
                  activeTag?.name.toLowerCase() === tag.name.toLowerCase();
                const removable = !isPresetTag(tag.name) && Boolean(onDeleteCustomTag);
                return (
                  <div
                    key={tag.name}
                    className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12.5px] transition-colors ${
                      isSelected
                        ? 'bg-card text-foreground font-medium'
                        : 'text-foreground/75 hover:text-foreground hover:bg-card/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTag(tag)}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                      title={`Afficher les éléments avec le tag « ${tag.name} »`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: getTagColorHex(tag.color) }}
                      />
                      <span className="truncate">{tag.name}</span>
                    </button>
                    {removable && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomTag?.(tag.name);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-opacity"
                        title="Supprimer ce tag de la liste"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </SidebarSection>
        )}
      </div>

      {/* Bottom utility strip */}
      <div className="pt-2 flex items-center justify-between text-muted-foreground/65">
        {onOpenTrash ? (
          <button
            type="button"
            onClick={onOpenTrash}
            className="p-1.5 rounded-md hover:text-foreground hover:bg-card/60 transition-colors"
            title="Ouvrir la Corbeille dans le Finder"
          >
            <Trash2 size={14} />
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onToggleHidden}
          className={`p-1.5 rounded-md transition-colors ${
            showHidden
              ? 'text-foreground bg-card/80'
              : 'hover:text-foreground hover:bg-card/60'
          }`}
          title={showHidden ? 'Masquer les fichiers cachés (⇧⌘.)' : 'Afficher les fichiers cachés (⇧⌘.)'}
        >
          {showHidden ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
      </div>
    </aside>
  );
}
