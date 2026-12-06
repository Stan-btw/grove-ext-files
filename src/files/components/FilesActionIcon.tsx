import React from 'react';
import {
  BookOpen,
  Captions,
  Code2,
  Disc3,
  ExternalLink,
  File,
  Folder,
  MessageSquare,
  Palette,
  Scissors,
  Share2,
  Sparkles,
  Table2,
  Terminal,
} from 'lucide-react';
import type { FileContextActionIcon } from '../../types';

interface FilesActionIconProps {
  icon?: FileContextActionIcon;
  size?: number;
  className?: string;
}

export function FilesActionIcon({ icon, size = 13, className = 'shrink-0' }: FilesActionIconProps) {
  switch (icon) {
    case 'canva':
      return <Palette size={size} className={className} />;
    case 'message':
      return <MessageSquare size={size} className={className} />;
    case 'thoughts':
      return <Sparkles size={size} className={className} />;
    case 'anansi':
      return <Code2 size={size} className={className} />;
    case 'sheets':
      return <Table2 size={size} className={className} />;
    case 'vault':
      return <BookOpen size={size} className={className} />;
    case 'records':
      return <Disc3 size={size} className={className} />;
    case 'terminal':
      return <Terminal size={size} className={className} />;
    case 'share':
      return <Share2 size={size} className={className} />;
    case 'folder':
      return <Folder size={size} className={className} />;
    case 'file':
      return <File size={size} className={className} />;
    case 'sparkle':
      return <Sparkles size={size} className={className} />;
    case 'transcript':
      return <Captions size={size} className={className} />;
    case 'cutout':
      return <Scissors size={size} className={className} />;
    default:
      return <ExternalLink size={size} className={className} />;
  }
}
