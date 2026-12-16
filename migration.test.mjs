import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

test("staging import preserves private data, scores and retries without overwrites", async (t) => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
  const app = initializeApp({ projectId: "demo-planlyyy" });
  t.after(() => deleteApp(app));
  const db = getFirestore(app);
  for (const id of ["left", "right"])
    await db.doc("users/" + id).set({ pairId: "orig", timezone: "UTC" });
  await db
    .doc("pairs/orig")
    .set({ memberIds: ["left", "right"], state: "active" });
  const date = "2026-04-01",
    base = { ownerId: "left", date };
  const rows = {
    ["days/left_" + date]: {
      ...base,
      revision: 7,
      originalIds: ["task"],
      committedAt: 1,
      doneCount: 1,
      totalCount: 1,
    },
    ["commitments/left_" + date]: {
      ...base,
      originals: [{ id: "task", title: "Original" }],
    },
    "tasks/task": { ...base, status: "done", score: 80, title: null },
    "taskTitles/task": { ...base, title: "Changed" },
  };
  for (const [key, value] of Object.entries(rows))
    await db.doc("pairs/orig/" + key).set(value);
  const run = (...args) =>
    execFileSync(process.execPath, ["scripts/import-v2.mjs", ...args], {
      encoding: "utf8",
      env: { ...process.env, FIREBASE_ADMIN_PROJECT_ID: "demo-planlyyy" },
    });
  run();
  assert.equal((await db.doc("plans/left").get()).exists, false);
  run("--apply");
  run("--apply");
  for (const [key, value] of Object.entries(rows)) {
    assert.deepEqual((await db.doc("plans/left/" + key).get()).data(), value);
    assert.equal((await db.doc("plans/right/" + key).get()).exists, false);
  }
  assert.equal((await db.doc("users/left").get()).get("circle"), "orig");
  assert.equal((await db.doc("circles/orig").get()).get("ids").length, 2);
});
