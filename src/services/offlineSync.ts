import { DBSchema, IDBPDatabase, openDB } from 'idb';

export type SyncMutationType =
  | 'complete_set'
  | 'complete_offline_set'
  | 'update_rest'
  | 'finish_session'
  | 'finish_offline_session'
  | 'upsert_exercise'
  | 'delete_exercise'
  | 'update_day'
  | 'update_preferences';

export interface PendingMutation {
  id: string;
  userId?: string;
  idempotencyKey: string;
  type: SyncMutationType;
  payload: Record<string, unknown>;
  createdAt: number;
  retryCount: number;
  lastError?: string;
}

export interface OfflineSessionMapping {
  id: string;
  localSessionId: string;
  userId: string;
  workoutDayId: string;
  dbSessionId: string;
  fullSession: unknown;
  status: 'syncing' | 'synced';
  updatedAt: number;
}

interface FitTrackOfflineDB extends DBSchema {
  pending_mutations: {
    key: string;
    value: PendingMutation;
    indexes: { 'by-createdAt': number; 'by-idempotencyKey': string };
  };
  offline_snapshots: {
    key: string;
    value: { key: string; data: unknown; updatedAt: number };
  };
  offline_session_mappings: {
    key: string;
    value: OfflineSessionMapping;
    indexes: { 'by-userId': string };
  };
}

let dbPromise: Promise<IDBPDatabase<FitTrackOfflineDB>> | null = null;

function getDb(): Promise<IDBPDatabase<FitTrackOfflineDB>> {
  if (!dbPromise) {
    dbPromise = openDB<FitTrackOfflineDB>('fittrack_offline_v1', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('pending_mutations')) {
          const store = db.createObjectStore('pending_mutations', { keyPath: 'id' });
          store.createIndex('by-createdAt', 'createdAt');
          store.createIndex('by-idempotencyKey', 'idempotencyKey', { unique: true });
        }
        if (!db.objectStoreNames.contains('offline_snapshots')) {
          db.createObjectStore('offline_snapshots', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('offline_session_mappings')) {
          const mappingStore = db.createObjectStore('offline_session_mappings', {
            keyPath: 'id',
          });
          mappingStore.createIndex('by-userId', 'userId');
        }
      },
    });
  }
  return dbPromise;
}

export async function enqueuePendingMutation(
  type: SyncMutationType,
  idempotencyKey: string,
  payload: Record<string, unknown>,
  userId?: string,
  options?: { replaceExisting?: boolean }
): Promise<PendingMutation | null> {
  if (typeof indexedDB === 'undefined') return null;

  const scopedKey = userId ? `${userId}:${idempotencyKey}` : idempotencyKey;
  const db = await getDb();
  const existing = await db.getFromIndex(
    'pending_mutations',
    'by-idempotencyKey',
    scopedKey
  );
  if (existing) {
    if (options?.replaceExisting) {
      const updated: PendingMutation = {
        ...existing,
        payload,
        createdAt: Date.now(),
        lastError: undefined,
      };
      await db.put('pending_mutations', updated);
      return updated;
    }
    // Prevent duplicate records in offline queue
    return existing;
  }

  const record: PendingMutation = {
    id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId,
    idempotencyKey: scopedKey,
    type,
    payload,
    createdAt: Date.now(),
    retryCount: 0,
  };
  await db.put('pending_mutations', record);
  return record;
}

export async function getPendingMutations(userId?: string): Promise<PendingMutation[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await getDb();
  const all = await db.getAllFromIndex('pending_mutations', 'by-createdAt');
  if (!userId) return all;
  return all.filter((m) => !m.userId || m.userId === userId);
}

export async function saveOfflineSnapshot(key: string, data: unknown): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await getDb();
  await db.put('offline_snapshots', { key, data, updatedAt: Date.now() });
}

export async function loadOfflineSnapshot<T>(key: string): Promise<T | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await getDb();
  const row = await db.get('offline_snapshots', key);
  return row ? (row.data as T) : null;
}

function scopedSessionMappingId(userId: string, localSessionId: string): string {
  return `${userId}:${localSessionId}`;
}

export async function saveOfflineSessionMapping(params: {
  userId: string;
  localSessionId: string;
  workoutDayId: string;
  dbSessionId: string;
  fullSession: unknown;
  status?: 'syncing' | 'synced';
}): Promise<OfflineSessionMapping | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await getDb();
  const record: OfflineSessionMapping = {
    id: scopedSessionMappingId(params.userId, params.localSessionId),
    localSessionId: params.localSessionId,
    userId: params.userId,
    workoutDayId: params.workoutDayId,
    dbSessionId: params.dbSessionId,
    fullSession: params.fullSession,
    status: params.status ?? 'syncing',
    updatedAt: Date.now(),
  };
  await db.put('offline_session_mappings', record);
  return record;
}

export async function getOfflineSessionMapping(
  userId: string,
  localSessionId: string
): Promise<OfflineSessionMapping | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await getDb();
  const row = await db.get(
    'offline_session_mappings',
    scopedSessionMappingId(userId, localSessionId)
  );
  if (!row || row.userId !== userId) return null;
  return row;
}

export async function deleteOfflineSessionMappingIfUnused(
  userId: string,
  localSessionId: string,
  excludeMutationId?: string
): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  const pending = await getPendingMutations(userId);
  const stillReferenced = pending.some(
    (m) => m.id !== excludeMutationId && m.payload?.localSessionId === localSessionId
  );
  if (stillReferenced) return false;

  const db = await getDb();
  await db.delete(
    'offline_session_mappings',
    scopedSessionMappingId(userId, localSessionId)
  );
  return true;
}

export interface SyncProcessor {
  (mutation: PendingMutation): Promise<void>;
}

export interface SyncRunResult {
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
}

/**
 * Replays pending IndexedDB mutations in FIFO order.
 * Never silently discards unsynced workout data: failed items stay queued with retryCount/lastError.
 */
export async function syncPendingMutations(
  processor: SyncProcessor,
  userId?: string
): Promise<SyncRunResult> {
  if (typeof indexedDB === 'undefined') {
    return { syncedCount: 0, failedCount: 0, remainingCount: 0 };
  }

  const db = await getDb();
  const allPending = await db.getAllFromIndex('pending_mutations', 'by-createdAt');
  const pending = userId
    ? allPending.filter((m) => !m.userId || m.userId === userId)
    : allPending;
  let syncedCount = 0;
  let failedCount = 0;
  const failedOfflineSessions = new Set<string>();

  for (const item of pending) {
    const localSessionId =
      typeof item.payload?.localSessionId === 'string'
        ? item.payload.localSessionId
        : null;

    // Preserve ordering of dependent operations: do not finish an offline session
    // if an earlier set for that same localSessionId failed to sync.
    if (
      item.type === 'finish_offline_session' &&
      localSessionId &&
      failedOfflineSessions.has(localSessionId)
    ) {
      continue;
    }

    try {
      await processor(item);
      await db.delete('pending_mutations', item.id);
      syncedCount += 1;
    } catch (err) {
      failedCount += 1;
      if (item.type === 'complete_offline_set' && localSessionId) {
        failedOfflineSessions.add(localSessionId);
      }
      await db.put('pending_mutations', {
        ...item,
        retryCount: item.retryCount + 1,
        lastError: err instanceof Error ? err.message : 'Sync failed',
      });
    }
  }

  const remainingAll = await db.getAllFromIndex('pending_mutations', 'by-createdAt');
  const remaining = userId
    ? remainingAll.filter((m) => !m.userId || m.userId === userId).length
    : remainingAll.length;
  return { syncedCount, failedCount, remainingCount: remaining };
}

