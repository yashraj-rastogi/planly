import { studyWindow } from "../../../../lib/v2/study";
import { pilot, workspace } from "../../../../lib/v2/config";
import {guard} from "../../../../lib/guard";
import { randomInt } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { firebaseAdmin } from "../../../../lib/firebase-admin";
import { alphabet, invite } from "../../../../lib/invite";

class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
function fail(status: number, message: string): never {
  throw new Problem(status, message);
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  try {
    const { action } = await params;
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return fail(401, "Sign in to continue.");
    const { auth, db } = firebaseAdmin();
    const user = await auth
      .verifyIdToken(token, true)
      .catch(() => fail(401, "Please sign in again."));
    if (user.firebase.sign_in_provider !== "google.com")
      fail(403, "Use Google to sign in.");
    const { uid } = user;
    const blocked=await guard(req,db,uid,["join","create","rotate"].includes(action)?"pair":"write");if(blocked)return blocked;
    const body = await req.text();
    const data = body
      ? await Promise.resolve()
          .then(() => JSON.parse(body))
          .catch(() => fail(400, "Invalid request."))
      : {};
    if (!data || typeof data !== "object" || Array.isArray(data))
      fail(400, "Invalid request.");
    const me = db.collection("users").doc(uid);
    const now = FieldValue.serverTimestamp();
    const result = await db.runTransaction(async (tx) => {
      const profile = (await tx.get(me)).data();
      if ((await tx.get(db.collection("deletions").doc(uid))).exists) {
        if (action === "session" || action === "membership")
          return { deleting: true };
        fail(409, "Finish account deletion first.");
      }
      if(pilot && action!=="session")fail(409,"Use Circle in this build.");
      if (action === "membership") return { pairId: profile?.pairId ?? null };
      if (action === "session") {
        if(pilot){
          const plan=db.collection(workspace).doc(uid);
          const snap=await tx.get(plan);
          if(profile?.pairId && (snap.get("sourcePair")!==profile.pairId || !snap.get("complete")))fail(409,"Finish staging import first.");
          const study = profile?.pilotStudy;
          if (study && !study.returned && studyWindow(study.start, Date.now()).seventh)
            tx.update(me, { "pilotStudy.returned": true });
          if(!snap.exists)tx.create(plan,{ownerId:uid,createdAt:now});
        }
        if (!profile) {
          const timezone = data.timezone;
          if (typeof timezone !== "string" || timezone.length > 80)
            fail(400, "Invalid timezone.");
          try {
            new Intl.DateTimeFormat("en", { timeZone: timezone });
          } catch {
            fail(400, "Invalid timezone.");
          }
          tx.create(me, {
            displayName: user.name || "Study partner",
            photoURL: user.picture || null,
            email: user.email || "",
            timezone,
            createdAt: now,
            defaultTitleVisible: !pilot,
            pairId: null,
          });
        }
        return { ready: true };
      }
      if (!profile) fail(409, "Reload to set up your profile.");
      const member = {
        displayName: profile.displayName,
        photoURL: profile.photoURL ?? null,
        timezone: profile.timezone,
      };
      const invites = db.collection("invites"),
        pairs = db.collection("pairs");
      if (action === "leave") {
        const { pairId, requestId } = data;
        if (
          typeof pairId !== "string" ||
          !/^[a-zA-Z0-9_-]{1,100}$/.test(pairId) ||
          typeof requestId !== "string" ||
          !/^[a-zA-Z0-9_-]{1,100}$/.test(requestId)
        )
          fail(400, "Confirm the pair and request ID.");
        const ref = pairs.doc(pairId),
          archive = db.collection("closedPairs").doc(pairId);
        const prior = (await tx.get(archive)).data();
        if (prior?.requestId === requestId && prior?.caller === uid)
          return { closed: pairId };
        const pair = (await tx.get(ref)).data();
        if (!pair || profile.pairId !== pairId || !pair.memberIds.includes(uid))
          fail(403, "You are no longer in this pair.");
        if (data.expectedState && data.expectedState !== pair.state)
          fail(409, "Membership changed. Review the pair before leaving.");
        const users = await tx.getAll(
          ...pair.memberIds.map((id: string) => db.collection("users").doc(id)),
        );
        for (const u of users)
          if (u.get("pairId") === pairId) tx.update(u.ref, { pairId: null });
        tx.create(archive, {
          ownerIds: pair.memberIds,
          requestId,
          caller: uid,
          closedAt: now,
          cleanupPending: true,
        });
        tx.update(ref, { memberIds: [], members: {}, state: "closed" });
        tx.update(invites.doc(pair.inviteCode), { used: true });
        return { closed: pairId };
      }
      if (action === "join") {
        const code = invite(data.code);
        if (!code) fail(400, "Enter a valid six-character code.");
        const ticket = invites.doc(code),
          record = (await tx.get(ticket)).data();
        if (!record) fail(404, "Unknown invite code.");
        if (record.createdBy === uid)
          fail(403, "You cannot join your own invite.");
        if (record.used)
          fail(409, "This invite has already been used or replaced.");
        if (record.expiresAt.toMillis() <= Date.now())
          fail(404, "This invite has expired.");
        if (profile.pairId)
          fail(409, "You already have a pair or pending invite.");
        const ref = pairs.doc(record.pairId),
          pair = (await tx.get(ref)).data();
        if (
          !pair ||
          pair.state !== "waiting" ||
          pair.inviteCode !== code ||
          pair.memberIds.length !== 1 ||
          pair.memberIds[0] !== record.createdBy
        )
          fail(409, "Invite unavailable.");
        tx.update(ref, {
          state: "active",
          pairedAt: now,
          memberIds: [record.createdBy, uid],
          members: { ...pair.members, [uid]: member },
        });
        tx.update(ticket, { used: true });
        tx.update(me, { pairId: ref.id });
        return { pairId: ref.id };
      }
      if (action !== "create" && action !== "rotate")
        fail(404, "Unknown operation.");
      if (action === "create" && profile.pairId)
        fail(409, "You already have a pair or pending invite.");
      if (
        action === "rotate" &&
        (!profile.pairId ||
          (data.pairId !== undefined && data.pairId !== profile.pairId))
      )
        fail(403, "Select your pending invite.");
      const ref = action === "create" ? pairs.doc() : pairs.doc(profile.pairId);
      const old = action === "rotate" ? (await tx.get(ref)).data() : null;
      if (
        action === "rotate" &&
        (!old ||
          old.state !== "waiting" ||
          old.memberIds[0] !== uid ||
          (data.code !== undefined && old.inviteCode !== data.code))
      )
        fail(409, "Invite changed. Refresh and retry.");
      for (let i = 0; i < 8; i++) {
        const code = Array.from(
          { length: 6 },
          () => alphabet[randomInt(alphabet.length)],
        ).join("");
        const ticket = invites.doc(code);
        if ((await tx.get(ticket)).exists) continue;
        const expiresAt = Timestamp.fromMillis(Date.now() + 7 * 86400000);
        tx.create(ticket, {
          createdBy: uid,
          pairId: ref.id,
          used: false,
          expiresAt,
        });
        const fields = { inviteCode: code, inviteExpiresAt: expiresAt };
        if (old) {
          tx.update(invites.doc(old.inviteCode), { used: true });
          tx.update(ref, fields);
        } else {
          tx.create(ref, {
            ...fields,
            state: "waiting",
            memberIds: [uid],
            members: { [uid]: member },
            createdAt: now,
          });
          tx.update(me, { pairId: ref.id });
        }
        return {
          pairId: ref.id,
          inviteCode: code,
          expiresAt: expiresAt.toMillis(),
        };
      }
      fail(503, "Try creating a code again.");
    });
    if (result.closed) {
      // The same request may safely resume cleanup after a partial failure.
      const ref = db.collection("pairs").doc(result.closed);
      for (const name of ["contactProfiles", "nudges", "reactions"])
        await db.recursiveDelete(ref.collection(name));
      await db
        .collection("closedPairs")
        .doc(result.closed)
        .update({ cleanupPending: false });
    }
    return Response.json(result);
  } catch (e) {
    if (e instanceof Problem)
      return Response.json({ error: e.message }, { status: e.status });
    return Response.json(
      { error: "Service unavailable. Check your connection and try again." },
      { status: 503 },
    );
  }
}
