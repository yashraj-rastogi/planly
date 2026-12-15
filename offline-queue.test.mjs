import test from "node:test";
import assert from "node:assert/strict";
import {
  clearAccountQueue,
  copyableDraft,
  enqueueMutation,
  listQueue,
  replayQueue,
} from "./lib/offline-queue.ts";

function memoryStorage() {
  const map = new Map();
  return {
    async all() {
      return [...map.values()].sort((a, b) => a.createdAt - b.createdAt);
    },
    async put(entry) {
      map.set(entry.id, entry);
    },
    async del(id) {
      map.delete(id);
    },
    async clearUser(uid) {
      if (!uid) {
        map.clear();
        return;
      }
      for (const [id, entry] of map.entries()) {
        if (entry.uid === uid) map.delete(id);
      }
    },
  };
}

test("offline queue scopes by uid/pair, rebases acknowledged edits, and clears on sign-out", async () => {
  const storage = memoryStorage();
  const a1 = await enqueueMutation(
    {
      uid: "u1",
      pairId: "p1",
      date: "2026-12-15",
      expectedRevision: 3,
      requestId: "req-1",
      action: "add",
      payload: {
        title: "Solve graphs",
        category: "DSA",
        priority: "high",
        titleVisible: true,
      },
      label: "Add: Solve graphs",
    },
    storage,
  );
  // Ensure deterministic ordering
  await storage.put({ ...a1, createdAt: 100 });
  const a2 = await enqueueMutation(
    {
      uid: "u1",
      pairId: "p1",
      date: "2026-12-15",
      expectedRevision: 3,
      requestId: "req-2",
      action: "tick",
      payload: { taskId: "t1", done: true },
      label: "Mark done: Existing",
    },
    storage,
  );
  await storage.put({ ...a2, createdAt: 200 });
  const other = await enqueueMutation(
    {
      uid: "u2",
      pairId: "p1",
      date: "2026-12-15",
      expectedRevision: 1,
      requestId: "req-u2",
      action: "add",
      payload: {
        title: "Other user",
        category: "Bank",
        priority: "medium",
        titleVisible: true,
      },
      label: "Add: Other user",
    },
    storage,
  );

  assert.equal((await listQueue("u1", "p1", storage)).length, 2);
  assert.equal((await listQueue("u2", "p1", storage)).length, 1);

  const seenRevisions = [];
  const res = await replayQueue({
    uid: "u1",
    pairId: "p1",
    today: "2026-12-15",
    storage,
    sendFn: async (entry) => {
      seenRevisions.push(entry.expectedRevision);
      return { ok: true, revision: entry.expectedRevision + 1 };
    },
  });

  assert.deepEqual(seenRevisions, [3, 4]);
  assert.equal(res.synced, 2);
  assert.equal(res.entries.length, 0);
  // Other user's entry stays untouched.
  assert.equal((await listQueue("u2", "p1", storage)).length, 1);

  await clearAccountQueue("u2", storage);
  assert.equal((await listQueue("u2", "p1", storage)).length, 0);
  assert.equal(other.uid, "u2");
});

test("offline queue handles revision conflicts and closed dates without backdating ticks", async () => {
  const storage = memoryStorage();
  const closedEdit = await enqueueMutation(
    {
      uid: "u1",
      pairId: "p1",
      date: "2026-12-14",
      expectedRevision: 2,
      requestId: "req-old-edit",
      action: "add",
      payload: {
        title: "Yesterday task",
        category: "DSA",
        priority: "medium",
        titleVisible: true,
      },
      label: "Add: Yesterday task",
    },
    storage,
  );
  await storage.put({ ...closedEdit, createdAt: 100 });

  const closedTick = await enqueueMutation(
    {
      uid: "u1",
      pairId: "p1",
      date: "2026-12-14",
      expectedRevision: 2,
      requestId: "req-old-tick",
      action: "tick",
      payload: { taskId: "old1", done: true },
      label: "Mark done: Old task",
    },
    storage,
  );
  await storage.put({ ...closedTick, createdAt: 150 });

  const todayConflict = await enqueueMutation(
    {
      uid: "u1",
      pairId: "p1",
      date: "2026-12-15",
      expectedRevision: 1,
      requestId: "req-conflict",
      action: "edit",
      payload: {
        taskId: "t1",
        title: "Updated offline",
        category: "DSA",
        priority: "high",
        titleVisible: false,
      },
      label: "Edit: Updated offline",
    },
    storage,
  );
  await storage.put({ ...todayConflict, createdAt: 200 });

  const todayFollowup = await enqueueMutation(
    {
      uid: "u1",
      pairId: "p1",
      date: "2026-12-15",
      expectedRevision: 1,
      requestId: "req-followup",
      action: "tick",
      payload: { taskId: "t1", done: true },
      label: "Mark done: t1",
    },
    storage,
  );
  await storage.put({ ...todayFollowup, createdAt: 300 });

  let calls = 0;
  const result = await replayQueue({
    uid: "u1",
    pairId: "p1",
    today: "2026-12-15",
    storage,
    sendFn: async () => {
      calls++;
      return {
        ok: false,
        status: 409,
        revision: 4,
        error: "Plan changed. Review the latest draft before retrying.",
      };
    },
  });

  // Closed-date items never hit the server; conflict stops follow-up on 2026-12-15.
  assert.equal(calls, 1);
  assert.equal(result.synced, 0);
  const byId = Object.fromEntries(result.entries.map((e) => [e.id, e]));
  assert.equal(byId[closedEdit.id].status, "closed");
  assert.deepEqual(copyableDraft(byId[closedEdit.id]), {
    title: "Yesterday task",
    category: "DSA",
    priority: "medium",
    titleVisible: true,
  });
  assert.equal(byId[closedTick.id].status, "pending");
  assert.equal(copyableDraft(byId[closedTick.id]), null);
  assert.equal(byId[todayConflict.id].status, "conflict");
  assert.equal(byId[todayConflict.id].serverRevision, 4);
  assert.equal(byId[todayFollowup.id].status, "pending");
});
