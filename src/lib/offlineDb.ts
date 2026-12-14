import type { SyncOperation } from '../types/wds';

const DB_NAME = 'wds_offline_db';
const DB_VERSION = 1;
const SNAPSHOT_STORE = 'snapshots';
const SYNC_QUEUE_STORE = 'syncQueue';

interface CachedSnapshotRecord {
  key: string; // `${tenantId}:${collection}`
  tenantId: string;
  collection: string;
  items: unknown[];
  updatedAt: number;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SNAPSHOT_STORE)) {
        const snapStore = database.createObjectStore(SNAPSHOT_STORE, { keyPath: 'key' });
        snapStore.createIndex('tenantId', 'tenantId', { unique: false });
      }
      if (!database.objectStoreNames.contains(SYNC_QUEUE_STORE)) {
        const queueStore = database.createObjectStore(SYNC_QUEUE_STORE, { keyPath: 'id' });
        queueStore.createIndex('tenantId', 'tenantId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Gagal membuka IndexedDB.'));
  });
}

export async function saveSnapshotCache<T>(
  tenantId: string,
  collectionName: string,
  items: T[]
): Promise<void> {
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(SNAPSHOT_STORE, 'readwrite');
      const store = tx.objectStore(SNAPSHOT_STORE);
      const record: CachedSnapshotRecord = {
        key: `${tenantId}:${collectionName}`,
        tenantId,
        collection: collectionName,
        items,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op in restricted browsing contexts
  }
}

export async function loadSnapshotCache<T>(
  tenantId: string,
  collectionName: string
): Promise<T[] | null> {
  try {
    const database = await openDatabase();
    return await new Promise<T[] | null>((resolve, reject) => {
      const tx = database.transaction(SNAPSHOT_STORE, 'readonly');
      const store = tx.objectStore(SNAPSHOT_STORE);
      const req = store.get(`${tenantId}:${collectionName}`);
      req.onsuccess = () => {
        const result = req.result as CachedSnapshotRecord | undefined;
        resolve(result ? (result.items as T[]) : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function enqueueSyncOperation(op: SyncOperation): Promise<void> {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = database.transaction(SYNC_QUEUE_STORE, 'readwrite');
    tx.objectStore(SYNC_QUEUE_STORE).put(op);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listSyncOperations(tenantId: string): Promise<SyncOperation[]> {
  try {
    const database = await openDatabase();
    return await new Promise<SyncOperation[]>((resolve, reject) => {
      const tx = database.transaction(SYNC_QUEUE_STORE, 'readonly');
      const index = tx.objectStore(SYNC_QUEUE_STORE).index('tenantId');
      const req = index.getAll(tenantId);
      req.onsuccess = () => {
        const rows = (req.result as SyncOperation[]) || [];
        rows.sort((a, b) => a.createdAt - b.createdAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removeSyncOperation(id: string): Promise<void> {
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(SYNC_QUEUE_STORE, 'readwrite');
      tx.objectStore(SYNC_QUEUE_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function clearTenantOfflineCache(tenantId: string): Promise<void> {
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction([SNAPSHOT_STORE, SYNC_QUEUE_STORE], 'readwrite');
      const snapIndex = tx.objectStore(SNAPSHOT_STORE).index('tenantId');
      const snapReq = snapIndex.getAllKeys(tenantId);
      snapReq.onsuccess = () => {
        for (const k of snapReq.result) {
          tx.objectStore(SNAPSHOT_STORE).delete(k);
        }
      };
      const queueIndex = tx.objectStore(SYNC_QUEUE_STORE).index('tenantId');
      const queueReq = queueIndex.getAllKeys(tenantId);
      queueReq.onsuccess = () => {
        for (const k of queueReq.result) {
          tx.objectStore(SYNC_QUEUE_STORE).delete(k);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}
