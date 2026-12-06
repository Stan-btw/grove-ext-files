import React from 'react';
import { useApplyTheme } from '../ui/useApplyTheme';
import { FilesView } from './FilesView';

export function FilesWindowView() {
  useApplyTheme();

  const initialPath =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('path') ?? undefined
      : undefined;

  return (
    <div className="grove-glass-window flex h-screen w-screen flex-col overflow-hidden rounded-[var(--radius-window,16px)] font-sans text-foreground select-none">
      <FilesView initialPath={initialPath} standalone />
    </div>
  );
}
