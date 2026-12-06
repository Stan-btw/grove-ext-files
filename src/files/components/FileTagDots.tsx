import React from 'react';
import type { FileTag } from '../model/types';
import { getTagColorHex } from '../model/tags';

interface FileTagDotsProps {
  tags?: FileTag[];
  maxVisible?: number;
  size?: 'sm' | 'md';
  className?: string;
}

export function FileTagDots({
  tags,
  maxVisible = 3,
  size = 'sm',
  className = '',
}: FileTagDotsProps) {
  if (!tags || tags.length === 0) return null;

  const visible = tags.slice(0, maxVisible);
  const extra = tags.length - visible.length;
  const dotSize = size === 'md' ? 'h-2.5 w-2.5' : 'h-2 w-2';
  const title = tags.map((t) => t.name).join(', ');

  return (
    <span
      className={`inline-flex shrink-0 items-center -space-x-0.5 ${className}`}
      title={`Tags : ${title}`}
      aria-label={`Tags : ${title}`}
    >
      {visible.map((tag) => (
        <span
          key={tag.name}
          className={`${dotSize} rounded-full ring-1 ring-background/80`}
          style={{ backgroundColor: getTagColorHex(tag.color) }}
        />
      ))}
      {extra > 0 && (
        <span className="pl-1 text-[9.5px] leading-none text-muted-foreground">+{extra}</span>
      )}
    </span>
  );
}
