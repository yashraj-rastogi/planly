import type {
  Firestore,
  Transaction,
  DocumentData,
} from "firebase-admin/firestore";
import { localDay, shift } from "../dates";
import { loadCircle, requireThat } from "./circles";
export async function board(
  db: Firestore,
  tx: Transaction,
  uid: string,
  me: DocumentData,
) {
  const circle = await loadCircle(db, tx, uid, me.circle);
  if (!circle) return [];
  const ids: string[] = circle.ids;
  const users = await tx.getAll(...ids.map((x) => db.doc("users/" + x)));
  requireThat(
    users.every((u) => u.get("circle") === me.circle && !u.get("deleting")),
  );
  return Promise.all(
    users.map(async (u) => {
      const today = localDay(u.get("timezone"));
      const since = Math.max(circle.joined[uid], circle.joined[u.id]);
      const rows = await tx.get(
        db
          .collection("plans")
          .doc(u.id)
          .collection("tasks")
          .where("date", ">=", shift(today, -6))
          .where("date", "<=", today)
          .select(
            "date",
            "createdAt",
            "sharedCircle",
            "titleVisible",
            "title",
            "category",
            "status",
            "score",
          ),
      );
      const tasks = rows.docs
        .filter(
          (d) =>
            d.get("sharedCircle") === me.circle &&
            d.get("createdAt")?.toMillis() > since &&
            d.get("status") !== "skipped",
        )
        .map((d) => ({
          date: d.get("date"),
          title: d.get("titleVisible") ? d.get("title") : null,
          category: d.get("category"),
          done: d.get("status") === "done",
          score: d.get("score") ?? null,
        }));
      const signal = circle.signals?.[u.id];
      return {
        id: u.id,
        alias: u.get("alias") || "Study buddy",
        total: tasks.length,
        done: tasks.filter((t) => t.done).length,
        tasks: tasks.filter((t) => t.date === today),
        signal:
          uid === u.id &&
          signal?.at > since &&
          signal.at > Date.now() - 86400000
            ? signal.text
            : null,
      };
    }),
  );
}
