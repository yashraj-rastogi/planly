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

test("v2 staging lifecycle", async (t) => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
  const env = await initializeTestEnvironment({
    projectId: "demo-planlyyy",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
  const migrated = env.authenticatedContext("right").firestore();
  await assertFails(migrated.doc("pairs/orig").get());
  await assertFails(migrated.doc("pairs/orig/tasks/task").get());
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
        V2_EMULATOR_MODERATOR: "moderator@example.org",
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
  async function account(name) {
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
  async function call(u, action, data = {}, status = 200, path = "circle") {
    const response = await fetch(url + "/api/" + path, {
      method: "POST",
      headers: { Authorization: "Bearer " + u.token },
      body: JSON.stringify({ ...data, action }),
    });
    const result = await response.json();
    assert.equal(
      response.status,
      status,
      action + " " + JSON.stringify(result),
    );
    return result;
  }
  const users = await Promise.all(
    ["Amy", "Bo", "Cy", "Dee", "Elle", "Fay"].map(account),
  );
  const [a, b, c, d, e, f] = users;
  for (const [i, u] of users.entries()) {
    await call(u, "session", { timezone: "UTC" }, 200, "pair/session");
    await call(u, "profile", {
      alias: "Buddy " + i,
      adult: true,
      mode: "Both",
      publish: true,
      bio: "Daily practice",
      categories: ["GATE"],
      language: "English",
      time: "Morning",
    });
  }
  await call(b, "unlist");
  assert.equal((await call(a, "search")).results.length, 4);
  await call(b, "profile", {
    alias: "Bo",
    adult: true,
    mode: "Both",
    publish: true,
    bio: "Daily questions",
    categories: ["GATE"],
    language: "English",
    time: "Morning",
  });
  const search = await call(a, "search", { category: "GATE", mode: "Duo" });
  assert.equal(search.results.length, 5);
  assert.ok(!JSON.stringify(search).includes("@example"));
  await assertFails(b.db.doc("users/" + a.uid).get());
  await assertFails(b.db.collection("circles").get());
  const date = new Date().toISOString().slice(0, 10);
  const add = (rev, epoch, visible = false) =>
    call(
      a,
      "add",
      {
        pairId: a.uid,
        date,
        expectedRevision: rev,
        requestId: crypto.randomUUID(),
        shareEpoch: epoch,
        title: "Study private topic",
        titleVisible: visible,
        category: "DSA",
        priority: "high",
      },
      200,
      "plan",
    );
  await call(a, "studyTotals", {}, 409);
  assert.equal((await call(a, "state")).enrolled, false);
  for (const u of [a,c]) await call(u, "study", { enable: true });
  const original = (await add(0, 0, true)).ids[0];
  const privatePath = "plans/" + a.uid + "/tasks/" + original;
  await assertSucceeds(a.db.doc(privatePath).get());
  await assertFails(b.db.doc(privatePath).get());
  const state = (u) => call(u, "state");
  const approve = async (u) => {
    const request = (await state(u)).requests.find((r) => !r.approved);
    assert.ok(request);
    await call(u, "accept", { id: request.id, nonce: request.nonce });
  };
  await call(
    b,
    "profile",
    {
      alias: "Bo",
      adult: true,
      mode: "Both",
      publish: true,
      bio: "Reach me at x@example.org",
      categories: ["GATE"],
      language: "English",
      time: "Morning",
    },
    409,
  );
  await call(a, "send", {
    target: b.uid,
    message: "Daily check in",
    mode: "Duo",
  });
  await approve(b);
  assert.equal((await state(a)).members.length, 2);
  await add(1, 1);
  await add(2, 0, true);
  const view = (await state(b)).members.find((x) => x.id === a.uid);
  assert.equal(view.total, 1);
  assert.equal(view.tasks[0].title, null);
  await assertFails(b.db.doc(privatePath).get());
  const join = async (guest, count) => {
    const { code } = await call(a, "code");
    await call(guest, "send", { code, message: "Invite me please" });
    for (const u of users.slice(0, count)) await approve(u);
    assert.equal((await state(guest)).members.length, count + 1);
  };
  await join(c, 2);
  assert.equal((await state(c)).members.find((m) => m.id === a.uid).total, 0);
  await join(d, 3);
  await join(e, 4);
  await call(
    a,
    "send",
    { target: f.uid, message: "Sixth", mode: "Group" },
    409,
  );
  await call(b, "signal", { target: a.uid, text: "Well done" });
  assert.equal((await state(a)).members[0].signal, "Well done");
  await call(b, "report", { target: a.uid, reason: "Test report" });
  await call(a, "reports", {}, 409);
  const mod = await account("moderator");
  await call(mod, "session", { timezone: "UTC" }, 200, "pair/session");
  assert.equal((await a.db.doc("users/" + a.uid).get()).get("pilotStudy.task"), true);
  const checkIn = { outcome: "Yes", barrier: "Different schedules" };
  await call(a, "feedbackTotals", {}, 409);
  await call(a, "feedbackSave", { ...checkIn, outcome: "invalid" }, 409);
  await call(a, "feedbackSave", { ...checkIn, mode: "Solo" });
  assert.equal((await call(a, "feedbackRead")).response.mode, "Group");
  assert.equal((await call(b, "feedbackRead")).response, null);
  await assertFails(b.db.doc("pilotFeedback/" + a.uid).get());
  await call(a, "feedbackSave", { ...checkIn, outcome: "No" });
  const results = await call(mod, "feedbackTotals");
  assert.equal(results.responses, 1);
  assert.equal(results.outcomes.find(o => o.label === "No").count, 1);
  assert.equal(JSON.stringify(results).includes(a.uid), false);
  await call(a, "feedbackRemove");
  assert.equal((await call(mod, "feedbackTotals")).responses, 0);
  await call(a, "feedbackSave", checkIn);
  const stats = await call(mod, "studyTotals");
  assert.equal(stats.enrolled, 2);
  assert.deepEqual(stats.metrics.slice(0,2).map(m => [m.count,m.total]), [[1,1],[1,1]]);
  assert.equal(typeof stats.median, "number");
  assert.equal(JSON.stringify(stats).includes(a.uid), false);
  await env.withSecurityRulesDisabled(async ctx => {
    await ctx.firestore().doc("users/" + a.uid).update({
      "pilotStudy.start": Date.now() - 7.5 * 86400000,
    });
  });
  await call(a, "session", { timezone: "UTC" }, 200, "pair/session");
  assert.equal((await a.db.doc("users/" + a.uid).get()).get("pilotStudy.returned"), true);
  await call(c, "study", { enable: false });
  assert.equal((await call(mod, "studyTotals")).enrolled, 1);
  const { reports } = await call(mod, "reports");
  assert.equal(reports.length, 1);
  await call(mod, "resolve", { id: reports[0].id });
  assert.deepEqual((await call(mod, "reports")).reports, []);
  await call(b, "block", { target: a.uid });
  assert.equal((await state(b)).members.length, 0);
  assert.equal((await state(a)).members.length, 4);
  for (const u of [e, d, c]) {
    const circle = (await u.db.doc("users/" + u.uid).get()).get("circle");
    await call(u, "leave", { circle });
  }
  assert.equal((await state(a)).members.length, 0);
  await assertSucceeds(a.db.doc(privatePath).get());
  await call(a, "send", { target: f.uid, message: "New partner", mode: "Duo" });
  await approve(f);
  assert.equal((await state(f)).members.find((m) => m.id === a.uid).total, 0);
  await call(a, "delete", {}, 200, "account/delete");
  assert.equal((await call(mod, "studyTotals")).enrolled, 0);
  assert.equal((await call(mod, "feedbackTotals")).responses, 0);
  assert.equal((await state(f)).members.length, 0);
  await env.withSecurityRulesDisabled(async (ctx) =>
    assert.equal((await ctx.firestore().doc(privatePath).get()).exists, false),
  );
});
