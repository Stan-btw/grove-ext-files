import { convertFileSrc as tauriConvertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen as tauriListen, type Event, type UnlistenFn } from '@tauri-apps/api/event';

const REMOTE_TOKEN_STORAGE_KEY = 'grove:remote:token';
let inMemoryToken: string | null = null;

export interface RemoteShareInfo {
  active: boolean;
  port: number | null;
  mode: string;
  url: string | null;
  bonjourUrl: string | null;
  qrSvg: string | null;
  allowedModes: string[];
}

export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function setRemoteToken(token: string | null): void {
  inMemoryToken = token;
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (token) {
      sessionStorage.setItem(REMOTE_TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(REMOTE_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function getRemoteToken(): string | null {
  if (typeof window !== 'undefined') {
    try {
      const fromQuery = new URLSearchParams(window.location.search).get('token');
      if (fromQuery) {
        setRemoteToken(fromQuery);
        return fromQuery;
      }
    } catch {
      // Ignore invalid location
    }
  }
  if (inMemoryToken) return inMemoryToken;
  if (typeof sessionStorage !== 'undefined') {
    try {
      return sessionStorage.getItem(REMOTE_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }
  return null;
}

export async function invokeCommand<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (isTauriEnv()) {
    return invoke<T>(cmd, args);
  }

  const token = getRemoteToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/invoke', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify({ cmd, args: args ?? {} }),
  });

  const payload = (await res.json().catch(() => null)) as {
    ok?: boolean;
    data?: T;
    error?: string;
  } | null;

  if (!res.ok || !payload?.ok) {
    throw new Error(payload?.error || `Remote invoke '${cmd}' failed (${res.status})`);
  }

  return payload.data as T;
}

export function buildRemoteHomelabMediaUrl(filePath: string, asDownload = false): string {
  const params = new URLSearchParams();
  params.set('path', filePath);
  if (asDownload) {
    params.set('download', '1');
  }
  const remoteToken = getRemoteToken();
  if (remoteToken) {
    params.set('token', remoteToken);
  }
  return `/api/homelab/media?${params.toString()}`;
}

export function buildRemoteHomelabThumbUrl(
  filePath: string,
  version?: string,
  maxWidth = 480
): string {
  const params = new URLSearchParams();
  params.set('path', filePath);
  if (version) {
    params.set('v', version);
  }
  if (maxWidth > 0) {
    params.set('w', String(maxWidth));
  }
  const remoteToken = getRemoteToken();
  if (remoteToken) {
    params.set('token', remoteToken);
  }
  return `/api/homelab/thumb?${params.toString()}`;
}

export function convertLocalFileSrc(filePath: string): string {
  if (!filePath) return '';
  if (
    filePath.startsWith('http://') ||
    filePath.startsWith('https://') ||
    filePath.startsWith('data:') ||
    filePath.startsWith('blob:') ||
    filePath.startsWith('/api/asset')
  ) {
    return filePath;
  }
  const qIndex = filePath.indexOf('?');
  const rawPath = qIndex >= 0 ? filePath.slice(0, qIndex) : filePath;
  const querySuffix = qIndex >= 0 ? filePath.slice(qIndex + 1) : '';
  if (isTauriEnv()) {
    const converted = tauriConvertFileSrc(rawPath);
    if (!querySuffix) return converted;
    return converted.includes('?') ? `${converted}&${querySuffix}` : `${converted}?${querySuffix}`;
  }
  const params = new URLSearchParams();
  params.set('path', rawPath);
  const remoteToken = getRemoteToken();
  if (remoteToken) {
    params.set('token', remoteToken);
  }
  const base = `/api/asset?${params.toString()}`;
  return querySuffix ? `${base}&${querySuffix}` : base;
}

type RemoteEventHandler = (payload: unknown) => void;
const remoteEventSubscribers = new Map<string, Set<RemoteEventHandler>>();
let sharedEventSource: EventSource | null = null;

function ensureRemoteEventSource(): void {
  if (sharedEventSource || typeof EventSource === 'undefined') return;
  const params = new URLSearchParams();
  const remoteToken = getRemoteToken();
  if (remoteToken) {
    params.set('token', remoteToken);
  }
  const url = params.toString() ? `/api/events?${params.toString()}` : '/api/events';
  const es = new EventSource(url, { withCredentials: true });
  es.onmessage = (msg) => {
    try {
      const parsed = JSON.parse(msg.data) as { event?: string; payload?: unknown };
      if (!parsed?.event) return;
      const listeners = remoteEventSubscribers.get(parsed.event);
      if (!listeners) return;
      listeners.forEach((cb) => cb(parsed.payload));
    } catch {
      // Ignore malformed SSE event frames
    }
  };
  sharedEventSource = es;
}

function maybeCloseRemoteEventSource(): void {
  if (remoteEventSubscribers.size > 0 || !sharedEventSource) return;
  sharedEventSource.close();
  sharedEventSource = null;
}

export function dispatchRemoteEventForTest(eventName: string, payload: unknown): void {
  remoteEventSubscribers.get(eventName)?.forEach((cb) => cb(payload));
}

export function safeListen<T = unknown>(
  event: string,
  handler: (ev: Event<T>) => void
): Promise<UnlistenFn> {
  if (isTauriEnv()) {
    return tauriListen<T>(event, handler);
  }
  let set = remoteEventSubscribers.get(event);
  if (!set) {
    set = new Set();
    remoteEventSubscribers.set(event, set);
  }
  const wrapped: RemoteEventHandler = (payload) => {
    handler({ event, id: 0, payload: payload as T });
  };
  set.add(wrapped);
  ensureRemoteEventSource();

  return Promise.resolve(() => {
    const current = remoteEventSubscribers.get(event);
    current?.delete(wrapped);
    if (current && current.size === 0) {
      remoteEventSubscribers.delete(event);
    }
    maybeCloseRemoteEventSource();
  });
}
