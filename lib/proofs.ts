import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { getStorage } from "firebase-admin/storage";
import type { Firestore } from "firebase-admin/firestore";
const demo = process.env.FIREBASE_ADMIN_PROJECT_ID === "demo-planlyyy";
const prefix = (uid: string) =>
  "proofs/" + createHash("sha256").update(uid).digest("hex") + "/";
function bucket() {
  if (!process.env.PROOF_BUCKET) throw Error("Missing proof bucket");
  return getStorage().bucket(process.env.PROOF_BUCKET);
}
// Immutable objects. Failed transactions and replaced files expire by bucket lifecycle too.
export async function upload(db: Firestore, uid: string, photo: string) {
  const id = randomUUID();
  const [header, encoded] = photo.split(",");
  const mime = header.slice(5, -7);
  if (demo) await db.collection("demoPhotos").doc(id).set({ uid, photo });
  else
    await bucket()
      .file(prefix(uid) + id)
      .save(Buffer.from(encoded, "base64"), {
        resumable: false,
        metadata: { contentType: mime, cacheControl: "private, no-store" },
      });
  return { id, mime, expires: Date.now() + 48 * 3600000 };
}
export async function readPhoto(
  db: Firestore,
  uid: string,
  id: string,
  mime: string,
) {
  if (demo)
    return (await db.collection("demoPhotos").doc(id).get()).get("photo");
  const [bytes] = await bucket()
    .file(prefix(uid) + id)
    .download();
  return "data:" + mime + ";base64," + bytes.toString("base64");
}
export async function erasePhotos(db: Firestore, uid: string) {
  if (demo) {
    const rows = await db
      .collection("demoPhotos")
      .where("uid", "==", uid)
      .get();
    for (const d of rows.docs) await d.ref.delete();
  } else await bucket().deleteFiles({ prefix: prefix(uid) });
}
