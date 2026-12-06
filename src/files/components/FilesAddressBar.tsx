import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Folder,
  Pencil,
  Star,
  X,
} from 'lucide-react';
import type { FilesEntry, FilesFavorite, FilesLocation, FileTag } from '../model/types';
import {
  baseName,
  buildBreadcrumbs,
  isPathInside,
  normalizePath,
  parentPath,
} from '../model/fileUtils';
import { getTagColorHex } from '../model/tags';

interface FilesAddressBarProps {
  currentPath: string;
  homePath: string;
  locations: FilesLocation[];
  favorites: FilesFavorite[];
  entriesByDir: Record<string, FilesEntry[]>;
  activeTag: FileTag | null;
  tagResultCount?: number;
  canGoUp: boolean;
  inputRef: React.RefObject<HTMLInputElement>;
  editing: boolean;
  onSetEditing: (editing: boolean) => void;
  onGoUp: () => void;
  onNavigateBreadcrumb: (path: string) => void;
  onSubmitPath: (rawPath: string) => Promise<string | null>;
  onCopyPath: (path: string) => void;
  onClearTag?: () => void;
  onListSubdirs?: (dirPath: string) => Promise<FilesEntry[]>;
}

function formatEditablePath(path: string, homePath: string): string {
  const norm = normalizePath(path);
  const normHome = homePath ? normalizePath(homePath) : '';
  if (normHome && norm === normHome) return '~';
  if (normHome && isPathInside(norm, normHome)) {
    return `~${norm.slice(normHome.length)}`;
  }
  return norm;
}

export function FilesAddressBar({
  currentPath,
  homePath,
  locations,
  favorites,
  entriesByDir,
  activeTag,
  tagResultCount,
  canGoUp,
  inputRef,
  editing,
  onSetEditing,
  onGoUp,
  onNavigateBreadcrumb,
  onSubmitPath,
  onCopyPath,
  onClearTag,
  onListSubdirs,
}: FilesAddressBarProps) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [draft, setDraft] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [openSegmentPath, setOpenSegmentPath] = useState<string | null>(null);
  const [segmentChildren, setSegmentChildren] = useState<FilesEntry[]>([]);
  const [segmentLoading, setSegmentLoading] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<FilesEntry[]>([]);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);

  const breadcrumbs = useMemo(
    () => buildBreadcrumbs(currentPath, homePath),
    [currentPath, homePath]
  );

  const enterEditMode = useCallback(() => {
    setOpenSegmentPath(null);
    setQuickMenuOpen(false);
    setErrorText(null);
    setDraft(formatEditablePath(currentPath, homePath));
    onSetEditing(true);
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  }, [currentPath, homePath, inputRef, onSetEditing]);

  // Keep draft synced when editing is triggered externally (e.g. Cmd+L)
  useEffect(() => {
    if (editing) {
      setOpenSegmentPath(null);
      setQuickMenuOpen(false);
      setErrorText(null);
      setDraft(formatEditablePath(currentPath, homePath));
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    } else {
      setSuggestions([]);
      setErrorText(null);
    }
  }, [editing, currentPath, homePath, inputRef]);

  // Close dropdowns on outside click
  useEffect(() => {
    if (!openSegmentPath && !quickMenuOpen && !editing) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenSegmentPath(null);
        setQuickMenuOpen(false);
        if (editing) onSetEditing(false);
      }
    };
    window.addEventListener('mousedown', handleMouseDown);
    return () => window.removeEventListener('mousedown', handleMouseDown);
  }, [openSegmentPath, quickMenuOpen, editing, onSetEditing]);

  // Live directory autocomplete while typing in edit mode
  useEffect(() => {
    if (!editing) return;
    const raw = draft.trim();
    if (!raw) {
      setSuggestions([]);
      return;
    }

    const expanded =
      raw === '~'
        ? homePath || '/'
        : raw.startsWith('~/') && homePath
          ? `${normalizePath(homePath)}/${raw.slice(2)}`
          : raw;

    if (!expanded.startsWith('/')) {
      setSuggestions([]);
      return;
    }

    const endsWithSlash = expanded.endsWith('/');
    const lookupDir = endsWithSlash
      ? normalizePath(expanded)
      : parentPath(expanded) ?? '/';
    const prefix = endsWithSlash ? '' : baseName(expanded).toLowerCase();

    let cancelled = false;

    const filterMatches = (entries: FilesEntry[]) =>
      entries
        .filter((e) => e.isDirectory && (!prefix || e.name.toLowerCase().startsWith(prefix)))
        .slice(0, 8);

    const cached = entriesByDir[lookupDir];
    if (cached) {
      setSuggestions(filterMatches(cached));
      setActiveSuggestionIdx(0);
      return;
    }

    if (!onListSubdirs) return;
    const timer = window.setTimeout(() => {
      void onListSubdirs(lookupDir)
        .then((list) => {
          if (cancelled) return;
          setSuggestions(filterMatches(list));
          setActiveSuggestionIdx(0);
        })
        .catch(() => {
          if (!cancelled) setSuggestions([]);
        });
    }, 110);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [editing, draft, homePath, entriesByDir, onListSubdirs]);

  const handleToggleSegmentMenu = async (segPath: string) => {
    setQuickMenuOpen(false);
    if (openSegmentPath === segPath) {
      setOpenSegmentPath(null);
      return;
    }
    setOpenSegmentPath(segPath);
    const cached = entriesByDir[normalizePath(segPath)];
    if (cached) {
      setSegmentChildren(cached.filter((e) => e.isDirectory));
      setSegmentLoading(false);
      return;
    }
    if (!onListSubdirs) {
      setSegmentChildren([]);
      return;
    }
    setSegmentLoading(true);
    try {
      const list = await onListSubdirs(segPath);
      setSegmentChildren(list.filter((e) => e.isDirectory));
    } catch {
      setSegmentChildren([]);
    } finally {
      setSegmentLoading(false);
    }
  };

  const commitPath = async (rawPath: string) => {
    const err = await onSubmitPath(rawPath);
    if (err) {
      setErrorText(err);
    } else {
      setErrorText(null);
      onSetEditing(false);
    }
  };

  return (
    <div ref={barRef} className="relative shrink-0 mb-2 flex items-center gap-1.5 select-none">
      {/* Parent directory button (Windows Explorer style) */}
      <button
        type="button"
        onClick={onGoUp}
        disabled={!canGoUp && !activeTag}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-card/60 text-muted-foreground hover:text-foreground hover:bg-card disabled:opacity-30 transition-colors"
        title="Dossier parent (⌘↑)"
        aria-label="Dossier parent"
      >
        <ArrowUp size={13} />
      </button>

      {/* Main address bar container */}
      <div
        className={`relative flex h-8 flex-1 min-w-0 items-center rounded-lg border transition-colors ${
          errorText
            ? 'border-destructive/70 bg-card'
            : editing
              ? 'border-primary/70 bg-background ring-1 ring-primary/30'
              : 'border-border/50 bg-card/60 hover:border-border/80'
        }`}
      >
        {editing ? (
          <form
            className="flex flex-1 min-w-0 items-center px-2.5 gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              void commitPath(draft);
            }}
          >
            <Folder size={13} className="shrink-0 text-muted-foreground/75" />
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setErrorText(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  onSetEditing(false);
                  return;
                }
                if (suggestions.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveSuggestionIdx((i) => (i + 1) % suggestions.length);
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveSuggestionIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
                    return;
                  }
                  if (e.key === 'Tab') {
                    e.preventDefault();
                    const picked = suggestions[activeSuggestionIdx];
                    if (picked) {
                      setDraft(`${formatEditablePath(picked.path, homePath)}/`);
                    }
                    return;
                  }
                }
              }}
              placeholder="Saisissez un chemin (ex. ~/Documents, /Applications)…"
              className="flex-1 min-w-0 bg-transparent text-xs font-mono text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
              aria-label="Barre d’adresse"
            />
            <button
              type="button"
              onClick={() => onSetEditing(false)}
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              title="Annuler (Échap)"
            >
              <X size={12} />
            </button>
          </form>
        ) : (
          <div
            className="flex flex-1 min-w-0 h-full items-center px-2 gap-0.5 overflow-x-auto cursor-text"
            onClick={(e) => {
              // Clicking the blank area inside the address bar activates edit mode (Windows UX)
              if (e.target === e.currentTarget) {
                enterEditMode();
              }
            }}
            onDoubleClick={enterEditMode}
            title="Cliquer dans l’espace vide ou ⌘L pour saisir un chemin"
          >
            {activeTag ? (
              <div className="flex items-center gap-1.5 text-xs">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: getTagColorHex(activeTag.color) }}
                />
                <span className="font-medium text-foreground">Tag : {activeTag.name}</span>
                {typeof tagResultCount === 'number' && (
                  <span className="text-muted-foreground">
                    · {tagResultCount} élément{tagResultCount > 1 ? 's' : ''}
                  </span>
                )}
                {onClearTag && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearTag();
                    }}
                    className="ml-1 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    title="Revenir au dossier"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            ) : (
              <>
                <Folder size={13} className="shrink-0 text-muted-foreground/75 mr-1" />
                {breadcrumbs.map((seg, idx) => {
                  const isLast = idx === breadcrumbs.length - 1;
                  const isDropdownOpen = openSegmentPath === seg.path;
                  return (
                    <React.Fragment key={seg.path}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenSegmentPath(null);
                          onNavigateBreadcrumb(seg.path);
                        }}
                        className={`px-1.5 py-0.5 rounded text-xs truncate max-w-[160px] transition-colors ${
                          isLast
                            ? 'text-foreground font-medium hover:bg-muted/80'
                            : 'text-foreground/75 hover:text-foreground hover:bg-muted/80'
                        }`}
                        title={seg.path}
                      >
                        {seg.label}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleSegmentMenu(seg.path);
                        }}
                        className={`flex h-5 w-4 shrink-0 items-center justify-center rounded transition-colors ${
                          isDropdownOpen
                            ? 'bg-muted text-foreground'
                            : 'text-muted-foreground/55 hover:bg-muted/80 hover:text-foreground'
                        }`}
                        title={`Sous-dossiers de ${seg.label}`}
                        aria-label={`Sous-dossiers de ${seg.label}`}
                      >
                        <ChevronRight
                          size={11}
                          className={`transition-transform ${isDropdownOpen ? 'rotate-90' : ''}`}
                        />
                      </button>
                    </React.Fragment>
                  );
                })}
              </>
            )}

            {/* Flexible clickable spacer to trigger edit mode */}
            <div
              className="flex-1 min-w-[24px] h-full"
              onClick={enterEditMode}
            />
          </div>
        )}

        {/* Right controls inside address bar */}
        <div className="flex shrink-0 items-center gap-0.5 pr-1 border-l border-border/40 pl-1">
          {!editing && (
            <button
              type="button"
              onClick={enterEditMode}
              className="rounded p-1 text-muted-foreground/70 hover:bg-muted hover:text-foreground transition-colors"
              title="Saisir un chemin (⌘L)"
              aria-label="Saisir un chemin"
            >
              <Pencil size={11} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onCopyPath(currentPath)}
            className="rounded p-1 text-muted-foreground/70 hover:bg-muted hover:text-foreground transition-colors"
            title="Copier le chemin courant"
            aria-label="Copier le chemin courant"
          >
            <Copy size={11} />
          </button>
          <button
            type="button"
            onClick={() => {
              setOpenSegmentPath(null);
              if (editing) onSetEditing(false);
              setQuickMenuOpen((v) => !v);
            }}
            className={`rounded p-1 transition-colors ${
              quickMenuOpen
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground/70 hover:bg-muted hover:text-foreground'
            }`}
            title="Emplacements rapides"
            aria-label="Emplacements rapides"
          >
            <ChevronDown size={12} />
          </button>
        </div>

        {/* Autocomplete dropdown in Edit mode */}
        {editing && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-lg border border-border/70 bg-card shadow-xl p-1 max-h-56 overflow-y-auto">
            {suggestions.map((entry, idx) => (
              <button
                key={entry.path}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  void commitPath(entry.path);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-left transition-colors ${
                  idx === activeSuggestionIdx
                    ? 'bg-primary text-primary-foreground'
                    : 'text-foreground hover:bg-muted'
                }`}
              >
                <Folder size={12} className="shrink-0 opacity-75" />
                <span className="truncate font-medium">{entry.name}</span>
                <span
                  className={`ml-auto truncate text-[10.5px] font-mono ${
                    idx === activeSuggestionIdx
                      ? 'text-primary-foreground/75'
                      : 'text-muted-foreground'
                  }`}
                >
                  {formatEditablePath(entry.path, homePath)}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Inline error feedback */}
        {editing && errorText && (
          <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-lg border border-destructive/50 bg-card px-3 py-1.5 text-[11px] text-destructive shadow-lg">
            {errorText}
          </div>
        )}

        {/* Sibling subfolders dropdown for a breadcrumb chevron */}
        {openSegmentPath && !editing && (
          <div className="absolute left-2 top-full mt-1 z-40 w-60 rounded-lg border border-border/70 bg-card shadow-xl p-1 max-h-64 overflow-y-auto">
            <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground truncate border-b border-border/50 mb-1">
              {formatEditablePath(openSegmentPath, homePath)}
            </div>
            {segmentLoading ? (
              <div className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                Chargement…
              </div>
            ) : segmentChildren.length === 0 ? (
              <div className="px-2 py-3 text-center text-[11px] text-muted-foreground/70">
                Aucun sous-dossier
              </div>
            ) : (
              segmentChildren.map((child) => {
                const isActive = isPathInside(currentPath, child.path);
                return (
                  <button
                    key={child.path}
                    type="button"
                    onClick={() => {
                      setOpenSegmentPath(null);
                      onNavigateBreadcrumb(child.path);
                    }}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-left transition-colors ${
                      isActive
                        ? 'bg-muted font-medium text-foreground'
                        : 'text-foreground/85 hover:bg-muted/70'
                    }`}
                  >
                    <Folder size={12} className="shrink-0 text-muted-foreground" />
                    <span className="truncate">{child.name}</span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* Quick-jump dropdown (standard locations + pinned favorites) */}
        {quickMenuOpen && !editing && (
          <div className="absolute right-0 top-full mt-1 z-40 w-64 rounded-lg border border-border/70 bg-card shadow-xl p-1 max-h-72 overflow-y-auto">
            <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground">
              Emplacements
            </div>
            {locations.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  setQuickMenuOpen(false);
                  onNavigateBreadcrumb(loc.path);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-left text-foreground hover:bg-muted transition-colors"
              >
                <Folder size={12} className="shrink-0 text-muted-foreground" />
                <span className="truncate flex-1">{loc.label}</span>
                <span className="text-[10px] font-mono text-muted-foreground/70 truncate max-w-[110px]">
                  {formatEditablePath(loc.path, homePath)}
                </span>
              </button>
            ))}
            {favorites.length > 0 && (
              <>
                <div className="my-1 border-t border-border/50" />
                <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground">
                  Favoris épinglés
                </div>
                {favorites.map((fav) => (
                  <button
                    key={fav.path}
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onNavigateBreadcrumb(fav.path);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-left text-foreground hover:bg-muted transition-colors"
                  >
                    <Star size={12} className="shrink-0 text-muted-foreground" />
                    <span className="truncate flex-1">{fav.label}</span>
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
