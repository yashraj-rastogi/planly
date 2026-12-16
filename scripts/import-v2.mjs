// Run on a frozen staging clone. No in-place upgrade or writes to v1 pairs.
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { inventory } from "../lib/v2/inventory.ts";
import { createHash } from "node:crypto";
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const apply = process.argv.includes("--apply");
if (projectId === "demo-planlyyy") {
  if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080")
    throw Error("Use the local emulator");
} else if (
  !projectId?.endsWith("-staging") ||
  process.env.V2_STAGING_PROJECT !== projectId ||
  process.env.VERCEL_ENV
)
  throw Error("Only an isolated staging clone is supported");
const db = getFirestore(initializeApp({ projectId }));
const plans = [];
const pairs = new Map();
const hash = (x) =>
  createHash("sha256").update(JSON.stringify(x, (_, value) => value && Object.getPrototypeOf(Object(value)) === Object.prototype ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value)).digest("hex");
for (const profile of (await db.collection("users").get()).docs) {
  const uid = profile.id;
  if (
    profile.get("deleting") ||
    (await db.doc("deletions/" + uid).get()).exists
  )
    continue;
  const activePair = profile.get("pairId") || null;
  const archivedPairs = (
    await db
      .collection("closedPairs")
      .where("ownerIds", "array-contains", uid)
      .get()
  ).docs.map((d) => d.id);
  const rows = [];
  for (const pairId of [
    ...archivedPairs,
    ...(activePair ? [activePair] : []),
  ]) {
    const pair = db.doc("pairs/" + pairId);
    if (pairId === activePair) {
      const data = (await pair.get()).data();
      if (!data?.memberIds.includes(uid)) throw Error("Invalid membership");
      if (data.state === "active") pairs.set(pairId, data);
    }
    for (const collection of [
      "tasks",
      "days",
      "taskTitles",
      "backlog",
      "commitments",
    ]) {
      for (const d of (
        await pair.collection(collection).where("ownerId", "==", uid).get()
      ).docs)
        rows.push({ pairId, collection, id: d.id, data: d.data() });
    }
  }
  const check = inventory(
    { uid, activePair, archivedPairs, deleting: false },
    rows,
  );
  if (check.issues.length) {
    console.error(check.issues);
    process.exitCode = 1;
    continue;
  }
  const digest = hash(rows);
  const ref = db.doc("plans/" + uid);
  const prior = await ref.get();
  if (prior.exists && prior.get("importHash") !== digest)
    throw Error(
      "Existing plan or changed source. Review staging before retry.",
    );
  plans.push({
    uid,
    ref,
    profile,
    activePair,
    rows,
    digest,
    done: prior.get("complete") === true,
  });
}
console.log({
  accounts: plans.length,
  rows: plans.reduce((n, p) => n + p.rows.length, 0),
  pairs: pairs.size,
  apply,
});
const eligible = new Set(plans.map((p) => p.uid));
if (
  process.exitCode ||
  [...pairs.values()].some(
    (p) =>
      p.memberIds.length !== 2 || p.memberIds.some((id) => !eligible.has(id)),
  )
)
  throw Error("Preflight failed");
if (apply) {
  for (const { uid, ref, profile, activePair, rows, digest, done } of plans) {
    if (done) continue;
    for (let offset = 0; offset <= rows.length; offset += 100) {
      await db.runTransaction(async (tx) => {
        const [user, job, prior] = await tx.getAll(
          profile.ref,
          db.doc("deletions/" + uid),
          ref,
        );
        if (
          !user.exists ||
          user.get("deleting") ||
          job.exists ||
          user.get("pairId") !== profile.get("pairId") ||
          (prior.exists && prior.get("importHash") !== digest)
        )
          throw Error("Stale import");
        if (prior.get("complete") || prior.get("cursor") > offset) return;
        const part = rows.slice(offset, offset + 100);
        for (const r of part) {
          const prefix =
            r.pairId === activePair ? "" : "archives/" + r.pairId + "/";
          tx.create(ref.collection(prefix + r.collection).doc(r.id), r.data);
        }
        tx.set(
          ref,
          {
            ownerId: uid,
            sourcePair: activePair,
            importHash: digest,
            cursor: offset + part.length,
            complete: offset + part.length === rows.length,
            createdAt: profile.get("createdAt") ?? FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      });
    }
  }
  for (const [id, p] of pairs) {
    const ref = db.doc("circles/" + id);
    await db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).exists) return;
      const users = await tx.getAll(
        ...p.memberIds.map((uid) => db.doc("users/" + uid)),
      );
      if (
        users.some(
          (u) =>
            u.get("pairId") !== id ||
            u.get("circle") ||
            u.get("deleting") ||
            u.get("v2Imported"),
        )
      )
        throw Error("Membership changed");
      const since = p.pairedAt?.toMillis() ?? Date.now();
      tx.create(ref, {
        ids: p.memberIds,
        version: 1,
        joined: Object.fromEntries(p.memberIds.map((uid) => [uid, since])),
      });
      for (const u of users) tx.update(u.ref, { circle: id, v2Imported: true });
    });
  }
}
