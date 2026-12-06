import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUp, ChevronRight, Folder, RefreshCw, X } from 'lucide-react';
import type { FilesEntry } from '../model/types';
import {
  buildBreadcrumbs,
  filterAndSortEntries,
  formatBytes,
  normalizePath,
  parentPath,
} from '../model/fileUtils';
import { FileIcon } from './FileIcon';
import { FileTagDots } from './FileTagDots';

interface FilesSecondaryPaneProps {
  initialPath: string;
  homePath: string;
  showHidden: boolean;
  onClose: () => void;
  onDropEntries: (sources: string[], destDir: string) => Promise<void>;
  onOpenExternalFile: (entry: FilesEntry) => void;
}

export function FilesSecondaryPane({
  initialPath,
  homePath,
  showHidden,
  onClose,
  onDropEntries,
  onOpenExternalFile,
}: FilesSecondaryPaneProps) {
  const [dirPath, setDirPath] = useState<string>(() => normalizePath(initialPath || homePath || '/'));
  const [entries, setEntries] = useState<FilesEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const load = useCallback(async (target: string) => {
    const norm = normalizePath(target);
    if (!window.grove?.files?.listDir) return;
    setLoading(true);
    try {
      const list = await window.grove.files.listDir(norm, true);
      setEntries(list);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(dirPath);
  }, [dirPath, load]);

  const visibleEntries = filterAndSortEntries(entries, {
    query: '',
    showHidden,
    sortKey: 'name',
    sortDir: 'asc',
  });

  const breadcrumbs = buildBreadcrumbs(dirPath, homePath);
  const parent = parentPath(dirPath);

  const handleDragStart = (e: React.DragEvent, entry: FilesEntry) => {
    e.dataTransfer.setData('application/x-grove-files', JSON.stringify([entry.path]));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, target: string) => {
    if (e.dataTransfer.types.includes('application/x-grove-files')) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      setDropTarget(target);
    }
  };

  const handleDrop = async (e: React.DragEvent, target: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
    const raw = e.dataTransfer.getData('application/x-grove-files');
    if (!raw) return;
    try {
      const paths = JSON.parse(raw) as string[];
      if (Array.isArray(paths) && paths.length > 0) {
        await onDropEntries(paths, target);
        await load(dirPath);
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  return (
    <section
      onDragOver={(e) => handleDragOver(e, dirPath)}
      onDragLeave={() => setDropTarget((prev) => (prev === dirPath ? null : prev))}
      onDrop={(e) => void handleDrop(e, dirPath)}
      className={`w-[38%] min-w-[260px] max-w-[460px] shrink-0 h-full border-l border-border/50 flex flex-col overflow-hidden select-none transition-colors ${
        dropTarget === dirPath ? 'bg-primary/5' : 'bg-background/35'
      }`}
    >
      {/* Secondary pane header */}
      <div className="shrink-0 h-9 px-2 border-b border-border/40 flex items-center gap-1 bg-card/40">
        <button
          type="button"
          onClick={() => parent && setDirPath(parent)}
          disabled={!parent}
          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30"
          title="Dossier parent"
        >
          <ArrowUp size={12} />
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-0.5 overflow-x-auto text-[11px]">
          <Folder size={11} className="shrink-0 text-muted-foreground/70 mr-0.5" />
          {breadcrumbs.map((seg, idx) => (
            <React.Fragment key={seg.path}>
              {idx > 0 && <ChevronRight size={10} className="shrink-0 text-muted-foreground/45" />}
              <button
                type="button"
                onClick={() => setDirPath(seg.path)}
                className={`px-1 py-0.5 rounded truncate max-w-[110px] ${
                  idx === breadcrumbs.length - 1
                    ? 'text-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                title={seg.path}
              >
                {seg.label}
              </button>
            </React.Fragment>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void load(dirPath)}
          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted"
          title="Actualiser ce panneau"
        >
          <RefreshCw size={11} className={loading ? 'animate-spin' : ''} />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted"
          title="Fermer le double panneau"
        >
          <X size={12} />
        </button>
      </div>

      {/* Entry list */}
      <div className="flex-1 overflow-y-auto p-1.5 flex flex-col gap-0.5">
        {loading && visibleEntries.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">Chargement…</div>
        ) : visibleEntries.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground/70">Dossier vide</div>
        ) : (
          visibleEntries.map((entry) => {
            const isSelected = selectedPath === entry.path;
            const isEntryDrop = entry.isDirectory && dropTarget === entry.path;
            return (
              <div
                key={entry.path}
                draggable
                onDragStart={(e) => handleDragStart(e, entry)}
                onDragOver={entry.isDirectory ? (e) => handleDragOver(e, entry.path) : undefined}
                onDragLeave={
                  entry.isDirectory
                    ? () => setDropTarget((prev) => (prev === entry.path ? null : prev))
                    : undefined
                }
                onDrop={entry.isDirectory ? (e) => void handleDrop(e, entry.path) : undefined}
                onClick={() => setSelectedPath(entry.path)}
                onDoubleClick={() => {
                  if (entry.isDirectory && entry.kind !== 'app') {
                    setDirPath(entry.path);
                    setSelectedPath(null);
                  } else {
                    onOpenExternalFile(entry);
                  }
                }}
                className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                  isEntryDrop
                    ? 'bg-primary text-primary-foreground'
                    : isSelected
                      ? 'bg-foreground/12 text-foreground font-medium'
                      : 'text-foreground/85 hover:bg-foreground/[0.05]'
                } ${entry.isHidden ? 'opacity-55' : ''}`}
              >
                <FileIcon entry={entry} size={15} />
                <span className="flex-1 truncate" title={entry.name}>
                  {entry.name}
                </span>
                <FileTagDots tags={entry.tags} />
                {!entry.isDirectory && (
                  <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                    {formatBytes(entry.size)}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
