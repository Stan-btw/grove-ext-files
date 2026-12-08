import React from 'react';
import {
  Archive,
  ClipboardPaste,
  Code2,
  Copy,
  CopyPlus,
  Download,
  ExternalLink,
  Eye,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Layers,
  Pencil,
  RefreshCw,
  Save,
  Scissors,
  Send,
  Sparkles,
  Star,
  Tag,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { ContextMenu, type ContextMenuEntry } from '@grove/ui';
import type { FileContextAction, FileContextActionContext } from '../../types';
import type { FilesContextMenuState, FilesEntry, FileTag } from '../model/types';
import { FINDER_TAG_COLORS, hasTag } from '../model/tags';
import { groupFileContextActions, resolveActionLabel } from '../model/contextMenuRegistry';
import { FilesActionIcon } from './FilesActionIcon';

const TAG_SF_COLOR_BY_CODE: Record<number, string> = {
  1: 'gray',
  2: 'green',
  3: 'purple',
  4: 'blue',
  5: 'yellow',
  6: 'red',
  7: 'orange',
};

interface FilesContextMenuProps {
  menu: FilesContextMenuState | null;
  hasClipboard: boolean;
  isFavorite: (path: string) => boolean;
  trashLabel?: string;
  /** Extensible Grove ecosystem actions matching the current menu target. */
  extensionActions?: FileContextAction[];
  actionContext?: FileContextActionContext;
  defaultOpenLabel?: string;
  selectedCount?: number;
  onToggleTag?: (entry: FilesEntry, tag: FileTag) => void;
  onManageTags?: (entry: FilesEntry) => void;
  onCompressZip?: (targetDir: string) => void;
  onExtractArchive?: (entry: FilesEntry) => void;
  onBatchRename?: () => void;
  onAddToShelf?: () => void;
  onClose: () => void;
  onOpen: (entry: FilesEntry) => void;
  onOpenWith?: (entry: FilesEntry) => void;
  onQuickLook: (entry: FilesEntry) => void;
  onDownload?: (entry: FilesEntry) => void;
  onDownloadTo?: (entry: FilesEntry) => void;
  onUpload?: (dirPath: string) => void;
  onUploadFolder?: (dirPath: string) => void;
  onOpenInAnansi?: (entry: FilesEntry) => void;
  onOpenInTerminal: (dirPath: string) => void;
  onShowInFinder?: (path: string) => void;
  onRename: (entry: FilesEntry) => void;
  onDuplicate?: (entry: FilesEntry) => void;
  onCopy?: (entry: FilesEntry) => void;
  onCut?: (entry: FilesEntry) => void;
  onPaste?: (destDir: string) => void;
  onCopyPath: (path: string) => void;
  onToggleFavorite: (entry: FilesEntry) => void;
  onTrash: (entry: FilesEntry) => void;
  onCreateFolder: (dirPath: string) => void;
  onCreateFile?: (dirPath: string) => void;
}

function buildFilesContextMenuEntries(
  props: Omit<FilesContextMenuProps, 'menu' | 'onClose'> & { menu: FilesContextMenuState }
): ContextMenuEntry[] {
  const {
    menu,
    hasClipboard,
    isFavorite,
    trashLabel = 'Placer dans la corbeille',
    extensionActions,
    actionContext,
    defaultOpenLabel,
    selectedCount = 1,
    onToggleTag,
    onManageTags,
    onCompressZip,
    onExtractArchive,
    onBatchRename,
    onAddToShelf,
    onOpen,
    onOpenWith,
    onQuickLook,
    onDownload,
    onDownloadTo,
    onUpload,
    onUploadFolder,
    onOpenInAnansi,
    onOpenInTerminal,
    onShowInFinder,
    onRename,
    onDuplicate,
    onCopy,
    onCut,
    onPaste,
    onCopyPath,
    onToggleFavorite,
    onTrash,
    onCreateFolder,
    onCreateFile,
  } = props;

  const { entry, targetDir } = menu;
  const grouped = groupFileContextActions(extensionActions ?? []);

  const toExtensionEntry = (action: FileContextAction): ContextMenuEntry => ({
    type: 'item',
    label: actionContext ? resolveActionLabel(action, actionContext) : action.label,
    icon: <FilesActionIcon icon={action.icon} size={13} />,
    onSelect: () => {
      if (actionContext) void action.run(actionContext);
    },
  });

  if (!entry) {
    const entries: ContextMenuEntry[] = [
      {
        type: 'item',
        label: 'Nouveau dossier',
        icon: <FolderPlus size={13} className="shrink-0" />,
        onSelect: () => onCreateFolder(targetDir),
      },
    ];
    if (onCreateFile) {
      entries.push({
        type: 'item',
        label: 'Nouveau fichier',
        icon: <FilePlus size={13} className="shrink-0" />,
        onSelect: () => onCreateFile(targetDir),
      });
    }
    if (onUpload) {
      entries.push({
        type: 'item',
        label: 'Envoyer un fichier…',
        icon: <Upload size={13} className="shrink-0" />,
        onSelect: () => onUpload(targetDir),
      });
    }
    if (onUploadFolder) {
      entries.push({
        type: 'item',
        label: 'Envoyer un dossier…',
        icon: <Upload size={13} className="shrink-0" />,
        onSelect: () => onUploadFolder(targetDir),
      });
    }
    if (hasClipboard && onPaste) {
      entries.push({
        type: 'item',
        label: 'Coller ici',
        icon: <ClipboardPaste size={13} className="shrink-0" />,
        shortcut: '⌘V',
        onSelect: () => onPaste(targetDir),
      });
    }
    if (actionContext && (extensionActions?.length ?? 0) > 0) {
      entries.push({ type: 'separator' });
      for (const action of extensionActions ?? []) {
        entries.push(toExtensionEntry(action));
      }
    }
    entries.push(
      { type: 'separator' },
      {
        type: 'item',
        label: 'Ouvrir le Terminal ici',
        icon: <Terminal size={13} className="shrink-0" />,
        onSelect: () => onOpenInTerminal(targetDir),
      }
    );
    if (onShowInFinder) {
      entries.push({
        type: 'item',
        label: 'Afficher dans le Finder',
        icon: <FolderOpen size={13} className="shrink-0" />,
        onSelect: () => onShowInFinder(targetDir),
      });
    }
    return entries;
  }

  // Build flyout submenus for entry mode
  const openInEntries: ContextMenuEntry[] = [];
  if (!entry.isDirectory && onOpenWith) {
    openInEntries.push({
      type: 'item',
      label: 'Ouvrir avec…',
      icon: <ExternalLink size={13} className="shrink-0" />,
      onSelect: () => onOpenWith(entry),
    });
  }
  if (actionContext) {
    for (const action of grouped.open) {
      openInEntries.push(toExtensionEntry(action));
    }
  }
  if (!grouped.open.some((a) => a.extensionId === 'anansi') && onOpenInAnansi) {
    openInEntries.push({
      type: 'item',
      label: 'Ouvrir dans Anansi',
      icon: <Code2 size={13} className="shrink-0" />,
      onSelect: () => onOpenInAnansi(entry),
    });
  }
  openInEntries.push({
    type: 'item',
    label: 'Terminal',
    icon: <Terminal size={13} className="shrink-0" />,
    onSelect: () => onOpenInTerminal(entry.isDirectory ? entry.path : targetDir),
  });
  if (onShowInFinder) {
    openInEntries.push({
      type: 'item',
      label: 'Afficher dans le Finder',
      icon: <FolderOpen size={13} className="shrink-0" />,
      onSelect: () => onShowInFinder(entry.path),
    });
  }

  const sendToEntries: ContextMenuEntry[] = actionContext ? grouped.send.map(toExtensionEntry) : [];

  const convertEntries: ContextMenuEntry[] = actionContext
    ? grouped.convert.map(toExtensionEntry)
    : [];

  const quickActionEntries: ContextMenuEntry[] = actionContext
    ? grouped.utility.map(toExtensionEntry)
    : [];

  if (onAddToShelf) {
    quickActionEntries.push({
      type: 'item',
      label: selectedCount > 1 ? `Ajouter (${selectedCount}) à l’étagère` : 'Ajouter à l’étagère',
      icon: <Layers size={13} className="shrink-0" />,
      onSelect: onAddToShelf,
    });
  }
  if (onCompressZip) {
    quickActionEntries.push({
      type: 'item',
      label: selectedCount > 1 ? `Compresser (${selectedCount}) en .zip` : 'Compresser en .zip',
      icon: <Archive size={13} className="shrink-0" />,
      onSelect: () => onCompressZip(targetDir),
    });
  }
  if (!entry.isDirectory && entry.kind === 'archive' && onExtractArchive) {
    quickActionEntries.push({
      type: 'item',
      label: 'Extraire ici',
      icon: <Archive size={13} className="shrink-0" />,
      onSelect: () => onExtractArchive(entry),
    });
  }
  if (onDuplicate) {
    quickActionEntries.push({
      type: 'item',
      label: 'Dupliquer',
      icon: <CopyPlus size={13} className="shrink-0" />,
      onSelect: () => onDuplicate(entry),
    });
  }
  quickActionEntries.push({
    type: 'item',
    label: 'Copier le chemin',
    icon: <Copy size={13} className="shrink-0" />,
    onSelect: () => onCopyPath(entry.path),
  });
  if (entry.isDirectory) {
    quickActionEntries.push({
      type: 'item',
      label: isFavorite(entry.path) ? 'Retirer des favoris' : 'Épingler aux favoris',
      icon: <Star size={13} className="shrink-0" />,
      onSelect: () => onToggleFavorite(entry),
    });
  }

  const entries: ContextMenuEntry[] = [];

  if (selectedCount > 1) {
    entries.push({ type: 'label', label: `${selectedCount} éléments sélectionnés` });
  }

  entries.push(
    {
      type: 'item',
      label: defaultOpenLabel ?? 'Ouvrir',
      icon: <ExternalLink size={13} className="shrink-0" />,
      onSelect: () => onOpen(entry),
    },
    {
      type: 'item',
      label: 'Quick Look',
      icon: <Eye size={13} className="shrink-0" />,
      shortcut: 'Space',
      onSelect: () => onQuickLook(entry),
    }
  );

  if (onDownload) {
    entries.push({
      type: 'item',
      label: selectedCount > 1 ? `Télécharger (${selectedCount})` : 'Télécharger',
      icon: <Download size={13} className="shrink-0" />,
      onSelect: () => onDownload(entry),
    });
  }
  if (onDownloadTo) {
    entries.push({
      type: 'item',
      label: selectedCount > 1 ? `Télécharger (${selectedCount}) dans…` : 'Télécharger dans…',
      icon: <Save size={13} className="shrink-0" />,
      onSelect: () => onDownloadTo(entry),
    });
  }

  entries.push({ type: 'separator' });

  if (openInEntries.length > 0) {
    entries.push({
      type: 'submenu',
      label: 'Ouvrir dans',
      icon: <FolderOpen size={13} className="shrink-0" />,
      entries: openInEntries,
    });
  }
  if (sendToEntries.length > 0) {
    entries.push({
      type: 'submenu',
      label: 'Envoyer vers',
      icon: <Send size={13} className="shrink-0" />,
      entries: sendToEntries,
    });
  }
  if (convertEntries.length > 0) {
    entries.push({
      type: 'submenu',
      label: 'Convertir en',
      icon: <RefreshCw size={13} className="shrink-0" />,
      entries: convertEntries,
    });
  }
  if (quickActionEntries.length > 0) {
    entries.push({
      type: 'submenu',
      label: 'Actions rapides',
      icon: <Sparkles size={13} className="shrink-0" />,
      entries: quickActionEntries,
    });
  }

  if (onToggleTag) {
    const entryTags = entry.tags ?? [];
    const tagEntries: ContextMenuEntry[] = FINDER_TAG_COLORS.map((c) => {
      const active = hasTag(entryTags, c.defaultName);
      return {
        type: 'item',
        label: c.defaultName,
        sfSymbol: 'circle.fill',
        sfSymbolColor: TAG_SF_COLOR_BY_CODE[c.code] ?? c.hex,
        checked: active,
        onSelect: () => onToggleTag(entry, { name: c.defaultName, color: c.code }),
      };
    });
    if (onManageTags) {
      tagEntries.push(
        { type: 'separator' },
        {
          type: 'item',
          label: 'Gérer les tags…',
          icon: <Tag size={13} className="shrink-0" />,
          onSelect: () => onManageTags(entry),
        }
      );
    }
    entries.push(
      { type: 'separator' },
      {
        type: 'submenu',
        label: 'Tags',
        icon: <Tag size={13} className="shrink-0" />,
        entries: tagEntries,
      }
    );
  }

  entries.push(
    { type: 'separator' },
    {
      type: 'item',
      label: selectedCount > 1 && onBatchRename ? `Renommer (${selectedCount})…` : 'Renommer',
      icon: <Pencil size={13} className="shrink-0" />,
      onSelect: () => (selectedCount > 1 && onBatchRename ? onBatchRename() : onRename(entry)),
    }
  );

  if (onCopy) {
    entries.push({
      type: 'item',
      label: 'Copier',
      icon: <Copy size={13} className="shrink-0" />,
      shortcut: '⌘C',
      onSelect: () => onCopy(entry),
    });
  }
  if (onCut) {
    entries.push({
      type: 'item',
      label: 'Couper',
      icon: <Scissors size={13} className="shrink-0" />,
      shortcut: '⌘X',
      onSelect: () => onCut(entry),
    });
  }
  if (hasClipboard && onPaste) {
    entries.push({
      type: 'item',
      label: 'Coller',
      icon: <ClipboardPaste size={13} className="shrink-0" />,
      shortcut: '⌘V',
      onSelect: () => onPaste(entry.isDirectory ? entry.path : targetDir),
    });
  }

  entries.push(
    { type: 'separator' },
    {
      type: 'item',
      label: trashLabel,
      icon: <Trash2 size={13} className="shrink-0" />,
      shortcut: '⌘⌫',
      danger: true,
      onSelect: () => onTrash(entry),
    }
  );

  return entries;
}

export function FilesContextMenu(props: FilesContextMenuProps) {
  const { menu, onClose } = props;
  if (!menu) return null;

  const entries = buildFilesContextMenuEntries({ ...props, menu });
  return <ContextMenu x={menu.x} y={menu.y} entries={entries} onClose={onClose} />;
}
