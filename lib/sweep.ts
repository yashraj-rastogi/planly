import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { localDay, shift } from "./dates";

// Delete proof photos from 2 days back and older to keep Firestore lean.
export async function pruneOldProofPhotos(
  db: Firestore,
  uid: string,
  pairId: string,
  today: string,
) {
  const cutoff = shift(today, -2);
  const pair = db.collection("pairs").doc(pairId);
  const [tasksSnap, titlesSnap] = await Promise.all([
    pair
      .collection("tasks")
      .where("ownerId", "==", uid)
      .where("date", "<=", cutoff)
      .get(),
    pair
      .collection("taskTitles")
      .where("ownerId", "==", uid)
      .where("date", "<=", cutoff)
      .get(),
  ]);
  const targets = [...tasksSnap.docs, ...titlesSnap.docs].filter(
    (d) => d.get("proofPhoto") != null || d.get("proofUrl") != null,
  );
  for (let i = 0; i < targets.length; i += 400) {
    const batch = db.batch();
    for (const docSnap of targets.slice(i, i + 400)) {
      batch.update(docSnap.ref, {
        proofPhoto: null,
        proofUrl: FieldValue.delete(),
      });
    }
    await batch.commit();
  }
}

// Recheck membership and the owner's local date inside each transaction.
// Finalization and backlog creation succeed together, even across two devices.
export async function sweep(db: Firestore, uid: string, pairId: string) {
  const me = db.collection("users").doc(uid),
    pair = db.collection("pairs").doc(pairId);
  const profile = await me.get();
  if (profile.get("pairId") !== pairId) return;
  const today = localDay(profile.get("timezone"));
  const open = await pair
    .collection("days")
    .where("ownerId", "==", uid)
    .where("finalized", "==", false)
    .get();
  for (const record of open.docs
    .filter((d) => d.get("date") < today)
    .sort((a, b) => a.id.localeCompare(b.id))) {
    await db.runTransaction(async (tx) => {
      const [owner, membership, day] = await tx.getAll(me, pair, record.ref);
      if (
        owner.get("pairId") !== pairId ||
        membership.get("state") !== "active" ||
        !membership.get("memberIds").includes(uid) ||
        !day.exists ||
        day.get("finalized")
      )
        return;
      const date = day.get("date");
      if (day.get("ownerId") !== uid || date >= localDay(owner.get("timezone")))
        return;
      const rows = await tx.get(
        pair
          .collection("tasks")
          .where("ownerId", "==", uid)
          .where("date", "==", date),
      );
      const now = FieldValue.serverTimestamp();
      const pending = day.get("rest")
        ? []
        : rows.docs.filter((t) => t.get("status") === "planned");
      for (const item of pending) {
        tx.update(item.ref, {
          status: "missed",
          updatedAt: now,
          revision: FieldValue.increment(1),
        });
        tx.create(pair.collection("backlog").doc(item.id), {
          ownerId: uid,
          sourceTaskId: item.id,
          originalDate: date,
          backlogSince: item.get("backlogSince") ?? date,
          state: "open",
        });
      }
      tx.update(day.ref, {
        finalized: true,
        revision: FieldValue.increment(1),
        missedCount: day.get("committedAt")
          ? Math.max(0, day.get("totalCount") - day.get("doneCount"))
          : pending.length,
      });
    });
  }
  await pruneOldProofPhotos(db, uid, pairId, today);
}
