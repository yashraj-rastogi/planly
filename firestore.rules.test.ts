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
    projectId: "demo-planly",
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
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-planly",
        FIREBASE_ADMIN_PROJECT_ID: "demo-planly",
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
});
