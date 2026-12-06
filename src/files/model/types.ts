export type FileKind =
  | 'folder'
  | 'image'
  | 'code'
  | 'text'
  | 'pdf'
  | 'audio'
  | 'video'
  | 'archive'
  | 'app'
  | 'file';

export type FinderTagColorCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface FileTag {
  name: string;
  /** macOS Finder color code: 0=None, 1=Gray, 2=Green, 3=Purple, 4=Blue, 5=Yellow, 6=Red, 7=Orange */
  color: FinderTagColorCode | number;
}

export interface FilesEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isSymlink: boolean;
  isHidden: boolean;
  size: number;
  modifiedMs?: number | null;
  createdMs?: number | null;
  extension?: string | null;
  kind: FileKind | string;
  readonly: boolean;
  /** Native macOS Finder tags (synchronized with `_kMDItemUserTags`). */
  tags?: FileTag[];
  /** Optional remote thumbnail URL (when set, overrides local Tauri asset conversion; `null` disables local asset fallback). */
  thumbnailUrl?: string | null;
}

export interface FilesResolvedPath {
  path: string;
  isDirectory: boolean;
  parentPath?: string | null;
  entry: FilesEntry;
}

export interface FilesLocation {
  id: string;
  label: string;
  path: string;
  kind: 'home' | 'desktop' | 'documents' | 'downloads' | 'applications' | 'volume' | string;
}

export interface FilesDiskInfo {
  name: string;
  mountPath: string;
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
}

export interface FilesSshLocation {
  id: string;
  label: string;
  authority: string;
  rootPath: string;
  remoteHome: string;
  connected: boolean;
  totalBytes?: number | null;
  availableBytes?: number | null;
  usedBytes?: number | null;
}

export interface FilesPreview {
  kind: 'text' | 'image' | 'directory' | 'binary' | 'too_large' | string;
  text?: string | null;
  truncated: boolean;
  dataUrl?: string | null;
  childCount?: number | null;
  lineCount?: number | null;
  mimeType?: string | null;
}

export type FilesViewMode = 'columns' | 'list' | 'grid';

export type FilesSortKey = 'name' | 'modified' | 'size' | 'kind';

export type FilesSortDir = 'asc' | 'desc';

export type FilesSmartFolderKind = 'recent' | 'images' | 'large';

export type FilesSearchScope = 'folder' | 'mac' | 'content';

export interface FilesFavorite {
  path: string;
  label: string;
}

export interface FilesClipboard {
  mode: 'copy' | 'cut';
  paths: string[];
}

export interface FilesTab {
  id: string;
  /** Root anchor for Miller columns (usually the sidebar location or home). */
  rootPath: string;
  /** Currently active directory displayed in list/grid or rightmost open Miller column. */
  currentPath: string;
  /** Currently selected file or folder path (shown in Preview pane). */
  selectedPath: string | null;
  /** Navigation history stack of directory paths. */
  history: string[];
  historyIndex: number;
}

export interface FilesContextMenuState {
  x: number;
  y: number;
  entry: FilesEntry | null;
  targetDir: string;
}
