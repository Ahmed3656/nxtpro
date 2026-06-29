import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import * as SecureStore from 'expo-secure-store';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useThemeColor } from '@/hooks/useThemeColor';
import type { PostVisibility } from '@/types/post';

const QUEUE_STORAGE_KEY = 'post_upload_queue_v1';
const COMPLETED_ENTRY_TTL_MS = 18000;

export type UploadQueueResourceType = 'image' | 'video' | 'audio';
export type UploadQueueStatus = 'queued' | 'uploading' | 'finalizing' | 'completed' | 'failed';

export interface UploadQueueFile {
  id: string;
  uri: string;
  name: string;
  type: string;
  resourceType: UploadQueueResourceType;
  size?: number;
  file?: Blob;
}

export interface UploadQueueMusic {
  url?: string | null;
  title?: string | null;
  artist?: string | null;
  durationMs?: number | null;
  file?: UploadQueueFile;
}

export interface UploadQueuePostDraft {
  caption?: string;
  visibility?: PostVisibility;
  media: UploadQueueFile[];
  music?: UploadQueueMusic | null;
}

export interface UploadQueueEntry {
  id: string;
  status: UploadQueueStatus;
  draft: UploadQueuePostDraft;
  createdAt: string;
  updatedAt: string;
  uploadedMediaUrls: string[];
  progressTotal: number;
  progressDone: number;
  currentLabel?: string;
  error?: string;
  postId?: string;
}

interface UploadQueueContextValue {
  entries: UploadQueueEntry[];
  enqueuePostUpload: (draft: UploadQueuePostDraft) => string;
  retryUpload: (entryId: string) => void;
  dismissUpload: (entryId: string) => void;
}

const UploadQueueContext = createContext<UploadQueueContextValue | null>(null);

function createEntryId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function stripTransientFile(file: UploadQueueFile): UploadQueueFile {
  const { file: _file, ...safeFile } = file;
  return safeFile;
}

function stripTransientDraft(draft: UploadQueuePostDraft): UploadQueuePostDraft {
  return {
    ...draft,
    media: draft.media.map(stripTransientFile),
    music: draft.music
      ? {
          ...draft.music,
          file: draft.music.file ? stripTransientFile(draft.music.file) : undefined,
        }
      : draft.music,
  };
}

function stripTransientEntry(entry: UploadQueueEntry): UploadQueueEntry {
  return {
    ...entry,
    draft: stripTransientDraft(entry.draft),
  };
}

async function readStoredEntries(): Promise<UploadQueueEntry[]> {
  try {
    const raw =
      Platform.OS === 'web'
        ? typeof localStorage === 'undefined'
          ? null
          : localStorage.getItem(QUEUE_STORAGE_KEY)
        : await SecureStore.getItemAsync(QUEUE_STORAGE_KEY);

    if (!raw) return [];
    const parsed = JSON.parse(raw) as UploadQueueEntry[];
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((entry) => entry && typeof entry.id === 'string')
      .map((entry) =>
        entry.status === 'uploading' || entry.status === 'finalizing'
          ? { ...entry, status: 'queued' as const, currentLabel: 'Waiting to resume' }
          : entry,
      );
  } catch {
    return [];
  }
}

async function writeStoredEntries(entries: UploadQueueEntry[]): Promise<void> {
  const safeEntries = entries
    .filter((entry) => entry.status !== 'completed' || !entry.postId)
    .slice(-8)
    .map(stripTransientEntry);
  const payload = JSON.stringify(safeEntries);

  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(QUEUE_STORAGE_KEY, payload);
      }
      return;
    }

    await SecureStore.setItemAsync(QUEUE_STORAGE_KEY, payload);
  } catch {
    // Persistence is best-effort; the in-memory queue still protects navigation.
  }
}

export function UploadQueueProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { token } = useAuth();
  const toast = useToast();
  const [entries, setEntries] = useState<UploadQueueEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const processingRef = useRef(false);
  const completionTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const destructive = useThemeColor({}, 'destructive');
  const success = useThemeColor({}, 'success');

  useEffect(() => {
    let mounted = true;
    const completionTimers = completionTimersRef.current;

    void readStoredEntries().then((stored) => {
      if (!mounted) return;
      setEntries(stored);
      setHydrated(true);
    });

    return () => {
      mounted = false;
      Object.values(completionTimers).forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void writeStoredEntries(entries);
  }, [entries, hydrated]);

  const patchEntry = useCallback((entryId: string, patch: Partial<UploadQueueEntry>) => {
    setEntries((prev) =>
      prev.map((entry) =>
        entry.id === entryId
          ? {
              ...entry,
              ...patch,
              updatedAt: new Date().toISOString(),
            }
          : entry,
      ),
    );
  }, []);

  const dismissUpload = useCallback((entryId: string) => {
    const timer = completionTimersRef.current[entryId];
    if (timer) {
      clearTimeout(timer);
      delete completionTimersRef.current[entryId];
    }
    setEntries((prev) => prev.filter((entry) => entry.id !== entryId));
  }, []);

  const retryUpload = useCallback((entryId: string) => {
    patchEntry(entryId, {
      status: 'queued',
      error: undefined,
      uploadedMediaUrls: [],
      progressDone: 0,
      currentLabel: 'Waiting to retry',
    });
  }, [patchEntry]);

  const enqueuePostUpload = useCallback(
    (draft: UploadQueuePostDraft) => {
      const now = new Date().toISOString();
      const musicUploadCount = draft.music?.file ? 1 : 0;
      const entry: UploadQueueEntry = {
        id: createEntryId(),
        status: 'queued',
        draft,
        createdAt: now,
        updatedAt: now,
        uploadedMediaUrls: [],
        progressTotal: draft.media.length + musicUploadCount,
        progressDone: 0,
        currentLabel: 'Waiting to upload',
      };

      setEntries((prev) => [entry, ...prev]);
      toast.info('Your post is queued. Upload will continue while the app stays open.', 'Upload queued');
      return entry.id;
    },
    [toast],
  );

  const processQueue = useCallback(async () => {
    if (!hydrated || processingRef.current || !token) return;

    const next = entries.find((entry) => entry.status === 'queued');
    if (!next) return;

    processingRef.current = true;
    const uploadedMediaUrls: string[] = [];

    try {
      patchEntry(next.id, {
        status: 'uploading',
        error: undefined,
        progressDone: 0,
        currentLabel: 'Uploading media',
      });

      for (const [index, file] of next.draft.media.entries()) {
        patchEntry(next.id, {
          currentLabel: `Uploading ${file.resourceType} ${index + 1}/${next.draft.media.length}`,
          progressDone: index,
        });
        const result = await api.media.upload(token, file, { resourceType: file.resourceType });
        uploadedMediaUrls.push(result.url);
        patchEntry(next.id, {
          uploadedMediaUrls: [...uploadedMediaUrls],
          progressDone: index + 1,
        });
      }

      let musicUrl = next.draft.music?.url?.trim() || undefined;
      if (next.draft.music?.file) {
        patchEntry(next.id, {
          currentLabel: 'Uploading music',
          progressDone: uploadedMediaUrls.length,
        });
        const result = await api.media.upload(token, next.draft.music.file, { resourceType: 'audio' });
        musicUrl = result.url;
        patchEntry(next.id, {
          progressDone: uploadedMediaUrls.length + 1,
        });
      }

      patchEntry(next.id, {
        status: 'finalizing',
        currentLabel: 'Creating post',
      });

      const post = await api.posts.create(token, {
        caption: next.draft.caption,
        visibility: next.draft.visibility,
        mediaUrls: uploadedMediaUrls.length > 0 ? uploadedMediaUrls : undefined,
        musicUrl,
        musicTitle: next.draft.music?.title ?? undefined,
        musicArtist: next.draft.music?.artist ?? undefined,
        musicDurationMs: next.draft.music?.durationMs ?? undefined,
      });

      patchEntry(next.id, {
        status: 'completed',
        postId: post.id,
        currentLabel: 'Post created',
      });
      toast.success('Your post finished uploading and is now live.', 'Post created');

      completionTimersRef.current[next.id] = setTimeout(() => {
        dismissUpload(next.id);
      }, COMPLETED_ENTRY_TTL_MS);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upload failed';
      patchEntry(next.id, {
        status: 'failed',
        error: message,
        currentLabel: 'Upload failed',
      });
      toast.error(message, 'Upload failed');
    } finally {
      processingRef.current = false;
    }
  }, [dismissUpload, entries, hydrated, patchEntry, toast, token]);

  useEffect(() => {
    void processQueue();
  }, [processQueue]);

  const value = useMemo<UploadQueueContextValue>(
    () => ({
      entries,
      enqueuePostUpload,
      retryUpload,
      dismissUpload,
    }),
    [dismissUpload, enqueuePostUpload, entries, retryUpload],
  );

  const activeEntry = entries.find((entry) =>
    ['queued', 'uploading', 'finalizing', 'failed', 'completed'].includes(entry.status),
  );

  return (
    <UploadQueueContext.Provider value={value}>
      {children}
      {activeEntry ? (
        <View pointerEvents="box-none" style={styles.bannerHost}>
          <View style={[styles.banner, { backgroundColor: card, borderColor: border }]}>
            <View style={[styles.statusIcon, { backgroundColor: `${brand}18` }]}>
              {activeEntry.status === 'failed' ? (
                <Ionicons name="alert-circle" size={20} color={destructive} />
              ) : activeEntry.status === 'completed' ? (
                <Ionicons name="checkmark-circle" size={20} color={success} />
              ) : (
                <ActivityIndicator size="small" color={brand} />
              )}
            </View>
            <View style={styles.bannerTextWrap}>
              <Text style={[styles.bannerTitle, { color: cardForeground }]} numberOfLines={1}>
                {activeEntry.currentLabel ?? 'Uploading post'}
              </Text>
              <Text style={[styles.bannerSubtitle, { color: mutedForeground }]} numberOfLines={1}>
                {activeEntry.status === 'failed'
                  ? activeEntry.error
                  : activeEntry.progressTotal > 0
                    ? `${Math.min(activeEntry.progressDone, activeEntry.progressTotal)}/${activeEntry.progressTotal} files`
                    : activeEntry.status === 'completed'
                      ? 'Ready to view'
                      : 'Text post'}
              </Text>
            </View>
            {activeEntry.status === 'failed' ? (
              <TouchableOpacity style={styles.bannerAction} onPress={() => retryUpload(activeEntry.id)}>
                <Text style={[styles.bannerActionText, { color: brand }]}>Retry</Text>
              </TouchableOpacity>
            ) : activeEntry.status === 'completed' && activeEntry.postId ? (
              <TouchableOpacity
                style={styles.bannerAction}
                onPress={() => {
                  router.push(`/post/${activeEntry.postId}`);
                  dismissUpload(activeEntry.id);
                }}
              >
                <Text style={[styles.bannerActionText, { color: brand }]}>Open</Text>
              </TouchableOpacity>
            ) : null}
            {activeEntry.status === 'failed' ? (
              <TouchableOpacity style={styles.iconAction} onPress={() => dismissUpload(activeEntry.id)}>
                <Ionicons name="close" size={18} color={mutedForeground} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : null}
    </UploadQueueContext.Provider>
  );
}

export function useUploadQueue(): UploadQueueContextValue {
  const context = useContext(UploadQueueContext);
  if (!context) {
    throw new Error('useUploadQueue must be used within UploadQueueProvider');
  }
  return context;
}

const styles = StyleSheet.create({
  bannerHost: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 88,
    zIndex: 9998,
  },
  banner: {
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  statusIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  bannerSubtitle: {
    marginTop: 2,
    fontSize: 12,
  },
  bannerAction: {
    minHeight: 34,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerActionText: {
    fontSize: 13,
    fontWeight: '800',
  },
  iconAction: {
    width: 30,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
