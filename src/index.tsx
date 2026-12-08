import React from 'react';
import { defineExtension, type GroveExtensionModule } from '@grove/sdk';
import { FilesView } from './files/FilesView';
import { FilesWindowView } from './files/FilesWindowView';
import { filesTools } from './files/agent';

const ext: GroveExtensionModule & Record<string, unknown> = {
  id: 'files',
  DashboardView: () => <FilesView />,
  windows: {
    files: () => <FilesWindowView />,
  },
  tools: filesTools,
};

export default defineExtension(ext);
