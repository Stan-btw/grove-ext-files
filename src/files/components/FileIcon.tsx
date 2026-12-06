import React, { useEffect, useState } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import {
  AppWindow,
  Archive,
  File,
  FileCode2,
  FileImage,
  FileMusic,
  FileSpreadsheet,
  FileText,
  FileVideo,
} from 'lucide-react';
import type { FilesEntry } from '../model/types';

interface FileIconProps {
  entry: Pick<FilesEntry, 'kind' | 'isDirectory' | 'extension'> & {
    path?: string;
    name?: string;
    thumbnailUrl?: string | null;
  };
  isOpen?: boolean;
  size?: number;
  className?: string;
}

const IN_TAURI = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const WEB_IMAGE_EXTS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'bmp',
  'ico',
  'avif',
]);

// Module-level cache + bounded concurrency queue for native macOS .app icons
const appIconCache = new Map<string, string | null>();
const pendingAppIcons = new Map<string, Promise<string | null>>();
const MAX_CONCURRENT_ICON_FETCHES = 6;
let activeIconFetches = 0;
const iconQueue: Array<() => void> = [];

function enqueueIconFetch<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeIconFetches += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeIconFetches -= 1;
          const next = iconQueue.shift();
          if (next) next();
        });
    };
    if (activeIconFetches < MAX_CONCURRENT_ICON_FETCHES) {
      run();
    } else {
      iconQueue.push(run);
    }
  });
}

function fetchAppIcon(path: string): Promise<string | null> {
  if (appIconCache.has(path)) {
    return Promise.resolve(appIconCache.get(path) ?? null);
  }
  const existing = pendingAppIcons.get(path);
  if (existing) return existing;

  if (typeof window === 'undefined' || !window.grove?.getFileIcon) {
    return Promise.resolve(null);
  }

  const promise = enqueueIconFetch(() => window.grove.getFileIcon(path))
    .then((dataUrl: any) => {
      const value: string | null = typeof dataUrl === 'string' && dataUrl ? dataUrl : null;
      appIconCache.set(path, value);
      pendingAppIcons.delete(path);
      return value;
    })
    .catch(() => {
      appIconCache.set(path, null);
      pendingAppIcons.delete(path);
      return null;
    });

  pendingAppIcons.set(path, promise);
  return promise;
}

function MacFolderSvg({ size, isOpen }: { size: number; isOpen: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 54"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)]"
      aria-hidden="true"
    >
      <path
        d="M4 10C4 6.68629 6.68629 4 10 4H22.8C24.5 4 26.1 4.72 27.22 6L29.6 8.6C30.35 9.43 31.42 9.9 32.54 9.9H54C57.3137 9.9 60 12.5863 60 15.9V44C60 47.3137 57.3137 50 54 50H10C6.68629 50 4 47.3137 4 44V10Z"
        fill="#4A9EF5"
      />
      <path
        d={
          isOpen
            ? 'M4 17C4 14.2386 6.23858 12 9 12H55C57.7614 12 60 14.2386 60 17V44C60 47.3137 57.3137 50 54 50H10C6.68629 50 4 47.3137 4 44V17Z'
            : 'M4 15C4 12.7909 5.79086 11 8 11H56C58.2091 11 60 12.7909 60 15V44C60 47.3137 57.3137 50 54 50H10C6.68629 50 4 47.3137 4 44V15Z'
        }
        fill="#62B0FF"
      />
      <path
        d="M8 12H56C57.6569 12 59 13.3431 59 15V16H5V15C5 13.3431 6.34315 12 8 12Z"
        fill="white"
        fillOpacity="0.18"
      />
    </svg>
  );
}

function AppBundleIcon({ path, name, size }: { path?: string; name?: string; size: number }) {
  const [src, setSrc] = useState<string | null>(() =>
    path && appIconCache.has(path) ? appIconCache.get(path) ?? null : null
  );

  useEffect(() => {
    if (!path) return;
    if (appIconCache.has(path)) {
      setSrc(appIconCache.get(path) ?? null);
      return;
    }
    let cancelled = false;
    void fetchAppIcon(path).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [path]);

  if (src) {
    return (
      <img
        src={src}
        alt={name ?? 'App'}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        style={{ width: size, height: size }}
        className="shrink-0 object-contain rounded-[20%] drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)]"
      />
    );
  }

  return <AppWindow size={size} className="shrink-0 text-foreground/80" />;
}

function ImageThumbnail({
  path,
  name,
  extension,
  thumbnailUrl,
  fallback,
  size,
  className,
}: {
  path?: string;
  name?: string;
  extension?: string | null;
  thumbnailUrl?: string | null;
  fallback: React.ReactNode;
  size: number;
  className: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [path, thumbnailUrl]);

  const ext = (extension ?? '').toLowerCase();
  const hasExplicitThumb = thumbnailUrl !== undefined;
  const isRemoteSsh = Boolean(path && path.startsWith('ssh://'));
  const resolvedSrc = hasExplicitThumb
    ? thumbnailUrl
    : IN_TAURI && path && !isRemoteSsh && WEB_IMAGE_EXTS.has(ext)
      ? convertFileSrc(path)
      : null;

  if (resolvedSrc && !failed) {
    const isLarge = size >= 36;
    return (
      <div
        style={{ width: size, height: size }}
        className={`shrink-0 overflow-hidden bg-background/50 border border-foreground/10 flex items-center justify-center ${
          isLarge ? 'rounded-lg shadow-xs' : 'rounded-[4px]'
        } ${className}`}
      >
        <img
          src={resolvedSrc}
          alt={name ?? ''}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return <>{fallback}</>;
}

export function FileIcon({ entry, isOpen = false, size = 15, className = '' }: FileIconProps) {
  if (entry.kind === 'app') {
    return <AppBundleIcon path={entry.path} name={entry.name} size={size} />;
  }
  if (entry.isDirectory) {
    return <MacFolderSvg size={size} isOpen={isOpen} />;
  }

  switch (entry.kind) {
    case 'image':
      return (
        <ImageThumbnail
          path={entry.path}
          name={entry.name}
          extension={entry.extension}
          thumbnailUrl={entry.thumbnailUrl}
          fallback={<FileImage size={size} className={`shrink-0 text-muted-foreground ${className}`} />}
          size={size}
          className={className}
        />
      );
    case 'code':
      return <FileCode2 size={size} className={`shrink-0 text-muted-foreground ${className}`} />;
    case 'text':
      if (entry.extension === 'csv' || entry.extension === 'tsv') {
        return (
          <FileSpreadsheet size={size} className={`shrink-0 text-muted-foreground ${className}`} />
        );
      }
      return <FileText size={size} className={`shrink-0 text-muted-foreground ${className}`} />;
    case 'pdf':
      return <FileText size={size} className={`shrink-0 text-foreground/80 ${className}`} />;
    case 'audio':
      if (entry.thumbnailUrl) {
        return (
          <ImageThumbnail
            path={entry.path}
            name={entry.name}
            thumbnailUrl={entry.thumbnailUrl}
            fallback={<FileMusic size={size} className={`shrink-0 text-muted-foreground ${className}`} />}
            size={size}
            className={className}
          />
        );
      }
      return <FileMusic size={size} className={`shrink-0 text-muted-foreground ${className}`} />;
    case 'video':
      if (entry.thumbnailUrl) {
        return (
          <ImageThumbnail
            path={entry.path}
            name={entry.name}
            thumbnailUrl={entry.thumbnailUrl}
            fallback={<FileVideo size={size} className={`shrink-0 text-muted-foreground ${className}`} />}
            size={size}
            className={className}
          />
        );
      }
      return <FileVideo size={size} className={`shrink-0 text-muted-foreground ${className}`} />;
    case 'archive':
      return <Archive size={size} className={`shrink-0 text-muted-foreground ${className}`} />;
    default:
      return <File size={size} className={`shrink-0 text-muted-foreground ${className}`} />;
  }
}
