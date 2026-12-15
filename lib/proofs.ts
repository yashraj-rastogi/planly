import "server-only";
import type { Firestore, Query, Transaction } from "firebase-admin/firestore";

// No client rule grants access. Only the authenticated proof endpoint reads images.
export function upload(
  db: Firestore,
  tx: Transaction,
  uid: string,
  photo: string,
) {
  const ref = db.collection("proofImages").doc();
  const expires = Date.now() + 48 * 3600000;
  tx.create(ref, { uid, photo, expires });
  return { id: ref.id, expires };
}

export async function readPhoto(db: Firestore, uid: string, id: string) {
  const row = await db.collection("proofImages").doc(id).get();
  if (row.get("uid") !== uid || row.get("expires") <= Date.now())
    throw Error("Unavailable");
  return row.get("photo");
}

export async function purge(db: Firestore, query: Query, maxPages = Infinity) {
  let deleted = 0;
  for (let i = 0; i < maxPages; i++) {
    const page = await query.select().limit(200).get();
    if (page.empty) break;
    const batch = db.batch();
    for (const d of page.docs)
      batch.delete(d.ref, { lastUpdateTime: d.updateTime });
    await batch.commit();
    deleted += page.size;
    if (page.size < 200) break;
  }
  return deleted;
}

export function erasePhotos(db: Firestore, uid: string) {
  return purge(db, db.collection("proofImages").where("uid", "==", uid));
}
