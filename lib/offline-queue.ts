export type QueuedAction = "add" | "edit" | "remove" | "tick";

export type QueueStatus = "pending" | "conflict" | "closed" | "failed";

export type QueueEntry = {
  id: string;
  uid: string;
  pairId: string;
  date: string;
  expectedRevision: number;
  requestId: string;
  action: QueuedAction;
  payload: Record<string, unknown>;
  label: string;
  status: QueueStatus;
  serverRevision?: number;
  error?: string;
  createdAt: number;
};

export type SendResult =
  | { ok: true; revision: number; ids?: string[] }
  | {
    ok: false;
    status: number;
    error: string;
    revision?: number;
    network?: boolean;
  };

export interface QueueStorage {
  all(): Promise<QueueEntry[]>;
  put(entry: QueueEntry): Promise<void>;
  del(id: string): Promise<void>;
  clearUser(uid?: string): Promise<void>;
}

const DB_NAME = process.env.NEXT_PUBLIC_PLANLY_V2==="on" ? "planlyyy-v2-"+process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID : "planlyyy-offline";
const DB_VERSION = 1;
const STORE = "queue";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("uid", "uid", { unique: false });
        store.createIndex("pairId", "pairId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open queue"));
  });
}

function txDone<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Queue request failed"));
  });
}

export const idbStorage: QueueStorage = {
  async all() {
    if (typeof indexedDB === "undefined") return [];
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, "readonly");
      const items = (await txDone(tx.objectStore(STORE).getAll())) as QueueEntry[];
      return items.sort((a, b) => a.createdAt - b.createdAt);
    } finally {
      db.close();
    }
  },
  async put(entry) {
    if (typeof indexedDB === "undefined") return;
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, "readwrite");
      await txDone(tx.objectStore(STORE).put(entry));
    } finally {
      db.close();
    }
  },
  async del(id) {
    if (typeof indexedDB === "undefined") return;
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, "readwrite");
      await txDone(tx.objectStore(STORE).delete(id));
    } finally {
      db.close();
    }
  },
  async clearUser(uid) {
    if (typeof indexedDB === "undefined") return;
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      if (!uid) {
        await txDone(store.clear());
        return;
      }
      const items = (await txDone(store.getAll())) as QueueEntry[];
      await Promise.all(
        items
          .filter((item) => item.uid === uid)
          .map((item) => txDone(store.delete(item.id))),
      );
    } finally {
      db.close();
    }
  },
};

export async function listQueue(
  uid: string,
  pairId: string,
  storage: QueueStorage = idbStorage,
): Promise<QueueEntry[]> {
  const items = await storage.all();
  return items
    .filter((item) => item.uid === uid && item.pairId === pairId)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function enqueueMutation(
  input: Omit<QueueEntry, "id" | "status" | "createdAt">,
  storage: QueueStorage = idbStorage,
): Promise<QueueEntry> {
  const entry: QueueEntry = {
    ...input,
    id: crypto.randomUUID(),
    status: "pending",
    createdAt: Date.now(),
  };
  await storage.put(entry);
  return entry;
}

export async function updateQueueEntry(
  entry: QueueEntry,
  patch: Partial<QueueEntry>,
  storage: QueueStorage = idbStorage,
): Promise<QueueEntry> {
  const next = { ...entry, ...patch };
  await storage.put(next);
  return next;
}

export async function removeQueueEntry(
  id: string,
  storage: QueueStorage = idbStorage,
): Promise<void> {
  await storage.del(id);
}

export async function clearAccountQueue(
  uid?: string,
  storage: QueueStorage = idbStorage,
): Promise<void> {
  await storage.clearUser(uid);
}

function isClosedDateMessage(message: string) {
  return (
    message.includes("Choose today or tomorrow") ||
    message.includes("Only today can be changed") ||
    message.includes("finalized")
  );
}

export async function replayQueue({
  uid,
  pairId,
  today,
  sendFn,
  storage = idbStorage,
  includeFailed = false,
}: {
  uid: string;
  pairId: string;
  today: string;
  sendFn: (entry: QueueEntry) => Promise<SendResult>;
  storage?: QueueStorage;
  includeFailed?: boolean;
}): Promise<{ synced: number; entries: QueueEntry[] }> {
  const entries = await listQueue(uid, pairId, storage);
  const blocked = new Set<string>();
  const acknowledgedRevision = new Map<string, number>();
  let synced = 0;

  for (const item of entries) {
    const actionable =
      item.status === "pending" || (includeFailed && item.status === "failed");
    if (!actionable) {
      if (item.status === "conflict" || item.status === "closed") {
        blocked.add(item.date);
      }
      continue;
    }
    if (blocked.has(item.date)) continue;

    // Never auto-replay or backdate edits/ticks onto dates that have rolled into the past.
    if (item.date < today) {
      await updateQueueEntry(
        item,
        {
          status: "closed",
          error:
            item.action === "tick"
              ? "Day closed before sync. Ticks cannot be backdated."
              : "Day closed before sync. Copy your text into today instead.",
        },
        storage,
      );
      blocked.add(item.date);
      continue;
    }

    const latestAck = acknowledgedRevision.get(item.date);
    const current: QueueEntry =
      latestAck !== undefined
        ? { ...item, expectedRevision: latestAck, status: "pending" }
        : { ...item, status: "pending" };

    const res = await sendFn(current);
    if (res.ok) {
      await removeQueueEntry(item.id, storage);
      acknowledgedRevision.set(item.date, res.revision);
      synced++;
      continue;
    }

    if (res.network || res.status >= 500) {
      await updateQueueEntry(
        current,
        {
          status: "failed",
          error: res.error || "Sync failed. Check your connection and retry.",
        },
        storage,
      );
      blocked.add(item.date);
      continue;
    }

    if (res.status === 409 && isClosedDateMessage(res.error)) {
      await updateQueueEntry(
        current,
        {
          status: "closed",
          error:
            item.action === "tick"
              ? "Day closed before sync. Ticks cannot be backdated."
              : res.error,
        },
        storage,
      );
      blocked.add(item.date);
      continue;
    }

    if (res.status === 409) {
      await updateQueueEntry(
        current,
        {
          status: "conflict",
          serverRevision: res.revision,
          error: res.error,
        },
        storage,
      );
      blocked.add(item.date);
      continue;
    }

    await updateQueueEntry(
      current,
      {
        status: "failed",
        error: res.error,
      },
      storage,
    );
    blocked.add(item.date);
  }

  return { synced, entries: await listQueue(uid, pairId, storage) };
}

export function copyableDraft(entry: QueueEntry) {
  if (entry.action !== "add" && entry.action !== "edit") return null;
  const title =
    typeof entry.payload.title === "string" ? entry.payload.title : "";
  if (!title) return null;
  return {
    title,
    category:
      typeof entry.payload.category === "string" ? entry.payload.category : "",
    priority:
      typeof entry.payload.priority === "string"
        ? entry.payload.priority
        : "medium",
    titleVisible:
      typeof entry.payload.titleVisible === "boolean"
        ? entry.payload.titleVisible
        : true,
  };
}
