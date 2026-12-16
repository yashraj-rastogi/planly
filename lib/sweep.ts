import { pilot, workspace } from "./v2/config";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { localDay } from "./dates";

// Recheck membership and the owner's local date inside each transaction.
// Finalization and backlog creation succeed together, even across two devices.
export async function sweep(db: Firestore, uid: string, pairId: string) {
  const me = db.collection("users").doc(uid),
    pair = db.collection(workspace).doc(pairId);
  const profile = await me.get();
  if (
    pilot
      ? uid !== pairId || !profile.exists || profile.get("deleting")
      : profile.get("pairId") !== pairId
  )
    return;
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
        (pilot
          ? uid !== pairId ||
            !owner.exists ||
            owner.get("deleting") ||
            membership.get("ownerId") !== uid
          : owner.get("pairId") !== pairId ||
            membership.get("state") !== "active" ||
            !membership.get("memberIds").includes(uid)) ||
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
}
