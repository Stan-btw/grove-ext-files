import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { FilesEntry } from '../model/types';
import { baseName, normalizePath } from '../model/fileUtils';
import { FileIcon } from './FileIcon';
import { FileTagDots } from './FileTagDots';

interface MillerColumnsViewProps {
  columnPaths: string[];
  entriesByDir: Record<string, FilesEntry[]>;
  loadingDirs: Record<string, boolean>;
  selectedPath: string | null;
  selectedPaths?: Set<string>;
  renamingPath: string | null;
  cutPaths: Set<string>;
  onSelectEntry: (entry: FilesEntry, columnDir: string, e?: React.MouseEvent) => void;
  onOpenEntry: (entry: FilesEntry) => void;
  onContextMenu: (e: React.MouseEvent, entry: FilesEntry | null, dirPath: string) => void;
  onCommitRename: (path: string, newName: string) => void;
  onCancelRename: () => void;
  onDropOnDir: (sourcePaths: string[], destDir: string) => void;
}

export function MillerColumnsView({
  columnPaths,
  entriesByDir,
  loadingDirs,
  selectedPath,
  selectedPaths,
  renamingPath,
  cutPaths,
  onSelectEntry,
  onOpenEntry,
  onContextMenu,
  onCommitRename,
  onCancelRename,
  onDropOnDir,
}: MillerColumnsViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const lastColumnPath = columnPaths[columnPaths.length - 1];

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTo({
        left: containerRef.current.scrollWidth,
        behavior: 'smooth',
      });
    }
  }, [columnPaths.length, lastColumnPath]);

  useEffect(() => {
    if (renamingPath) {
      setRenameDraft(baseName(renamingPath));
    }
  }, [renamingPath]);

  const handleDragStart = (e: React.DragEvent, entry: FilesEntry) => {
    const norm = normalizePath(entry.path);
    const dragPaths =
      selectedPaths && selectedPaths.size > 1 && selectedPaths.has(norm)
        ? Array.from(selectedPaths)
        : [entry.path];
    e.dataTransfer.setData('application/x-grove-files', JSON.stringify(dragPaths));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOverDir = (e: React.DragEvent, targetDir: string) => {
    if (e.dataTransfer.types.includes('application/x-grove-files')) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      setDropTarget(targetDir);
    }
  };

  const handleDropDir = (e: React.DragEvent, targetDir: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
    const raw = e.dataTransfer.getData('application/x-grove-files');
    if (!raw) return;
    try {
      const paths = JSON.parse(raw) as string[];
      if (Array.isArray(paths) && paths.length > 0) {
        onDropOnDir(paths, targetDir);
      }
    } catch {
      // ignore invalid payload
    }
  };

  return (
    <div
      ref={containerRef}
      className="flex-1 h-full flex overflow-x-auto overflow-y-hidden select-none"
    >
      {columnPaths.map((colPath, colIdx) => {
        const entries = entriesByDir[colPath] ?? [];
        const isLoading = Boolean(loadingDirs[colPath]);
        const nextColPath = columnPaths[colIdx + 1] ? normalizePath(columnPaths[colIdx + 1]) : null;
        const isColDrop = dropTarget === colPath;

        return (
          <div
            key={colPath}
            onContextMenu={(e) => {
              e.preventDefault();
              onContextMenu(e, null, colPath);
            }}
            onDragOver={(e) => handleDragOverDir(e, colPath)}
            onDragLeave={() => setDropTarget((prev) => (prev === colPath ? null : prev))}
            onDrop={(e) => handleDropDir(e, colPath)}
            className={`w-60 shrink-0 h-full border-r border-border/35 flex flex-col overflow-hidden transition-colors ${
              isColDrop ? 'bg-foreground/[0.04]' : ''
            }`}
          >
            <div className="flex-1 overflow-y-auto p-1.5 flex flex-col gap-0.5">
              {isLoading && entries.length === 0 ? (
                <div className="px-2 py-6 text-xs text-muted-foreground text-center">
                  Chargement…
                </div>
              ) : entries.length === 0 ? (
                <div className="px-2 py-6 text-xs text-muted-foreground/60 text-center">
                  Dossier vide
                </div>
              ) : (
                entries.map((entry) => {
                  const normEntry = normalizePath(entry.path);
                  const isSelected =
                    (selectedPaths && selectedPaths.has(normEntry)) ||
                    (selectedPath && normalizePath(selectedPath) === normEntry);
                  const isActiveBranch = nextColPath === normEntry;
                  const isRenaming = renamingPath === entry.path;
                  const isCut = cutPaths.has(entry.path);
                  const isEntryDrop = entry.isDirectory && dropTarget === entry.path;

                  return (
                    <div
                      key={entry.path}
                      draggable={!isRenaming}
                      onDragStart={(e) => handleDragStart(e, entry)}
                      onDragOver={
                        entry.isDirectory ? (e) => handleDragOverDir(e, entry.path) : undefined
                      }
                      onDragLeave={
                        entry.isDirectory
                          ? () => setDropTarget((prev) => (prev === entry.path ? null : prev))
                          : undefined
                      }
                      onDrop={
                        entry.isDirectory ? (e) => handleDropDir(e, entry.path) : undefined
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEntry(entry, colPath, e);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onOpenEntry(entry);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!selectedPaths?.has(normEntry)) {
                          onSelectEntry(entry, colPath);
                        }
                        onContextMenu(e, entry, colPath);
                      }}
                      className={`group flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] cursor-pointer transition-colors ${
                        isEntryDrop
                          ? 'bg-foreground/15 text-foreground font-medium'
                          : isSelected
                            ? 'bg-foreground/12 text-foreground font-medium'
                            : isActiveBranch
                              ? 'bg-foreground/[0.06] text-foreground font-medium'
                              : 'text-foreground/80 hover:bg-foreground/[0.04] hover:text-foreground'
                      } ${isCut || entry.isHidden ? 'opacity-50' : ''}`}
                    >
                      <FileIcon entry={entry} isOpen={Boolean(isActiveBranch)} size={16} />

                      {isRenaming ? (
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              onCommitRename(entry.path, renameDraft);
                            } else if (e.key === 'Escape') {
                              onCancelRename();
                            }
                          }}
                          onBlur={() => onCommitRename(entry.path, renameDraft)}
                          className="flex-1 min-w-0 px-1.5 py-0 text-xs rounded bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                      ) : (
                        <>
                          <span className="flex-1 truncate" title={entry.name}>
                            {entry.name}
                          </span>
                          <FileTagDots tags={entry.tags} />
                        </>
                      )}

                      {entry.isDirectory && entry.kind !== 'app' && !isRenaming && (
                        <ChevronRight
                          size={12}
                          className="shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground"
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
