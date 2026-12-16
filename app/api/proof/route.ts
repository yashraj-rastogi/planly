import { pilot, workspace } from "../../../lib/v2/config";
import { firebaseAdmin } from "../../../lib/firebase-admin";
import { guard } from "../../../lib/guard";
import { readPhoto } from "../../../lib/proofs";
export async function POST(req: Request) {
  const denied = () => new Response(null, { status: 403 });
  try {
    const { auth, db } = firebaseAdmin();
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) return denied();
    const user = await auth.verifyIdToken(token, true).catch(() => null);
    if (!user) return denied();
    const blocked = await guard(req, db, user.uid, "view");
    if (blocked) return blocked;
    const { taskId } = await req.json();
    if (typeof taskId !== "string" || !/^[\w-]{1,100}$/.test(taskId))
      return denied();
    const me = await db.collection("users").doc(user.uid).get();
    if (pilot ? !me.exists || me.get("deleting") : !me.get("pairId")) return denied();
    const pair = db.collection(workspace).doc(pilot?user.uid:me.get("pairId"));
    const [membership, task, title] = await db.getAll(
      pair,
      pair.collection("tasks").doc(taskId),
      pair.collection("taskTitles").doc(taskId),
    );
    const owner = task.get("ownerId"),
      members = membership.get("memberIds");
    const proof = title.get("proof");
    if (
      (pilot ? owner!==user.uid || membership.get("ownerId")!==owner : membership.get("state") !== "active" ||
      !members.includes(user.uid) ||
      !members.includes(owner)) ||
      title.get("ownerId") !== owner ||
      task.get("status") !== "done" ||
      (owner !== user.uid && !task.get("titleVisible")) ||
      !proof ||
      proof.expires <= Date.now()
    )
      return denied();
    return Response.json(
      { photo: await readPhoto(db, owner, proof.id) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
