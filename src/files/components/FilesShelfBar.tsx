import React, { useState } from 'react';
import { Archive, Copy, FolderInput, Layers, Trash2, X } from 'lucide-react';
import type {
  FileContextAction,
  FileContextActionContext,
} from '../../types';
import { resolveActionLabel } from '../../ui/fileActionsRegistry';
import type { FilesEntry } from '../model/types';
import { FileIcon } from './FileIcon';
import { FilesActionIcon } from './FilesActionIcon';
import { useI18n } from '@grove/ui';

interface FilesShelfBarProps {
  items: FilesEntry[];
  currentDirName: string;
  /** Dynamic ecosystem send actions contributed by installed extensions. */
  ecosystemActions: FileContextAction[];
  actionContext?: FileContextActionContext;
  onAddPaths: (paths: string[]) => void;
  onRemovePath: (path: string) => void;
  onClear: () => void;
  onMoveHere: () => void;
  onCopyHere: () => void;
  onZipHere: () => void;
}

export function FilesShelfBar({
  items,
  currentDirName,
  ecosystemActions,
  actionContext,
  onAddPaths,
  onRemovePath,
  onClear,
  onMoveHere,
  onCopyHere,
  onZipHere,
}: FilesShelfBarProps) {
  const { t: rawT } = useI18n();
  const t = rawT as (key: string, params?: Record<string, unknown>) => string;
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('application/x-grove-files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setIsDragOver(true);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const raw = e.dataTransfer.getData('application/x-grove-files');
    if (!raw) return;
    try {
      const paths = JSON.parse(raw) as string[];
      if (Array.isArray(paths) && paths.length > 0) {
        onAddPaths(paths);
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`shrink-0 mt-2 rounded-xl border px-3 py-2 transition-colors select-none ${
        isDragOver
          ? 'border-primary bg-primary/10'
          : 'border-border/60 bg-card/80'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground/90">
          <Layers size={12} className="text-muted-foreground" />
          <span>{t('files.shelf.title', { count: items.length })}</span>
          {items.length === 0 && (
            <span className="font-normal text-muted-foreground/75">
              {t('files.shelf.emptyHint')}
            </span>
          )}
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={onMoveHere}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-primary text-primary-foreground text-[11px] font-medium hover:opacity-90 transition-opacity"
              title={`Déplacer tout vers « ${currentDirName} »`}
            >
              <FolderInput size={11} />
              <span>Déplacer ici</span>
            </button>
            <button
              type="button"
              onClick={onCopyHere}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-background/80 border border-border/60 text-foreground text-[11px] hover:bg-muted transition-colors"
              title={`Copier tout dans « ${currentDirName} »`}
            >
              <Copy size={11} />
              <span>Copier</span>
            </button>
            <button
              type="button"
              onClick={onZipHere}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-background/80 border border-border/60 text-foreground text-[11px] hover:bg-muted transition-colors"
              title={`Compresser en archive .zip dans « ${currentDirName} »`}
            >
              <Archive size={11} />
              <span>.zip</span>
            </button>

            {actionContext &&
              ecosystemActions.slice(0, 3).map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => void action.run(actionContext)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-background/80 border border-border/60 text-foreground text-[11px] hover:bg-muted transition-colors"
                  title={action.description ?? resolveActionLabel(action, actionContext)}
                >
                  <FilesActionIcon icon={action.icon} size={11} />
                  <span className="max-w-[140px] truncate">
                    {resolveActionLabel(action, actionContext)}
                  </span>
                </button>
              ))}

            <button
              type="button"
              onClick={onClear}
              className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-colors"
              title="Vider l’étagère"
            >
              <Trash2 size={12} />
            </button>
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {items.map((item) => (
            <div
              key={item.path}
              className="group inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border/50 bg-background/70 px-2 py-1 text-[11px] max-w-[170px]"
              title={item.path}
            >
              <FileIcon entry={item} size={13} />
              <span className="truncate text-foreground/90">{item.name}</span>
              <button
                type="button"
                onClick={() => onRemovePath(item.path)}
                className="text-muted-foreground/70 hover:text-foreground"
                title="Retirer de l’étagère"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
