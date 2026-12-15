import { serverTimestamp } from "firebase/firestore";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

test("pair lifecycle, races, isolation and revocation", async (t) => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
  const env = await initializeTestEnvironment({
    projectId: "demo-planlyyy",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3299",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        CRON_SECRET: "demo-only",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-planlyyy",
        FIREBASE_ADMIN_PROJECT_ID: "demo-planlyyy",
      },
    },
  );
  t.after(async () => {
    server.kill();
    await env.cleanup();
  });
  const url = "http://127.0.0.1:3299";
  for (let i = 0; i < 100; i++) {
    if (await fetch(url).catch(() => null)) break;
    await delay(100);
  }
  async function account(name: string) {
    const res = await fetch(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestUri: "http://localhost",
          returnSecureToken: true,
          postBody: new URLSearchParams({
            providerId: "google.com",
            id_token: JSON.stringify({
              sub: name,
              email: name + "@example.org",
              name,
              email_verified: true,
            }),
          }).toString(),
        }),
      },
    );
    const { localId, idToken } = await res.json();
    assert.ok(idToken);
    return {
      uid: localId,
      token: idToken,
      db: env.authenticatedContext(localId).firestore(),
    };
  }
  async function api(
    token: string,
    op: string,
    data: object = {},
    status?: number,
  ) {
    const res = await fetch(url + "/api/pair/" + op, {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    if (status) assert.equal(res.status, status, JSON.stringify(result));
    return { ...result, status: res.status };
  }
  const [a, b, c] = await Promise.all(["asha", "ben", "chen"].map(account));
  await api("", "create", {}, 401);
  for (const u of [a, b, c])
    await api(u.token, "session", { timezone: "Asia/Kolkata" }, 200);
  await api(b.token, "join", { code: "bad" }, 400);
  const { pairId, inviteCode } = await api(a.token, "create", {}, 200);
  const path = "pairs/" + pairId;
  await api(a.token, "join", { code: inviteCode }, 403);
  await assertSucceeds(a.db.doc("users/" + a.uid).get());
  await assertFails(b.db.doc("users/" + a.uid).get());
  await assertFails(a.db.doc("users/" + a.uid).update({ pairId: null }));
  await assertFails(a.db.doc("invites/" + inviteCode).get());
  await assertFails(env.unauthenticatedContext().firestore().doc(path).get());
  await assertFails(b.db.doc(path).get());
  await assertFails(a.db.collection("pairs").get());
  await assertFails(a.db.doc(path).update({ state: "active" }));
  const { inviteCode: code } = await api(
    a.token,
    "rotate",
    { pairId, code: inviteCode },
    200,
  );
  await api(b.token, "join", { code: inviteCode }, 409);
  const results = await Promise.all(
    [b, c].map((u) => api(u.token, "join", { code: code.toLowerCase() })),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const [winner, other] = results[0].status === 200 ? [b, c] : [c, b];
  await assertSucceeds(winner.db.doc(path).get());
  await assertFails(other.db.doc(path).get());
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const tomorrow = new Date(Date.parse(date) + 86400000)
    .toISOString()
    .slice(0, 10);
  const task = {
    title: "Hidden note",
    category: "DSA",
    priority: "medium",
    titleVisible: false,
  };
  async function plan(
    action: string,
    expectedRevision: number,
    fields: object = {},
    status = 200,
    token = a.token,
  ) {
    const response = await fetch(url + "/api/plan", {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      body: JSON.stringify({
        action,
        pairId,
        date,
        expectedRevision,
        requestId: crypto.randomUUID(),
        ...fields,
      }),
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  }
  await plan("add", 0, task, 403, other.token);
  const add = { ...task, requestId: "first" };
  const id = (await plan("add", 0, add)).ids[0];
  assert.equal((await plan("add", 0, add)).ids[0], id);
  await plan("add", 0, { ...add, title: "other" }, 409);
  await plan("add", 0, task, 409);
  const shared = path + "/tasks/" + id,
    secret = path + "/taskTitles/" + id;
  assert.equal((await winner.db.doc(shared).get()).get("title"), null);
  assert.equal((await a.db.doc(secret).get()).get("title"), task.title);
  await assertFails(winner.db.doc(secret).get());
  await assertFails(other.db.doc(shared).get());
  await assertFails(a.db.doc(shared).update({ title: "x" }));
  await plan("edit", 0, { ...task, taskId: id }, 403, winner.token);
  await plan("edit", 1, { ...task, taskId: id, titleVisible: true });
  assert.equal((await winner.db.doc(shared).get()).get("title"), task.title);
  await plan("edit", 2, { ...task, taskId: id });
  assert.equal((await winner.db.doc(shared).get()).get("title"), null);
  await plan("remove", 3, { taskId: id });
  assert.equal((await a.db.doc(shared).get()).exists, false);
  const routineId = (
    await plan("routine", 4, { ...task, weekdays: [1, 2, 3, 4, 5, 6, 7] })
  ).ids[0];
  await assertFails(
    winner.db.doc("users/" + a.uid + "/routines/" + routineId).get(),
  );
  const generated = await plan("reconcile", 5);
  assert.equal(generated.ids.length, 1);
  assert.deepEqual((await plan("reconcile", 6)).ids, []);
  await plan("remove", 6, { taskId: generated.ids[0] });
  assert.deepEqual((await plan("reconcile", 7)).ids, []);
  await plan("endRoutine", 7, { routineId, routineRevision: 1 });
  assert.deepEqual((await plan("reconcile", 0, { date: tomorrow })).ids, []);
  await plan("add", 0, { ...task, date: tomorrow });
  await plan("tick", 1, { date: tomorrow }, 409);
  await plan("add", 0, { ...task, date: "2000-01-01" }, 409);
  const selected = new Date(tomorrow + "T12:00Z").getUTCDay() || 7;
  await plan("routine", 8, { ...task, weekdays: [selected] });
  assert.deepEqual((await plan("reconcile", 9)).ids, []);
  const scheduled = await plan("reconcile", 1, { date: tomorrow });
  assert.equal(scheduled.ids.length, 1);
  await plan("edit", 2, {
    ...task,
    date: tomorrow,
    taskId: scheduled.ids[0],
    title: "Edited occurrence",
  });
  assert.deepEqual((await plan("reconcile", 3, { date: tomorrow })).ids, []);
  assert.equal(
    (await a.db.doc(path + "/taskTitles/" + scheduled.ids[0]).get()).get(
      "title",
    ),
    "Edited occurrence",
  );
  // UF9: edits cannot change the snapshot or the original denominator.
  let rev = 9;
  const ids: string[] = [];
  await plan("commit", rev, {}, 409);
  for (let i = 0; i < 5; i++)
    ids.push(
      (await plan("add", rev++, { ...task, title: "Private " + i })).ids[0],
    );
  await plan("rest", rev++, { rest: true });
  await plan("add", rev, task, 409);
  await plan("commit", rev, {}, 409);
  await plan("rest", rev++, { rest: false });
  await plan("tick", rev++, { taskId: ids[0], done: true });
  await plan("rest", rev, { rest: true }, 409);
  const commit = { requestId: "commit-once" };
  await plan("commit", rev, commit);
  await plan("commit", rev++, commit);
  await plan("commit", rev, {}, 409);
  await plan("rest", rev, { rest: true }, 409);
  await plan("edit", rev++, { ...task, taskId: ids[0] });
  const snapPath = path + "/commitments/" + a.uid + "_" + date;
  const frozen = (await a.db.doc(snapPath).get()).get("originals");
  assert.equal(frozen.length, 5);
  assert.equal(
    frozen.find((v: { id: string }) => v.id === ids[0]).title,
    "Private 0",
  );
  await assertFails(winner.db.doc(snapPath).get());
  assert.equal(
    (await winner.db.doc(path + "/tasks/" + ids[0]).get()).get(
      "changedAfterCommit",
    ),
    true,
  );
  for (const taskId of ids.slice(1, 3))
    await plan("tick", rev++, { taskId, done: true });
  await plan("remove", rev++, { taskId: ids[3] });
  const extra = (await plan("replace", rev++, { ...task, taskId: ids[4] }))
    .ids[1];
  assert.equal(
    (await winner.db.doc(path + "/tasks/" + extra).get()).get(
      "addedAfterCommit",
    ),
    true,
  );
  for (const done of [true, false, true])
    await plan("tick", rev++, { taskId: extra, done });
  const samplePhoto =
    "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";
  const proof = {
    taskId: ids[0],
    proofPhoto: samplePhoto,
    score: 0,
  };
  await plan("proof", rev, { ...proof, score: 100001 }, 400);
  await plan("proof", rev, { ...proof, proofPhoto: "http://example.org" }, 400);
  await plan(
    "proof",
    rev,
    {
      ...proof,
      proofPhoto: "data:image/jpeg;base64," + "A".repeat(350001),
    },
    400,
  );
  await plan("proof", rev++, proof);
  const proofPath = path + "/tasks/" + ids[0];
  const privatePath = path + "/taskTitles/" + ids[0];
  assert.equal((await winner.db.doc(proofPath).get()).get("proofPhoto"), null);
  assert.equal((await winner.db.doc(proofPath).get()).get("score"), 0);
  const photo = async (token: string) =>
    fetch(url + "/api/proof", {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      body: JSON.stringify({ taskId: ids[0] }),
    });
  assert.equal((await a.db.doc(privatePath).get()).get("proofPhoto"), null);
  assert.equal((await (await photo(a.token)).json()).photo, samplePhoto);
  assert.equal((await photo(winner.token)).status, 403);
  assert.equal((await photo(other.token)).status, 403);
  await assertFails(winner.db.doc(privatePath).get());
  await plan("edit", rev++, { ...task, taskId: ids[0], titleVisible: true });
  assert.equal((await winner.db.doc(proofPath).get()).get("proofPhoto"), null);
  assert.equal((await (await photo(winner.token)).json()).photo, samplePhoto);
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc(privatePath).update({ "proof.expires": 0 });
  });
  assert.equal((await photo(a.token)).status, 403);
  await plan("edit", rev++, { ...task, taskId: ids[0] });
  assert.equal((await winner.db.doc(proofPath).get()).get("proofPhoto"), null);
  const profilePath = "users/" + a.uid;
  const reflection = profilePath + "/reflections/" + date;
  const note5 = {
    reason: "Overplanned",
    note: "Private",
    updatedAt: serverTimestamp(),
  };
  await assertSucceeds(a.db.doc(reflection).set(note5));
  await assertFails(winner.db.doc(reflection).get());
  await assertFails(winner.db.doc(reflection).set(note5));
  await assertFails(
    a.db.doc(reflection).set({ ...note5, note: "x".repeat(501) }),
  );
  await assertFails(a.db.doc(reflection).set({ ...note5, reason: "unknown" }));
  await assertSucceeds(a.db.doc(reflection).delete());
  await a.db.doc(reflection).set(note5);
  await assertSucceeds(
    a.db.doc(profilePath).update({ defaultTitleVisible: false }),
  );
  await assertFails(
    winner.db.doc(profilePath).update({ defaultTitleVisible: true }),
  );
  await assertFails(
    a.db.doc(profilePath).update({ defaultTitleVisible: "oops" }),
  );
  const score = (
    await winner.db.doc(path + "/days/" + a.uid + "_" + date).get()
  ).data()!;
  assert.deepEqual(
    [score.doneCount, score.totalCount, score.extraDone],
    [3, 5, 1],
  );
  await plan("commit", 3, { date: tomorrow }, 409);
  // An incomplete and a rested day, both closed while the app slept, legacy image cleanup runs separately from sweep.
  const past = ["2001-02-01", "2001-02-02"];
  const yesterday = new Date(Date.parse(date) - 86400000)
    .toISOString()
    .slice(0, 10);
  const twoDaysAgo = new Date(Date.parse(date) - 2 * 86400000)
    .toISOString()
    .slice(0, 10);
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [index, day] of past.entries()) {
      await db.doc(path + "/days/" + a.uid + "_" + day).set({
        ownerId: a.uid,
        date: day,
        finalized: false,
        revision: 1,
        rest: index === 1,
        committedAt: index === 0 ? new Date() : null,
        totalCount: 1,
        doneCount: 0,
      });
      await db.doc(path + "/tasks/old" + index).set({
        ...task,
        title: null,
        ownerId: a.uid,
        date: day,
        status: "planned",
        revision: 1,
      });
      await db
        .doc(path + "/taskTitles/old" + index)
        .set({ ownerId: a.uid, title: task.title, date: day });
    }
    for (const [label, day] of [
      ["recentDone", yesterday],
      ["staleDone", twoDaysAgo],
    ]) {
      await db.doc(path + "/tasks/" + label).set({
        ...task,
        title: task.title,
        titleVisible: true,
        ownerId: a.uid,
        date: day,
        status: "done",
        proofPhoto: samplePhoto,
        revision: 1,
      });
      await db.doc(path + "/taskTitles/" + label).set({
        ownerId: a.uid,
        title: task.title,
        date: day,
        proofPhoto: samplePhoto,
      });
    }
  });
  await Promise.all([plan("sweep", 0), plan("sweep", 0)]);
  assert.equal(
    (await a.db.doc(path + "/tasks/recentDone").get()).get("proofPhoto"),
    samplePhoto,
  );
  assert.equal(
    (await a.db.doc(path + "/taskTitles/recentDone").get()).get("proofPhoto"),
    samplePhoto,
  );
  assert.equal(
    (await a.db.doc(path + "/tasks/staleDone").get()).get("proofPhoto"),
    samplePhoto,
  );
  assert.equal(
    (await a.db.doc(path + "/taskTitles/staleDone").get()).get("proofPhoto"),
    samplePhoto,
  );
  const backlog = path + "/backlog/old0";
  assert.equal((await a.db.doc(backlog).get()).get("state"), "open");
  await assertFails(winner.db.doc(backlog).get());
  assert.equal(
    (await a.db.doc(path + "/tasks/old0").get()).get("status"),
    "missed",
  );
  await env.withSecurityRulesDisabled(async (ctx) => {
    assert.equal(
      (
        await ctx
          .firestore()
          .collection(path + "/backlog")
          .get()
      ).size,
      1,
    );
  });
  const pullBody = { sourceTaskId: "old0" };
  await plan("pull", 0, pullBody, 403, winner.token);
  const oldDay = path + "/days/" + a.uid + "_" + past[0];
  const before = (await a.db.doc(oldDay).get()).data();
  const pulls = await Promise.all(
    ["device1", "device2"].map(async (requestId) => {
      const response = await fetch(url + "/api/plan", {
        method: "POST",
        headers: { Authorization: "Bearer " + a.token },
        body: JSON.stringify({
          action: "pull",
          ...pullBody,
          pairId,
          date,
          requestId,
          expectedRevision: rev,
        }),
      });
      return { status: response.status, requestId };
    }),
  );
  assert.deepEqual(pulls.map((x) => x.status).sort(), [200, 409]);
  const replay = await plan("pull", rev++, {
    ...pullBody,
    requestId: pulls.find((x) => x.status === 200)!.requestId,
  });
  const pulled = replay.ids[0];
  assert.notEqual(pulled, "old0");
  assert.equal((await a.db.doc(backlog).get()).get("nextTaskId"), pulled);
  const retry = (await winner.db.doc(path + "/tasks/" + pulled).get()).data()!;
  assert.equal(retry.title, null);
  assert.equal(retry.addedAfterCommit, true);
  assert.equal(retry.backlogSince, past[0]);
  assert.equal(retry.date, date);
  assert.deepEqual((await a.db.doc(oldDay).get()).data(), before);
  assert.equal(
    (await a.db.doc(path + "/taskTitles/" + pulled).get()).get("title"),
    task.title,
  );
  await plan("drop", rev, pullBody, 409);
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc(path + "/backlog/dropme")
      .set({ ownerId: a.uid, sourceTaskId: "dropme", state: "open" });
  });
  await plan("drop", rev, { sourceTaskId: "dropme" });
  assert.equal(
    (await a.db.doc(path + "/backlog/dropme").get()).get("state"),
    "dropped",
  );
  const numberPath = path + "/contactProfiles/" + a.uid;
  const phone = { whatsappNumber: "919876543210" };
  await assertFails(a.db.doc(numberPath).set({ whatsappNumber: "012345678" }));
  await assertFails(winner.db.doc(numberPath).set(phone));
  await assertSucceeds(a.db.doc(numberPath).set(phone));
  await assertSucceeds(winner.db.doc(numberPath).get());
  await assertFails(other.db.doc(numberPath).get());
  await assertFails(winner.db.doc(numberPath).delete());
  await assertSucceeds(a.db.doc(numberPath).delete());
  await a.db.doc(numberPath).set(phone);
  const note = path + "/nudges/" + a.uid;
  const msg = {
    recipientId: winner.uid,
    text: "Keep going!\n📚",
    sentAt: serverTimestamp(),
  };
  await assertFails(a.db.doc(note).set({ ...msg, recipientId: a.uid }));
  await assertFails(a.db.doc(note).set({ ...msg, text: "   " }));
  await assertFails(a.db.doc(note).set({ ...msg, text: "a".repeat(281) }));
  await assertFails(a.db.doc(note).set({ ...msg, extra: true }));
  await assertFails(winner.db.doc(note).set(msg));
  await assertSucceeds(a.db.doc(note).set(msg));
  await assertSucceeds(a.db.doc(note).set({ ...msg, text: "One more?" }));
  assert.equal((await winner.db.doc(note).get()).get("text"), "One more?");
  await assertFails(other.db.doc(note).get());
  const reactionPath = path + "/reactions/" + pulled;
  const reaction = {
    taskId: pulled,
    senderUid: winner.uid,
    kind: "Keep going",
    updatedAt: serverTimestamp(),
  };
  await assertFails(
    other.db.doc(reactionPath).set({ ...reaction, senderUid: other.uid }),
  );
  await assertFails(
    a.db.doc(reactionPath).set({ ...reaction, senderUid: a.uid }),
  );
  await assertFails(
    winner.db.doc(reactionPath).set({ ...reaction, kind: "bad" }),
  );
  await assertSucceeds(winner.db.doc(reactionPath).set(reaction));
  await assertSucceeds(a.db.collection(path + "/reactions").get());
  await assertFails(other.db.collection(path + "/reactions").get());
  await assertFails(
    winner.db
      .collection(path + "/taskTitles")
      .where("ownerId", "==", a.uid)
      .get(),
  );
  await assertSucceeds(
    winner.db.doc(reactionPath).set({ ...reaction, kind: "You've got this" }),
  );
  await assertFails(a.db.doc(reactionPath).delete());
  await assertSucceeds(winner.db.doc(reactionPath).delete());
  await winner.db.doc(reactionPath).set(reaction);
  const draft = (await plan("add", 0, task, 200, winner.token)).ids[0];
  const concurrent = await Promise.all(
    ["commit", "edit"].map(async (action) => {
      const r = await fetch(url + "/api/plan", {
        method: "POST",
        headers: { Authorization: "Bearer " + winner.token },
        body: JSON.stringify({
          ...task,
          taskId: draft,
          action,
          date,
          pairId,
          requestId: crypto.randomUUID(),
          expectedRevision: 1,
        }),
      });
      return r.status;
    }),
  );
  assert.deepEqual(concurrent.sort(), [200, 409]);
  await api(other.token, "leave", { pairId, requestId: "x" }, 403);
  await api(
    a.token,
    "leave",
    { pairId, requestId: "old", expectedState: "waiting" },
    409,
  );
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc(path + "/nudges/" + a.uid)
      .set({ text: "test" });
  });
  const leave = { pairId, requestId: "test" };
  await api(winner.token, "leave", leave, 200);
  await api(winner.token, "leave", leave, 200);
  await env.withSecurityRulesDisabled(async (ctx) => {
    assert.equal(
      (
        await ctx
          .firestore()
          .doc(path + "/nudges/" + a.uid)
          .get()
      ).exists,
      false,
    );
  });
  for (const u of [a, winner]) await assertFails(u.db.doc(path).get());
  await assertFails(winner.db.doc(path + "/tasks/" + generated.ids[0]).get());
  await plan("add", 0, add, 403);
  for (const ref of [numberPath, note, reactionPath])
    await assertFails(winner.db.doc(ref).get());
  const fresh = await api(a.token, "create", {}, 200);
  assert.notEqual(fresh.pairId, pairId);
  const race = await Promise.all([
    api(a.token, "rotate", { pairId: fresh.pairId, code: fresh.inviteCode }),
    api(b.token, "join", { code: fresh.inviteCode }),
  ]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  await api(a.token, "leave", { pairId: fresh.pairId, requestId: "end" }, 200);
  const last = await api(a.token, "create", {}, 200);
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc("invites/" + last.inviteCode)
      .update({ expiresAt: new Date(0) });
  });
  await api(b.token, "join", { code: last.inviteCode }, 404);
  await api(
    a.token,
    "leave",
    { pairId: last.pairId, requestId: "cancel" },
    200,
  );
  const removal = async (token: string) =>
    fetch(url + "/api/account/delete", {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
    });
  assert.equal((await removal("")).status, 401);
  const active = await api(a.token, "create", {}, 200);
  await api(winner.token, "join", { code: active.inviteCode }, 200);
  await plan("add", 0, { ...task, pairId: active.pairId });
  // Simulate an interrupted operation with a pending deletion and archived data.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx
      .firestore()
      .doc("deletions/" + a.uid)
      .set({ pending: true });
  });
  assert.equal((await api(a.token, "session", {}, 200)).deleting, true);
  assert.equal((await removal(a.token)).status, 200);
  await api(a.token, "session", {}, 401);
  assert.equal((await api(winner.token, "membership", {}, 200)).pairId, null);
  assert.equal(
    (await winner.db.doc("users/" + winner.uid).get()).get("pairId"),
    null,
  );
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const ref of [
      profilePath,
      reflection,
      privatePath,
      proofPath,
      snapPath,
      backlog,
      "deletions/" + a.uid,
      "invites/" + active.inviteCode,
    ])
      assert.equal((await db.doc(ref).get()).exists, false, ref);
    assert.equal(
      (await db.collection(profilePath + "/routines").get()).size,
      0,
    );
    assert.equal(
      (await db.collection("pairs/" + active.pairId + "/tasks").get()).size,
      0,
    );
    assert.equal(
      (
        await db
          .collection("closedPairs")
          .where("ownerIds", "array-contains", a.uid)
          .get()
      ).size,
      0,
    );
    assert.equal((await db.doc(path + "/tasks/" + draft).get()).exists, true);
  });
  assert.equal((await removal(winner.token)).status, 200);
  await env.withSecurityRulesDisabled(async (ctx) =>
    assert.equal((await ctx.firestore().doc(path).get()).exists, false),
  );
  // Phase 6 static PWA assets, legal pages and custom 404 checks.
  const limited = await account("limited");
  await api(limited.token, "session", { timezone: "Asia/Kolkata" }, 200);
  let status = 0;
  for (let i = 0; i < 22 && status !== 429; i++)
    status = (await api(limited.token, "join", { code: "bad" })).status;
  assert.equal(status, 429);
  assert.equal((await fetch(url + "/api/cleanup")).status, 401);
  await env.withSecurityRulesDisabled(async (ctx) => {
    const images = ctx.firestore().collection("proofImages");
    assert.equal((await images.get()).size, 0);
    await images.doc("expired").set({ expires: 0, photo: "test" });
    await images
      .doc("current")
      .set({ expires: Date.now() + 60000, photo: "test" });
    await assertFails(other.db.doc("proofImages/current").get());
    const result = await fetch(url + "/api/cleanup", {
      headers: { Authorization: "Bearer demo-only" },
    });
    assert.equal((await result.json()).photos, 1);
    assert.equal((await images.doc("current").get()).exists, true);
  });
  const manifestRes = await fetch(url + "/manifest.webmanifest");
  assert.equal(manifestRes.status, 200);
  const manifest = await manifestRes.json();
  assert.equal(manifest.start_url, "/today");
  assert.equal(manifest.display, "standalone");
  assert.ok(
    manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable"),
  );
  const swRes = await fetch(url + "/sw.js");
  assert.equal(swRes.status, 200);
  assert.equal(swRes.headers.get("x-content-type-options"), "nosniff");
  const swText = await swRes.text();
  assert.ok(swText.includes("/offline.html"));
  assert.equal((await fetch(url + "/offline.html")).status, 200);
  assert.equal((await fetch(url + "/tutorial")).status, 200);
  assert.equal((await fetch(url + "/privacy")).status, 200);
  assert.equal((await fetch(url + "/terms")).status, 200);
  assert.equal((await fetch(url + "/missing-route-404")).status, 404);
});
