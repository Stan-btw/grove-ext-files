import { useCallback, useEffect, useState } from 'react';
import type { FilesEntry, FilesSearchScope, FilesSmartFolderKind } from '../model/types';
import { baseName } from '../model/fileUtils';

interface UseFilesSmartSearchParams {
  searchQuery: string;
  onStatus: (msg: string) => void;
}

function guessKindFromName(name: string, isDir: boolean): string {
  if (isDir) return 'folder';
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'heic'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg'].includes(ext)) return 'audio';
  if (['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(ext)) return 'video';
  if (ext === 'pdf') return 'pdf';
  if (['zip', 'tar', 'gz', 'tgz', '7z', 'rar', 'dmg'].includes(ext)) return 'archive';
  if (['ts', 'tsx', 'js', 'jsx', 'rs', 'py', 'go', 'json', 'html', 'css', 'yaml', 'yml', 'toml'].includes(ext)) return 'code';
  if (['md', 'txt', 'csv', 'tsv', 'log'].includes(ext)) return 'text';
  return 'file';
}

export function useFilesSmartSearch({ searchQuery, onStatus }: UseFilesSmartSearchParams) {
  const [activeSmartFolder, setActiveSmartFolder] = useState<FilesSmartFolderKind | null>(null);
  const [smartResults, setSmartResults] = useState<FilesEntry[]>([]);
  const [smartLoading, setSmartLoading] = useState(false);

  const [searchScope, setSearchScope] = useState<FilesSearchScope>('folder');
  const [globalSearchResults, setGlobalSearchResults] = useState<FilesEntry[]>([]);
  const [globalSearchLoading, setGlobalSearchLoading] = useState(false);

  const selectSmartFolder = useCallback(
    async (kind: FilesSmartFolderKind | null) => {
      setActiveSmartFolder(kind);
      if (!kind) {
        setSmartResults([]);
        return;
      }
      if (!window.grove?.files?.smartQuery) {
        setSmartResults([]);
        return;
      }
      setSmartLoading(true);
      try {
        const list = await window.grove.files.smartQuery(kind);
        setSmartResults(list);
      } catch (err) {
        onStatus(`Dossier intelligent indisponible : ${String(err)}`);
        setSmartResults([]);
      } finally {
        setSmartLoading(false);
      }
    },
    [onStatus]
  );

  // Debounced Mac-wide Spotlight or content search when searchScope !== 'folder'
  useEffect(() => {
    if (searchScope === 'folder') {
      setGlobalSearchResults([]);
      setGlobalSearchLoading(false);
      return;
    }
    const q = searchQuery.trim();
    if (q.length < 2) {
      setGlobalSearchResults([]);
      setGlobalSearchLoading(false);
      return;
    }

    let cancelled = false;
    setGlobalSearchLoading(true);
    const timer = window.setTimeout(() => {
      const runner =
        searchScope === 'mac'
          ? window.grove?.searchFiles?.(q)
          : window.grove?.findContent?.(q);

      if (!runner) {
        if (!cancelled) {
          setGlobalSearchResults([]);
          setGlobalSearchLoading(false);
        }
        return;
      }

      void runner
        .then((raw) => {
          if (cancelled) return;
          const entries: FilesEntry[] = (raw ?? []).slice(0, 120).map((item) => {
            const name = item.name || baseName(item.path);
            const dot = name.lastIndexOf('.');
            const ext = dot > 0 ? name.slice(dot + 1) : null;
            return {
              name,
              path: item.path,
              isDirectory: false,
              isSymlink: false,
              isHidden: name.startsWith('.'),
              size: 0,
              modifiedMs: null,
              createdMs: null,
              extension: ext,
              kind: guessKindFromName(name, false),
              readonly: false,
              tags: [],
            };
          });
          setGlobalSearchResults(entries);
        })
        .catch(() => {
          if (!cancelled) setGlobalSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setGlobalSearchLoading(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchScope, searchQuery]);

  const isGlobalSearchActive = searchScope !== 'folder' && searchQuery.trim().length >= 2;

  return {
    activeSmartFolder,
    smartResults,
    smartLoading,
    selectSmartFolder,
    searchScope,
    setSearchScope,
    globalSearchResults,
    globalSearchLoading,
    isGlobalSearchActive,
  };
}
