// Run with application default credentials after the last old deployment has stopped writing.
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldPath, FieldValue } from "firebase-admin/firestore";
const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
if (!projectId) throw Error("Set FIREBASE_ADMIN_PROJECT_ID");
const db = getFirestore(initializeApp({ projectId }));
const apply = process.argv.includes("--apply");
const cutoff = new Date(Date.now() - 4 * 86400000).toISOString().slice(0, 10);
for (const name of ["tasks", "taskTitles"]) {
  let last,
    count = 0,
    recent = 0;
  for (;;) {
    let q = db
      .collectionGroup(name)
      .orderBy(FieldPath.documentId())
      .select("date", "proofPhoto", "proofUrl")
      .limit(50);
    if (last) q = q.startAfter(last);
    const page = await q.get();
    if (page.empty) break;
    const batch = db.batch();
    let writes = 0;
    for (const d of page.docs) {
      if (
        !/^pairs\/[^/]+\/(tasks|taskTitles)\/[^/]+$/.test(d.ref.path) ||
        (!d.get("proofPhoto") && !d.get("proofUrl"))
      )
        continue;
      if (!d.get("date") || d.get("date") > cutoff) {
        recent++;
        continue;
      }
      count++;
      if (apply) {
        batch.update(
          d.ref,
          { proofPhoto: FieldValue.delete(), proofUrl: FieldValue.delete() },
          { lastUpdateTime: d.updateTime },
        );
        writes++;
      }
    }
    if (writes) await batch.commit();
    last = page.docs.at(-1);
  }
  console.log({ projectId, name, apply, count, recent });
}
