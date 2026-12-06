import React, { useEffect, useState } from 'react';
import { Check, Plus, Tag, X } from 'lucide-react';
import type { FilesEntry, FileTag, FinderTagColorCode } from '../model/types';
import { FINDER_TAG_COLORS, getTagColorHex, hasTag, normalizeTagName } from '../model/tags';

interface TagManagerDialogProps {
  /** When set, edits tags on this entry. When null, creates a new custom tag in sidebar. */
  entry: FilesEntry | null;
  open: boolean;
  availableTags: FileTag[];
  onClose: () => void;
  onToggleEntryTag: (entry: FilesEntry, tag: FileTag) => void;
  onCreateCustomTag: (tag: FileTag) => void;
}

export function TagManagerDialog({
  entry,
  open,
  availableTags,
  onClose,
  onToggleEntryTag,
  onCreateCustomTag,
}: TagManagerDialogProps) {
  const [nameDraft, setNameDraft] = useState('');
  const [colorDraft, setColorDraft] = useState<FinderTagColorCode>(4);

  useEffect(() => {
    if (!open) return;
    setNameDraft('');
    setColorDraft(4);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const entryTags = entry?.tags ?? [];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeTagName(nameDraft);
    if (!clean) return;
    const newTag: FileTag = { name: clean, color: colorDraft };
    onCreateCustomTag(newTag);
    if (entry && !hasTag(entryTags, clean)) {
      onToggleEntryTag(entry, newTag);
    }
    setNameDraft('');
    if (!entry) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/55 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm rounded-xl border border-border/70 bg-card shadow-2xl overflow-hidden text-xs">
        <div className="flex items-center justify-between border-b border-border/60 px-3.5 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Tag size={13} className="shrink-0 text-muted-foreground" />
            <span className="font-medium text-foreground truncate">
              {entry ? `Tags — ${entry.name}` : 'Nouveau tag personnalisé'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Fermer (Échap)"
          >
            <X size={13} />
          </button>
        </div>

        <div className="p-3.5 flex flex-col gap-3.5">
          {entry && (
            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                Tags disponibles
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {availableTags.map((tag) => {
                  const active = hasTag(entryTags, tag.name);
                  return (
                    <button
                      key={tag.name}
                      type="button"
                      onClick={() => onToggleEntryTag(entry, tag)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] border transition-colors ${
                        active
                          ? 'border-foreground/40 bg-foreground/12 text-foreground font-medium'
                          : 'border-border/70 bg-background/60 text-foreground/80 hover:bg-muted'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: getTagColorHex(tag.color) }}
                      />
                      <span>{tag.name}</span>
                      {active && <Check size={11} className="text-foreground/80" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form onSubmit={handleCreate} className="flex flex-col gap-2.5">
            <div className="text-[11px] font-medium text-muted-foreground">
              {entry ? 'Créer et appliquer un tag' : 'Nom et couleur du tag'}
            </div>
            <div className="flex items-center gap-2">
              <input
                autoFocus
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Ex. Urgent, Design, Factures…"
                className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <button
                type="submit"
                disabled={!normalizeTagName(nameDraft)}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                <Plus size={12} />
                <span>Ajouter</span>
              </button>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[11px] text-muted-foreground">Couleur :</span>
              <div className="flex items-center gap-1.5">
                {FINDER_TAG_COLORS.map((c) => {
                  const selected = colorDraft === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setColorDraft(c.code)}
                      className={`flex h-5 w-5 items-center justify-center rounded-full transition-transform ${
                        selected ? 'scale-110 ring-2 ring-foreground/60 ring-offset-1 ring-offset-card' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.defaultName}
                      aria-label={c.defaultName}
                    >
                      {selected && <Check size={10} className="text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
