import React from 'react';

/**
 * Mapping from Lucide React icon component names (`displayName` / `name`)
 * to macOS SF Symbol names for native `NSMenu` rendering.
 */
export const LUCIDE_TO_SF_SYMBOL: Record<string, string> = {
  // Clipboard & editing
  Copy: 'doc.on.doc',
  CopyPlus: 'plus.square.on.square',
  Clipboard: 'doc.on.clipboard',
  ClipboardPaste: 'doc.on.clipboard',
  Scissors: 'scissors',
  Pencil: 'pencil',
  PenTool: 'pencil.tip',
  Trash2: 'trash',
  Trash: 'trash',
  Delete: 'delete.left',
  RotateCw: 'arrow.clockwise',
  RotateCcw: 'arrow.counterclockwise',
  RefreshCw: 'arrow.clockwise',
  Undo2: 'arrow.uturn.backward',
  Redo2: 'arrow.uturn.forward',

  // Files & folders
  File: 'doc',
  FileText: 'doc.text',
  FilePlus: 'doc.badge.plus',
  FilePlus2: 'doc.badge.plus',
  FileCode: 'doc.plaintext',
  Folder: 'folder',
  FolderOpen: 'folder',
  FolderPlus: 'folder.badge.plus',
  FolderKanban: 'folder',
  Archive: 'archivebox',
  Download: 'arrow.down.circle',
  Upload: 'arrow.up.circle',
  Save: 'square.and.arrow.down',
  Printer: 'printer',
  Inbox: 'tray',

  // Navigation & arrows
  ArrowLeft: 'chevron.left',
  ArrowRight: 'chevron.right',
  ArrowUp: 'chevron.up',
  ArrowDown: 'chevron.down',
  ArrowLeftRight: 'arrow.left.arrow.right',
  ArrowUpDown: 'arrow.up.arrow.down',
  ArrowBigUp: 'shift',
  ChevronLeft: 'chevron.left',
  ChevronRight: 'chevron.right',
  ChevronUp: 'chevron.up',
  ChevronDown: 'chevron.down',
  CornerDownLeft: 'return',
  ExternalLink: 'arrow.up.right.square',
  Globe: 'globe',
  Link: 'link',
  Link2: 'link',
  Unlink: 'link',

  // Actions & media
  Play: 'play',
  Pause: 'pause',
  Square: 'stop',
  Plus: 'plus',
  Minus: 'minus',
  Check: 'checkmark',
  X: 'xmark',
  XCircle: 'xmark.circle',
  Search: 'magnifyingglass',
  Eye: 'eye',
  EyeOff: 'eye.slash',
  Pin: 'pin',
  PinOff: 'pin.slash',
  Lock: 'lock',
  Unlock: 'lock.open',
  Star: 'star',
  StarOff: 'star.slash',
  Bookmark: 'bookmark',
  BookmarkMinus: 'bookmark.slash',
  BookOpen: 'book',
  BookPlus: 'book.closed',
  BookMarked: 'bookmark',
  Library: 'books.vertical',
  Tag: 'tag',
  Send: 'paperplane',
  Share2: 'square.and.arrow.up',
  Sparkles: 'sparkles',
  Zap: 'bolt',
  Lightbulb: 'lightbulb',
  Moon: 'moon',
  Sun: 'sun',
  Volume2: 'speaker.wave.2',
  VolumeX: 'speaker.slash',
  Music: 'music.note',
  Disc3: 'opticaldisc',
  Image: 'photo',
  Camera: 'camera',

  // Developer & AI
  Terminal: 'terminal',
  Code2: 'chevron.left.forwardslash.chevron.right',
  Code: 'chevron.left.forwardslash.chevron.right',
  Command: 'command',
  Bot: 'sparkles',
  MessageSquare: 'bubble.left',
  Settings: 'gearshape',
  Settings2: 'slider.horizontal.3',
  Wifi: 'wifi',
  Users: 'person.2',
  CalendarDays: 'calendar',
  Clock: 'clock',
  Loader2: 'arrow.triangle.2.circlepath',

  // Layout, panels & vector/3D design
  Layers: 'square.3.layers.3d',
  LayoutGrid: 'square.grid.2x2',
  Columns2: 'rectangle.split.2x1',
  PanelLeft: 'sidebar.left',
  PanelLeftClose: 'sidebar.left',
  PanelRightClose: 'sidebar.right',
  Table2: 'tablecells',
  Palette: 'paintpalette',
  Shapes: 'square.on.circle',
  Circle: 'circle',
  Frame: 'crop',
  Component: 'cube',
  Box: 'cube',
  Group: 'rectangle.3.group',
  Ungroup: 'rectangle.on.rectangle.slash',
  Combine: 'square.on.square.intersection.dashed',
  Blend: 'circle.lefthalf.filled',
  Expand: 'arrow.up.left.and.arrow.down.right',
  Scale: 'arrow.up.left.and.arrow.down.right',
  FlipHorizontal2: 'arrow.left.and.right.righttriangle.left.righttriangle.right',
  FlipVertical2: 'arrow.up.and.down.righttriangle.up.righttriangle.down',
  BringToFront: 'square.2.layers.3d.top.filled',
  SendToBack: 'square.2.layers.3d.bottom.filled',
  SquareDashedMousePointer: 'rectangle.dashed',
  SquareMinus: 'minus.square',
  Type: 'textformat',
  AlignStartHorizontal: 'align.horizontal.left',
  AlignCenterHorizontal: 'align.horizontal.center',
  AlignEndHorizontal: 'align.horizontal.right',
  AlignStartVertical: 'align.vertical.top',
  AlignCenterVertical: 'align.vertical.center',
  AlignEndVertical: 'align.vertical.bottom',
  AlignHorizontalSpaceBetween: 'distribute.horizontal.center',
  AlignVerticalSpaceBetween: 'distribute.vertical.center',
};

/**
 * Mapping from Grove extension action icon tokens (`BrowserActionIcon` / `FileContextActionIcon`)
 * to macOS SF Symbol names.
 */
export const ACTION_ICON_TO_SF_SYMBOL: Record<string, string> = {
  'book-plus': 'book.closed',
  'book-marked': 'bookmark.fill',
  canva: 'paintpalette',
  message: 'bubble.left',
  thoughts: 'sparkles',
  vault: 'book',
  sparkle: 'sparkles',
  share: 'square.and.arrow.up',
  quicklink: 'bolt',
  external: 'arrow.up.right.square',
  anansi: 'chevron.left.forwardslash.chevron.right',
  sheets: 'tablecells',
  records: 'opticaldisc',
  terminal: 'terminal',
  folder: 'folder',
  file: 'doc',
  transcript: 'captions.bubble',
  cutout: 'scissors',
};

const warnedUnmapped = new Set<string>();

function getComponentName(type: unknown): string | undefined {
  if (typeof type === 'function') {
    const fn = type as { displayName?: string; name?: string };
    return fn.displayName || fn.name || undefined;
  }
  if (typeof type === 'object' && type !== null) {
    const obj = type as {
      displayName?: string;
      name?: string;
      render?: { displayName?: string; name?: string };
      type?: { displayName?: string; name?: string };
    };
    return (
      obj.displayName ||
      obj.name ||
      obj.render?.displayName ||
      obj.render?.name ||
      obj.type?.displayName ||
      obj.type?.name ||
      undefined
    );
  }
  return undefined;
}

/**
 * Resolves a macOS SF Symbol name from a React icon node (Lucide component,
 * `BrowserActionIcon`, `FilesActionIcon`, or single-child wrapper).
 */
export function resolveSfSymbolFromReactNode(icon: React.ReactNode): string | undefined {
  if (!React.isValidElement(icon)) return undefined;

  const props = icon.props as Record<string, unknown> | null | undefined;
  const typeName = getComponentName(icon.type);

  // 1. Wrapper components with `icon` or `name` string props (e.g. BrowserActionIcon, FilesActionIcon)
  if (props) {
    const token =
      typeof props.icon === 'string'
        ? props.icon
        : typeof props.name === 'string'
          ? props.name
          : undefined;
    if (token) {
      if (ACTION_ICON_TO_SF_SYMBOL[token]) return ACTION_ICON_TO_SF_SYMBOL[token];
      if (LUCIDE_TO_SF_SYMBOL[token]) return LUCIDE_TO_SF_SYMBOL[token];
    }
    if (typeName === 'BrowserActionIcon' || typeName === 'FilesActionIcon') {
      return ACTION_ICON_TO_SF_SYMBOL.external;
    }
  }

  // 2. Direct Lucide component name
  if (typeName && LUCIDE_TO_SF_SYMBOL[typeName]) {
    return LUCIDE_TO_SF_SYMBOL[typeName];
  }

  // 3. Single-child wrapper (e.g. <span><Copy /></span>)
  if (props && React.isValidElement(props.children)) {
    const nested = resolveSfSymbolFromReactNode(props.children);
    if (nested) return nested;
  }

  // 4. Dev-mode safety net: warn once per unmapped component
  if (import.meta.env?.DEV) {
    const key = typeName || String(icon.type);
    if (key && !warnedUnmapped.has(key)) {
      warnedUnmapped.add(key);
      console.warn(`[nativeMenu] Unmapped React icon for NSMenu: "${key}"`);
    }
  }

  return undefined;
}

/**
 * Resolves the SF Symbol for a menu entry, giving explicit `sfSymbol` priority
 * over automatic resolution from `icon`.
 */
export function resolveEntrySfSymbol(
  explicitSfSymbol?: string,
  icon?: React.ReactNode
): string | undefined {
  if (explicitSfSymbol) return explicitSfSymbol;
  if (icon !== undefined && icon !== null) {
    return resolveSfSymbolFromReactNode(icon);
  }
  return undefined;
}
