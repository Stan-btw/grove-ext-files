import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Pencil, X } from 'lucide-react';
import type { FilesEntry } from '../model/types';
import {
  computeBatchRenamePreview,
  DEFAULT_BATCH_RENAME_OPTIONS,
  type BatchRenameMode,
  type BatchRenameOptions,
} from '../model/batchRename';

interface BatchRenameDialogProps {
  open: boolean;
  entries: FilesEntry[];
  onClose: () => void;
  onApply: (items: Array<{ path: string; newName: string }>) => Promise<void>;
}

export function BatchRenameDialog({
  open,
  entries,
  onClose,
  onApply,
}: BatchRenameDialogProps) {
  const [opts, setOpts] = useState<BatchRenameOptions>(DEFAULT_BATCH_RENAME_OPTIONS);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setOpts(DEFAULT_BATCH_RENAME_OPTIONS);
    setSubmitting(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const preview = useMemo(() => computeBatchRenamePreview(entries, opts), [entries, opts]);
  const hasConflicts = preview.some((r) => Boolean(r.conflict));
  const changedCount = preview.filter((r) => r.changed).length;

  if (!open || entries.length === 0) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasConflicts || changedCount === 0 || submitting) return;
    setSubmitting(true);
    try {
      await onApply(
        preview
          .filter((r) => r.changed)
          .map((r) => ({ path: r.path, newName: r.nextName }))
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const tabCls = (mode: BatchRenameMode) =>
    `flex-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
      opts.mode === mode
        ? 'bg-background text-foreground shadow-xs'
        : 'text-muted-foreground hover:text-foreground'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg rounded-xl border border-border/70 bg-card shadow-2xl overflow-hidden text-xs flex flex-col max-h-[82vh]"
      >
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
          <div className="flex items-center gap-2">
            <Pencil size={13} className="text-muted-foreground" />
            <span className="font-semibold text-foreground">
              Renommer {entries.length} éléments par lot
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X size={13} />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3.5 overflow-y-auto">
          {/* Mode selector */}
          <div className="flex items-center rounded-lg bg-muted/60 p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setOpts((o) => ({ ...o, mode: 'add' }))}
              className={tabCls('add')}
            >
              Préfixe / Suffixe
            </button>
            <button
              type="button"
              onClick={() => setOpts((o) => ({ ...o, mode: 'replace' }))}
              className={tabCls('replace')}
            >
              Remplacer
            </button>
            <button
              type="button"
              onClick={() => setOpts((o) => ({ ...o, mode: 'number' }))}
              className={tabCls('number')}
            >
              Numéroter
            </button>
          </div>

          {opts.mode === 'add' && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">Préfixe</span>
                <input
                  autoFocus
                  type="text"
                  value={opts.prefix}
                  onChange={(e) => setOpts((o) => ({ ...o, prefix: e.target.value }))}
                  placeholder="ex. 2026-"
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">Suffixe</span>
                <input
                  type="text"
                  value={opts.suffix}
                  onChange={(e) => setOpts((o) => ({ ...o, suffix: e.target.value }))}
                  placeholder="ex. -final"
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>
            </div>
          )}

          {opts.mode === 'replace' && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">Rechercher</span>
                <input
                  autoFocus
                  type="text"
                  value={opts.findText}
                  onChange={(e) => setOpts((o) => ({ ...o, findText: e.target.value }))}
                  placeholder="Texte à remplacer"
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">Remplacer par</span>
                <input
                  type="text"
                  value={opts.replaceText}
                  onChange={(e) => setOpts((o) => ({ ...o, replaceText: e.target.value }))}
                  placeholder="Nouveau texte"
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>
            </div>
          )}

          {opts.mode === 'number' && (
            <div className="grid grid-cols-3 gap-2.5">
              <label className="col-span-2 flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">Nom de base</span>
                <input
                  autoFocus
                  type="text"
                  value={opts.baseName}
                  onChange={(e) => setOpts((o) => ({ ...o, baseName: e.target.value }))}
                  placeholder="Photo-"
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">Début</span>
                <input
                  type="number"
                  min={0}
                  value={opts.startNumber}
                  onChange={(e) =>
                    setOpts((o) => ({ ...o, startNumber: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-[11.5px] text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={opts.preserveExtension}
              onChange={(e) => setOpts((o) => ({ ...o, preserveExtension: e.target.checked }))}
              className="rounded border-border"
            />
            <span>Conserver les extensions de fichiers</span>
          </label>

          {/* Live preview table */}
          <div className="rounded-lg border border-border/60 bg-background/60 overflow-hidden">
            <div className="px-3 py-1.5 border-b border-border/50 text-[10.5px] font-medium text-muted-foreground flex items-center justify-between">
              <span>Aperçu ({changedCount} modifié{changedCount > 1 ? 's' : ''})</span>
              {hasConflicts && (
                <span className="inline-flex items-center gap-1 text-destructive">
                  <AlertCircle size={11} />
                  Conflit détecté
                </span>
              )}
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-border/30">
              {preview.map((row) => (
                <div
                  key={row.path}
                  className="px-3 py-1.5 flex items-center gap-2 text-[11.5px] font-mono"
                >
                  <span className="truncate flex-1 text-muted-foreground">{row.originalName}</span>
                  <ArrowRight size={11} className="shrink-0 text-muted-foreground/60" />
                  <span
                    className={`truncate flex-1 ${
                      row.conflict
                        ? 'text-destructive font-medium'
                        : row.changed
                          ? 'text-foreground font-medium'
                          : 'text-muted-foreground/70'
                    }`}
                    title={row.conflict ?? row.nextName}
                  >
                    {row.nextName}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border/60 px-4 py-2.5 bg-card">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={hasConflicts || changedCount === 0 || submitting}
            className="px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            {submitting ? 'Renommage…' : `Renommer (${changedCount})`}
          </button>
        </div>
      </form>
    </div>
  );
}
