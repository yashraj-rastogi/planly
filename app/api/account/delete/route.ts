import {leave} from "../../../../lib/v2/circles";
import { erasePhotos } from "../../../../lib/proofs";
import { guard } from "../../../../lib/guard";
import { FieldValue, type Query } from "firebase-admin/firestore";
import { firebaseAdmin } from "../../../../lib/firebase-admin";

export async function POST(request: Request) {
  const unauthorized = () =>
    Response.json({ error: "Sign in again." }, { status: 401 });
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return unauthorized();
  try {
    const { auth, db } = firebaseAdmin();
    const identity = await auth.verifyIdToken(token, true).catch(() => null);
    if (!identity) return unauthorized();
    const uid = identity.uid,
      me = db.collection("users").doc(uid);
    const blocked = await guard(request, db, uid, "delete");
    if (blocked) return blocked;
    const job = db.collection("deletions").doc(uid);
    // Atomically revoke access and index this pair before deleting records.
    await db.runTransaction(async (tx) => {
      const profile = await tx.get(me);
      const id = profile.get("pairId");
      if (id) {
        const pair = db.collection("pairs").doc(id);
        const data = (await tx.get(pair)).data();
        if (data?.memberIds.includes(uid)) {
          const members: string[] = data.memberIds;
          const profiles = await tx.getAll(
            ...members.map((id) => db.collection("users").doc(id)),
          );
          if(profile.get("circle"))await leave(db,tx,uid,profile.data()!);
          for (const p of profiles)
            if (p.id !== uid && p.get("pairId") === id)
              tx.update(p.ref, { pairId: null });
          tx.set(db.collection("closedPairs").doc(id), {
            ownerIds: members,
            closedAt: FieldValue.serverTimestamp(),
            cleanupPending: true,
          });
          tx.update(pair, { state: "closed", memberIds: [], members: {} });
          tx.delete(db.collection("invites").doc(data.inviteCode));
        }else if(profile.get("circle"))await leave(db,tx,uid,profile.data()!);
      }else if(profile.get("circle"))await leave(db,tx,uid,profile.data()!);
      tx.set(job, { pending: true });
      tx.set(me, { deleting: true, pairId: null });
    });
    async function purge(query: Query) {
      for (;;) {
        const page = await query.limit(300).get();
        if (page.empty) return;
        const batch = db.batch();
        page.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    for(const name of ["blocks","reports"])for(const field of ["by","target"])await purge(db.collection(name).where(field,"==",uid));
    await purge(db.collection("requests").where("members","array-contains",uid));
    await purge(db.collection("circleCodes").where("uid","==",uid));
    await db.collection("pilotFeedback").doc(uid).delete();
    await db.recursiveDelete(db.collection("plans").doc(uid));
    await erasePhotos(db, uid);
    await purge(db.collection("invites").where("createdBy", "==", uid));
    const archived = await db
      .collection("closedPairs")
      .where("ownerIds", "array-contains", uid)
      .get();
    for (const entry of archived.docs) {
      const pair = db.collection("pairs").doc(entry.id);
      for (const name of [
        "tasks",
        "days",
        "taskTitles",
        "commitments",
        "backlog",
      ])
        await purge(pair.collection(name).where("ownerId", "==", uid));
      for (const name of ["contactProfiles", "nudges", "reactions", "receipts"])
        await purge(pair.collection(name));
      // Only retire this owner's index once cleanup has succeeded.
      const empty = await db.runTransaction(async (tx) => {
        const archive = await tx.get(entry.ref);
        if (!archive.exists) return false;
        const remaining = archive
          .get("ownerIds")
          .filter((id: string) => id !== uid);
        if (!remaining.length) return true;
        tx.update(entry.ref, {
          ownerIds: remaining,
          caller: FieldValue.delete(),
          requestId: FieldValue.delete(),
          cleanupPending: false,
        });
        return false;
      });
      if (empty) {
        await db.recursiveDelete(pair);
        await entry.ref.delete();
      }
    }
    await db.recursiveDelete(me);
    await auth.deleteUser(uid);
    await job.delete();
    return Response.json({ deleted: true });
  } catch {
    return Response.json(
      { error: "Deletion interrupted. Retry to finish removing your data." },
      { status: 500 },
    );
  }
}
