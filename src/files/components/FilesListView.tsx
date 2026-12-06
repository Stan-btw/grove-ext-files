import React, { useEffect, useState } from 'react';
import type { FilesEntry, FilesSortDir, FilesSortKey } from '../model/types';
import {
  baseName,
  formatBytes,
  formatDateTime,
  formatKindLabel,
  normalizePath,
  parentPath,
} from '../model/fileUtils';
import { FileIcon } from './FileIcon';
import { FileTagDots } from './FileTagDots';

interface FilesListViewProps {
  dirPath: string;
  entries: FilesEntry[];
  loading: boolean;
  selectedPath: string | null;
  selectedPaths?: Set<string>;
  renamingPath: string | null;
  cutPaths: Set<string>;
  sortKey: FilesSortKey;
  sortDir: FilesSortDir;
  /** Optional subtitle showing parent directory (used in Tag search results). */
  showParentPath?: boolean;
  emptyLabel?: string;
  onChangeSort: (key: FilesSortKey) => void;
  onSelectEntry: (entry: FilesEntry, e?: React.MouseEvent) => void;
  onOpenEntry: (entry: FilesEntry) => void;
  onContextMenu: (e: React.MouseEvent, entry: FilesEntry | null, dirPath: string) => void;
  onCommitRename: (path: string, newName: string) => void;
  onCancelRename: () => void;
  onDropOnDir: (sourcePaths: string[], destDir: string) => void;
}

export function FilesListView({
  dirPath,
  entries,
  loading,
  selectedPath,
  selectedPaths,
  renamingPath,
  cutPaths,
  sortKey,
  sortDir,
  showParentPath = false,
  emptyLabel = 'Dossier vide',
  onChangeSort,
  onSelectEntry,
  onOpenEntry,
  onContextMenu,
  onCommitRename,
  onCancelRename,
  onDropOnDir,
}: FilesListViewProps) {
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

  const sortArrow = (key: FilesSortKey) =>
    sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  return (
    <div
      className="flex-1 h-full overflow-y-auto select-none"
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e, null, dirPath);
      }}
    >
      <table className="w-full text-xs border-collapse">
        <thead className="sticky top-0 z-10 bg-card/90 backdrop-blur-sm border-b border-border/40 text-muted-foreground">
          <tr>
            <th className="text-left font-medium px-3 py-2">
              <button type="button" onClick={() => onChangeSort('name')} className="hover:text-foreground">
                Nom{sortArrow('name')}
              </button>
            </th>
            <th className="text-left font-medium px-3 py-2 w-36">
              <button type="button" onClick={() => onChangeSort('kind')} className="hover:text-foreground">
                Type{sortArrow('kind')}
              </button>
            </th>
            <th className="text-right font-medium px-3 py-2 w-24">
              <button type="button" onClick={() => onChangeSort('size')} className="hover:text-foreground">
                Taille{sortArrow('size')}
              </button>
            </th>
            <th className="text-right font-medium px-3 py-2 w-40">
              <button type="button" onClick={() => onChangeSort('modified')} className="hover:text-foreground">
                Modifié{sortArrow('modified')}
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {loading && entries.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                Chargement…
              </td>
            </tr>
          ) : entries.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground/70">
                {emptyLabel}
              </td>
            </tr>
          ) : (
            entries.map((entry) => {
              const normEntry = normalizePath(entry.path);
              const isSelected =
                (selectedPaths && selectedPaths.has(normEntry)) ||
                (selectedPath && normalizePath(selectedPath) === normEntry);
              const isRenaming = renamingPath === entry.path;
              const isCut = cutPaths.has(entry.path);
              const isOver = entry.isDirectory && dropTarget === entry.path;

              return (
                <tr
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
                  className={`border-b border-border/30 cursor-pointer transition-colors ${
                    isOver || isSelected
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-card/70 text-foreground'
                  } ${isCut || entry.isHidden ? 'opacity-55' : ''}`}
                >
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileIcon
                        entry={entry}
                        size={14}
                        className={isSelected || isOver ? '!text-primary-foreground' : ''}
                      />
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
                          className="flex-1 min-w-0 px-1 py-0 text-xs rounded bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                      ) : (
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{entry.name}</div>
                            {showParentPath && (
                              <div
                                className={`truncate text-[10px] font-mono ${
                                  isSelected || isOver
                                    ? 'text-primary-foreground/75'
                                    : 'text-muted-foreground/75'
                                }`}
                              >
                                {parentPath(entry.path) ?? '/'}
                              </div>
                            )}
                          </div>
                          <FileTagDots tags={entry.tags} />
                        </div>
                      )}
                    </div>
                  </td>
                  <td
                    className={`px-3 py-1.5 truncate ${
                      isSelected || isOver ? 'text-primary-foreground/80' : 'text-muted-foreground'
                    }`}
                  >
                    {formatKindLabel(entry)}
                  </td>
                  <td
                    className={`px-3 py-1.5 text-right tabular-nums ${
                      isSelected || isOver ? 'text-primary-foreground/80' : 'text-muted-foreground'
                    }`}
                  >
                    {entry.isDirectory ? '—' : formatBytes(entry.size)}
                  </td>
                  <td
                    className={`px-3 py-1.5 text-right tabular-nums ${
                      isSelected || isOver ? 'text-primary-foreground/80' : 'text-muted-foreground'
                    }`}
                  >
                    {formatDateTime(entry.modifiedMs)}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
