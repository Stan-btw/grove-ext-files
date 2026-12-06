import React, { useEffect, useState } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import { useI18n } from '@grove/ui';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderOpen,
  Plus,
  Terminal,
  X,
} from 'lucide-react';
import type { FileContextAction, FileContextActionContext } from '../../types';
import type { FilesEntry, FilesPreview, FileTag } from '../model/types';
import { formatBytes, formatDateTime, formatKindLabel } from '../model/fileUtils';
import { FINDER_TAG_COLORS, getTagColorHex, hasTag } from '../model/tags';
import { resolveActionLabel } from '../model/contextMenuRegistry';
import { FileIcon } from './FileIcon';
import { FilesActionIcon } from './FilesActionIcon';

interface FilesPreviewPaneProps {
  entry: FilesEntry | null;
  preview: FilesPreview | null;
  loading: boolean;
  extensionActions?: FileContextAction[];
  actionContext?: FileContextActionContext;
  defaultOpenLabel?: string;
  onToggleTag?: (entry: FilesEntry, tag: FileTag) => void;
  onManageTags?: (entry: FilesEntry) => void;
  onOpen: (entry: FilesEntry) => void;
  onQuickLook: (entry: FilesEntry) => void;
  onOpenInAnansi?: (entry: FilesEntry) => void;
  onOpenInTerminal: (entry: FilesEntry) => void;
  onShowInFinder?: (entry: FilesEntry) => void;
  onDownload?: (entry: FilesEntry) => void;
  onCopyPath: (path: string) => void;
}

export function FilesPreviewPane({
  entry,
  preview,
  loading,
  extensionActions,
  actionContext,
  defaultOpenLabel,
  onToggleTag,
  onManageTags,
  onOpen,
  onQuickLook,
  onOpenInAnansi,
  onOpenInTerminal,
  onShowInFinder,
  onDownload,
  onCopyPath,
}: FilesPreviewPaneProps) {
  const { t } = useI18n();
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const convertActions = (extensionActions ?? []).filter((action) => action.group === 'convert');
  const ecosystemActions = (extensionActions ?? []).filter((action) => action.group !== 'convert');

  useEffect(() => {
    setImgDims(null);
  }, [entry?.path]);

  if (!entry) {
    return (
      <aside className="w-72 shrink-0 h-full border-l border-border/35 bg-background/25 flex items-center justify-center p-6 text-center select-none">
        <div className="text-xs text-muted-foreground/80">
          {t('files.preview.selectPrompt')}
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-72 shrink-0 h-full border-l border-border/35 bg-background/25 flex flex-col overflow-hidden">
      {/* Preview stage */}
      <div className="p-3 border-b border-border/50 flex flex-col items-center gap-2 bg-card/50">
        {loading ? (
          <div className="w-full h-40 rounded-lg bg-muted/40 flex items-center justify-center text-xs text-muted-foreground">
            {t('files.preview.loading')}
          </div>
        ) : preview?.kind === 'image' && preview.dataUrl ? (
          <div className="w-full h-44 rounded-lg bg-background/80 flex items-center justify-center overflow-hidden p-1.5">
            <img
              src={preview.dataUrl}
              alt={entry.name}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setImgDims({ w: img.naturalWidth, h: img.naturalHeight });
                }
              }}
              className="max-w-full max-h-full object-contain rounded"
            />
          </div>
        ) : entry.kind === 'audio' && inTauri && !entry.path.startsWith('ssh://') ? (
          <div className="w-full py-4 px-2 rounded-lg bg-background/80 flex flex-col items-center justify-center gap-3">
            <FileIcon entry={entry} size={36} />
            <audio
              key={entry.path}
              controls
              preload="metadata"
              src={convertFileSrc(entry.path)}
              className="w-full h-8"
            />
          </div>
        ) : entry.kind === 'video' && inTauri && !entry.path.startsWith('ssh://') ? (
          <div className="w-full h-44 rounded-lg bg-black/90 flex items-center justify-center overflow-hidden">
            <video
              key={entry.path}
              controls
              preload="metadata"
              src={convertFileSrc(entry.path)}
              className="max-w-full max-h-full"
            />
          </div>
        ) : entry.kind === 'pdf' && inTauri && !entry.path.startsWith('ssh://') ? (
          <div className="w-full h-48 rounded-lg bg-background/90 border border-border/40 overflow-hidden">
            <iframe
              key={entry.path}
              src={convertFileSrc(entry.path)}
              title={entry.name}
              className="w-full h-full border-0"
            />
          </div>
        ) : preview?.kind === 'text' && preview.text !== null && preview.text !== undefined ? (
          <div className="w-full h-44 rounded-lg bg-background/90 border border-border/40 overflow-auto p-2 text-[10px] leading-4 font-mono text-foreground/90 whitespace-pre">
            {preview.text.slice(0, 6000)}
            {preview.truncated && (
              <div className="mt-2 pt-1 border-t border-border/40 text-muted-foreground italic">
                … Aperçu tronqué (64 Ko)
              </div>
            )}
          </div>
        ) : (
          <div className="w-full h-32 rounded-lg bg-background/60 flex flex-col items-center justify-center gap-2">
            <FileIcon entry={entry} size={40} />
            {preview?.kind === 'directory' && typeof preview.childCount === 'number' && (
              <span className="text-[11px] text-muted-foreground">
                {preview.childCount} élément{preview.childCount > 1 ? 's' : ''}
              </span>
            )}
            {preview?.kind === 'binary' && (
              <span className="text-[11px] text-muted-foreground">
                Fichier binaire · Espace pour Quick Look
              </span>
            )}
            {preview?.kind === 'too_large' && (
              <span className="text-[11px] text-muted-foreground">
                Image trop volumineuse pour l’aperçu rapide
              </span>
            )}
          </div>
        )}

        <div className="w-full text-center">
          <div className="text-xs font-semibold text-foreground break-all line-clamp-2">
            {entry.name}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">{formatKindLabel(entry)}</div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="p-2.5 border-b border-border/50 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onOpen(entry)}
          title={defaultOpenLabel}
          className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-primary text-primary-foreground text-[11px] font-medium hover:opacity-90 transition-opacity"
        >
          <ExternalLink size={12} />
          <span>Ouvrir</span>
        </button>
        <button
          type="button"
          onClick={() => onQuickLook(entry)}
          className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-card text-foreground text-[11px] hover:bg-muted transition-colors"
          title="Quick Look macOS (Espace)"
        >
          <Eye size={12} />
          <span>Quick Look</span>
        </button>
        {onOpenInAnansi && (
          <button
            type="button"
            onClick={() => onOpenInAnansi(entry)}
            className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-card text-foreground text-[11px] hover:bg-muted transition-colors"
          >
            <Code2 size={12} />
            <span>Anansi</span>
          </button>
        )}
        {onDownload && !entry.isDirectory && (
          <button
            type="button"
            onClick={() => onDownload(entry)}
            className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-card text-foreground text-[11px] hover:bg-muted transition-colors"
          >
            <Download size={12} />
            <span>Télécharger</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenInTerminal(entry)}
          className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-card text-foreground text-[11px] hover:bg-muted transition-colors"
        >
          <Terminal size={12} />
          <span>Terminal</span>
        </button>
        {onShowInFinder && (
          <button
            type="button"
            onClick={() => onShowInFinder(entry)}
            className="col-span-2 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-card text-muted-foreground hover:text-foreground text-[11px] hover:bg-muted transition-colors"
          >
            <FolderOpen size={12} />
            <span>Afficher dans le Finder</span>
          </button>
        )}
      </div>

      {/* Metadata, Tags & Ecosystem */}
      <div className="flex-1 overflow-y-auto p-3 text-[11px] flex flex-col gap-3">
        {actionContext && convertActions.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="font-medium text-muted-foreground">Convertir en</div>
            <div className="flex flex-wrap gap-1">
              {convertActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => void action.run(actionContext)}
                  title={action.description}
                  className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-card px-2 py-1 text-[10.5px] text-foreground transition-colors hover:bg-muted"
                >
                  <FilesActionIcon icon={action.icon} size={11} />
                  <span>{resolveActionLabel(action, actionContext)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Ecosystem send/open quick actions */}
        {actionContext && ecosystemActions.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="font-medium text-muted-foreground">Écosystème Grove</div>
            <div className="flex flex-col gap-1">
              {ecosystemActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => void action.run(actionContext)}
                  title={action.description}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md bg-card text-foreground hover:bg-muted transition-colors text-left"
                >
                  <FilesActionIcon icon={action.icon} size={12} />
                  <span className="truncate">{resolveActionLabel(action, actionContext)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Finder tags section */}
        {onToggleTag && (
          <div className="flex flex-col gap-1.5 pt-2 border-t border-border/40">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="font-medium">Tags</span>
              {onManageTags && (
                <button
                  type="button"
                  onClick={() => onManageTags(entry)}
                  className="inline-flex items-center gap-0.5 text-[10.5px] hover:text-foreground transition-colors"
                >
                  <Plus size={10} />
                  <span>Tag</span>
                </button>
              )}
            </div>

            {entry.tags && entry.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {entry.tags.map((tag) => (
                  <span
                    key={tag.name}
                    className="inline-flex items-center gap-1 rounded-full bg-card border border-border/60 px-2 py-0.5 text-[10.5px] text-foreground"
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: getTagColorHex(tag.color) }}
                    />
                    <span>{tag.name}</span>
                    <button
                      type="button"
                      onClick={() => onToggleTag(entry, tag)}
                      className="text-muted-foreground hover:text-foreground"
                      title={`Retirer « ${tag.name} »`}
                    >
                      <X size={9} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-1 pt-0.5">
              {FINDER_TAG_COLORS.map((c) => {
                const active = hasTag(entry.tags, c.defaultName);
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => onToggleTag(entry, { name: c.defaultName, color: c.code })}
                    className={`flex h-4 w-4 items-center justify-center rounded-full transition-transform ${
                      active
                        ? 'scale-110 ring-2 ring-foreground/65 ring-offset-1 ring-offset-background'
                        : 'opacity-75 hover:opacity-100 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.defaultName}
                    aria-label={c.defaultName}
                  >
                    {active && <Check size={9} className="text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2 pt-2 border-t border-border/40">
          <div className="font-medium text-muted-foreground">Informations</div>
          <dl className="grid grid-cols-[84px_1fr] gap-y-1.5 gap-x-2">
            <dt className="text-muted-foreground">Taille</dt>
            <dd className="text-foreground text-right tabular-nums">
              {entry.isDirectory
                ? preview?.childCount !== undefined && preview?.childCount !== null
                  ? `${preview.childCount} éléments`
                  : '—'
                : formatBytes(entry.size)}
            </dd>

            {imgDims && (
              <>
                <dt className="text-muted-foreground">Dimensions</dt>
                <dd className="text-foreground text-right tabular-nums">
                  {imgDims.w} × {imgDims.h} px
                </dd>
              </>
            )}

            {preview?.lineCount !== undefined && preview?.lineCount !== null && (
              <>
                <dt className="text-muted-foreground">Lignes</dt>
                <dd className="text-foreground text-right tabular-nums">{preview.lineCount}</dd>
              </>
            )}

            <dt className="text-muted-foreground">Modifié</dt>
            <dd className="text-foreground text-right">{formatDateTime(entry.modifiedMs)}</dd>

            <dt className="text-muted-foreground">Créé</dt>
            <dd className="text-foreground text-right">{formatDateTime(entry.createdMs)}</dd>

            {entry.isSymlink && (
              <>
                <dt className="text-muted-foreground">Lien</dt>
                <dd className="text-foreground text-right">Lien symbolique</dd>
              </>
            )}

            {entry.readonly && (
              <>
                <dt className="text-muted-foreground">Accès</dt>
                <dd className="text-foreground text-right">Lecture seule</dd>
              </>
            )}
          </dl>
        </div>

        <div className="pt-2 border-t border-border/40 flex flex-col gap-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Chemin</span>
            <button
              type="button"
              onClick={() => onCopyPath(entry.path)}
              className="flex items-center gap-1 hover:text-foreground transition-colors"
              title="Copier le chemin"
            >
              <Copy size={11} />
              <span>Copier</span>
            </button>
          </div>
          <div className="text-[10px] font-mono text-muted-foreground break-all bg-background/60 rounded p-1.5">
            {entry.path}
          </div>
        </div>
      </div>
    </aside>
  );
}
