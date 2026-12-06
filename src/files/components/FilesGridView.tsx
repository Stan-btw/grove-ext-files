import React, { useEffect, useState } from 'react';
import type { FilesEntry } from '../model/types';
import { baseName, normalizePath } from '../model/fileUtils';
import { FileIcon } from './FileIcon';
import { FileTagDots } from './FileTagDots';

interface FilesGridViewProps {
  dirPath: string;
  entries: FilesEntry[];
  loading: boolean;
  selectedPath: string | null;
  selectedPaths?: Set<string>;
  renamingPath: string | null;
  cutPaths: Set<string>;
  onSelectEntry: (entry: FilesEntry, e?: React.MouseEvent) => void;
  onOpenEntry: (entry: FilesEntry) => void;
  onContextMenu: (e: React.MouseEvent, entry: FilesEntry | null, dirPath: string) => void;
  onCommitRename: (path: string, newName: string) => void;
  onCancelRename: () => void;
  onDropOnDir: (sourcePaths: string[], destDir: string) => void;
}

export function FilesGridView({
  dirPath,
  entries,
  loading,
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
}: FilesGridViewProps) {
  const [renameDraft, setRenameDraft] = useState('');
  const [dropTarget, setDropTarget] = useState<string | null>(null);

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
      className="flex-1 h-full overflow-y-auto px-6 py-6 select-none"
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e, null, dirPath);
      }}
    >
      {loading && entries.length === 0 ? (
        <div className="py-16 text-center text-xs text-muted-foreground">Chargement…</div>
      ) : entries.length === 0 ? (
        <div className="py-16 text-center text-xs text-muted-foreground/70">Dossier vide</div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(108px,1fr))] gap-x-3 gap-y-5">
          {entries.map((entry) => {
            const normEntry = normalizePath(entry.path);
            const isSelected =
              (selectedPaths && selectedPaths.has(normEntry)) ||
              (selectedPath && normalizePath(selectedPath) === normEntry);
            const isRenaming = renamingPath === entry.path;
            const isCut = cutPaths.has(entry.path);
            const isOver = entry.isDirectory && dropTarget === entry.path;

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
                onDrop={entry.isDirectory ? (e) => handleDropDir(e, entry.path) : undefined}
                onClick={(e) => onSelectEntry(entry, e)}
                onDoubleClick={() => onOpenEntry(entry)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!selectedPaths?.has(normEntry)) {
                    onSelectEntry(entry);
                  }
                  onContextMenu(e, entry, dirPath);
                }}
                className={`group flex flex-col items-center gap-2 px-2 py-2.5 rounded-xl text-center cursor-pointer transition-colors ${
                  isOver
                    ? 'bg-foreground/15 ring-1 ring-foreground/25'
                    : isSelected
                      ? 'bg-foreground/10'
                      : 'hover:bg-foreground/[0.05]'
                } ${isCut || entry.isHidden ? 'opacity-50' : ''}`}
              >
                <FileIcon entry={entry} size={50} />
                {isRenaming ? (
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') onCommitRename(entry.path, renameDraft);
                      else if (e.key === 'Escape') onCancelRename();
                    }}
                    onBlur={() => onCommitRename(entry.path, renameDraft)}
                    className="w-full px-1.5 py-0.5 text-[11.5px] rounded bg-background text-foreground text-center focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                ) : (
                  <div className="w-full flex flex-col items-center gap-1">
                    <span
                      className={`w-full text-[12px] leading-tight line-clamp-2 break-words px-1 py-0.5 rounded ${
                        isSelected ? 'text-foreground font-medium' : 'text-foreground/85'
                      }`}
                      title={entry.name}
                    >
                      {entry.name}
                    </span>
                    <FileTagDots tags={entry.tags} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
