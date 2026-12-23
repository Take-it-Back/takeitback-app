/** Keeps a scan (photos plus the answers) on this device when the connection drops, so it can be sent again automatically. */

export type PendingScanMeta = {
  userId: string;
  kind: string;
  state: string;
  insured: string;
  paid: string;
  received: string;
  caseId: string | null;
  savedAt: number;
};

export type PendingScanFile = { name: string; type: string; blob: Blob };

export type PendingScan = PendingScanMeta & { files: PendingScanFile[] };

const DB_NAME = "takeitback-offline";
const STORE = "pending-scans";

/** True when a failure looks like a lost connection rather than a rejected request. */
export function isNetworkError(err: unknown, online = typeof navigator === "undefined" ? true : navigator.onLine): boolean {
  if (online === false) return true;
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /failed to fetch|networkerror|network error|load failed|offline|connection|timed? ?out|fetch failed/i.test(msg);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("indexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "userId" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexedDB open failed"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("indexedDB write failed"));
    tx.onabort = () => reject(tx.error ?? new Error("indexedDB aborted"));
  });
}

/** Saves or replaces the one pending scan for this person. Never throws: a full or blocked store just means no retry later. */
export async function savePendingScan(scan: PendingScan): Promise<boolean> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(scan);
    await txDone(tx);
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadPendingScan(userId: string): Promise<PendingScan | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(userId);
    const value = await new Promise<PendingScan | undefined>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result as PendingScan | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value ?? null;
  } catch {
    return null;
  }
}

export async function clearPendingScan(userId: string): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(userId);
    await txDone(tx);
    db.close();
  } catch {
    /* ignore */
  }
}

export function filesFromPending(scan: PendingScan): File[] {
  return scan.files.map((f) => new File([f.blob], f.name, { type: f.type }));
}

export function pendingFromFiles(meta: PendingScanMeta, files: File[]): PendingScan {
  return {
    ...meta,
    files: files.map((f) => ({ name: f.name, type: f.type, blob: f })),
  };
}
