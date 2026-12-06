import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FilesEntry, FileTag } from '../model/types';
import { normalizePath } from '../model/fileUtils';
import {
  isPresetTag,
  loadCustomTags,
  mergeSidebarTags,
  normalizeTagName,
  saveCustomTags,
  toggleTag,
} from '../model/tags';

interface UseFilesTagsParams {
  onPatchEntryTags: (entryPath: string, nextTags: FileTag[]) => void;
  onStatus: (msg: string) => void;
}

export function useFilesTags({ onPatchEntryTags, onStatus }: UseFilesTagsParams) {
  const [customTags, setCustomTags] = useState<FileTag[]>(() => loadCustomTags());
  const [discoveredTags, setDiscoveredTags] = useState<FileTag[]>([]);
  const [activeTag, setActiveTag] = useState<FileTag | null>(null);
  const [tagResults, setTagResults] = useState<FilesEntry[]>([]);
  const [tagLoading, setTagLoading] = useState(false);

  // Load any previously indexed custom tags from Rust backend on mount
  useEffect(() => {
    let cancelled = false;
    if (!window.grove?.files?.listKnownTags) return;
    void window.grove.files
      .listKnownTags()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setDiscoveredTags(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    saveCustomTags(customTags);
  }, [customTags]);

  const sidebarTags = useMemo(
    () => mergeSidebarTags(customTags, discoveredTags),
    [customTags, discoveredTags]
  );

  const loadTagResults = useCallback(
    async (tag: FileTag) => {
      if (!window.grove?.files?.searchByTag) {
        setTagResults([]);
        return;
      }
      setTagLoading(true);
      try {
        const list = await window.grove.files.searchByTag(tag.name);
        setTagResults(list);
      } catch (err) {
        onStatus(`Recherche par tag impossible : ${String(err)}`);
        setTagResults([]);
      } finally {
        setTagLoading(false);
      }
    },
    [onStatus]
  );

  const selectTag = useCallback(
    (tag: FileTag | null) => {
      setActiveTag(tag);
      if (tag) {
        void loadTagResults(tag);
      } else {
        setTagResults([]);
      }
    },
    [loadTagResults]
  );

  const setEntryTags = useCallback(
    async (entryPath: string, nextTags: FileTag[]) => {
      const normTarget = normalizePath(entryPath);
      // Optimistic local update
      onPatchEntryTags(normTarget, nextTags);
      setTagResults((prev) =>
        prev
          .map((item) =>
            normalizePath(item.path) === normTarget ? { ...item, tags: nextTags } : item
          )
          .filter((item) =>
            activeTag
              ? (item.tags ?? []).some(
                  (t) => t.name.toLowerCase() === activeTag.name.toLowerCase()
                )
              : true
          )
      );

      if (!window.grove?.files?.setTags) return;
      try {
        const saved = await window.grove.files.setTags(normTarget, nextTags);
        onPatchEntryTags(normTarget, saved);
        setDiscoveredTags((prev) => {
          const merged = [...prev];
          for (const tag of saved) {
            if (!merged.some((t) => t.name.toLowerCase() === tag.name.toLowerCase())) {
              merged.push(tag);
            }
          }
          return merged;
        });
      } catch (err) {
        onStatus(`Mise à jour des tags impossible : ${String(err)}`);
      }
    },
    [activeTag, onPatchEntryTags, onStatus]
  );

  const toggleEntryTag = useCallback(
    async (entry: FilesEntry, tag: FileTag) => {
      const nextTags = toggleTag(entry.tags, tag);
      await setEntryTags(entry.path, nextTags);
      const added = nextTags.length > (entry.tags?.length ?? 0);
      onStatus(
        added
          ? `Tag « ${tag.name} » ajouté à « ${entry.name} »`
          : `Tag « ${tag.name} » retiré de « ${entry.name} »`
      );
    },
    [setEntryTags, onStatus]
  );

  const createCustomTag = useCallback((tag: FileTag) => {
    const clean = normalizeTagName(tag.name);
    if (!clean || isPresetTag(clean)) return;
    setCustomTags((prev) => {
      if (prev.some((t) => t.name.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, { name: clean, color: tag.color }];
    });
  }, []);

  const deleteCustomTag = useCallback(
    (tagName: string) => {
      const lower = tagName.trim().toLowerCase();
      setCustomTags((prev) => prev.filter((t) => t.name.toLowerCase() !== lower));
      setDiscoveredTags((prev) => prev.filter((t) => t.name.toLowerCase() !== lower));
      setActiveTag((prev) => (prev && prev.name.toLowerCase() === lower ? null : prev));
    },
    []
  );

  return {
    sidebarTags,
    activeTag,
    tagResults,
    tagLoading,
    selectTag,
    refreshActiveTag: useCallback(() => {
      if (activeTag) void loadTagResults(activeTag);
    }, [activeTag, loadTagResults]),
    setEntryTags,
    toggleEntryTag,
    createCustomTag,
    deleteCustomTag,
  };
}
