import { randomBytes, createHash } from "node:crypto";
import type {
  Firestore,
  Transaction,
  DocumentData,
} from "firebase-admin/firestore";
export class Invalid extends Error {}
export function requireThat(
  condition: unknown,
  message = "Unavailable or expired. Refresh and try again.",
): asserts condition {
  if (!condition) throw new Invalid(message);
}
export function key(value: unknown) {
  requireThat(typeof value === "string" && /^[\w-]{1,128}$/.test(value));
  return value;
}
export const digest = (values: string[]) =>
  createHash("sha256").update(JSON.stringify(values)).digest("hex");
export const blockKey = (a: string, b: string) => digest([a, b]);
export const groups = () => process.env.V2_GROUPS !== "off";
export const discover = () => process.env.V2_DISCOVERY === "on";
export const hour = 3600000;
export function clean(value: unknown, max: number) {
  requireThat(
    typeof value === "string" &&
      value.trim().length > 0 &&
      value.length <= max &&
      !/[@<>]|https?|www\.|\w+\.\w{2,}|(?:\d[\s().+-]*){7}|[\u0000-\u001f]/i.test(
        value.normalize("NFKC"),
      ),
    "Use plain text without contact details, links or line breaks.",
  );
  return value.trim();
}
export async function loadCircle(
  db: Firestore,
  tx: Transaction,
  uid: string,
  id?: string,
) {
  if (!id) return null;
  const circle = (await tx.get(db.doc("circles/" + key(id)))).data();
  requireThat(circle?.ids.includes(uid));
  return circle;
}
// Call before any writes in account deletion or blocking.
export async function leave(
  db: Firestore,
  tx: Transaction,
  uid: string,
  profile: DocumentData,
) {
  const id = profile.circle;
  const circle = await loadCircle(db, tx, uid, id);
  if (!circle) return;
  const ids: string[] = circle.ids.filter((x: string) => x !== uid);
  const users = await tx.getAll(...ids.map((x) => db.doc("users/" + x)));
  const ref = db.doc("circles/" + id);
  requireThat(users.every((u) => u.get("circle") === id));
  if (ids.length < 2) tx.delete(ref);
  else
    tx.set(ref, {
      ids,
      version: circle.version + 1,
      joined: Object.fromEntries(ids.map((x) => [x, circle.joined[x]])),
    });
  for (const user of users)
    tx.update(user.ref, {
      circle: ids.length < 2 ? null : id,
      epoch: (user.get("epoch") ?? 0) + 1,
    });
  tx.update(db.doc("users/" + uid), {
    circle: null,
    epoch: (profile.epoch ?? 0) + 1,
  });
}
export async function propose(
  db: Firestore,
  tx: Transaction,
  uid: string,
  me: DocumentData,
  data: DocumentData,
) {
  const now = Date.now();
  const token = data.code ? key(data.code) : null;
  const ticket = token ? await tx.get(db.doc("circleCodes/" + token)) : null;
  if (ticket) requireThat(ticket.get("expires") > now);
  const peer = key(ticket ? ticket.get("uid") : data.target);
  requireThat(peer !== uid);
  const other = (await tx.get(db.doc("users/" + peer))).data();
  requireThat(other && !other.deleting && !other.suspended && !me.suspended);
  if (ticket)
    requireThat(
      other.invite === token && ticket.get("epoch") === (other.epoch ?? 0),
    );
  const host = token ? other : me,
    guest = token ? me : other;
  const hostId = token ? peer : uid,
    guestId = token ? uid : peer;
  requireThat(!guest.circle, "Only a Solo member can join.");
  const circle = await loadCircle(db, tx, hostId, host.circle);
  const ids: string[] = circle?.ids ?? [hostId];
  requireThat(ids.length < 5 && (!circle || groups()), "Circle cannot expand.");
  const mode = circle ? "Group" : data.mode === "Group" ? "Group" : "Duo";
  if (mode === "Group") requireThat(groups());
  if (!ticket) {
    const listing = other.listing;
    requireThat(
      discover() &&
        me.adult &&
        listing?.expires > now &&
        other.adult &&
        (listing.mode === "Both" || listing.mode === mode),
    );
  }
  const members = [...ids, guestId];
  const refs = members.map((id) => db.doc("users/" + id));
  const profiles = await tx.getAll(...refs);
  requireThat(
    profiles.every(
      (p) => p.exists && !p.get("deleting") && !p.get("suspended"),
    ),
  );
  if (!ticket)
    requireThat(
      profiles.every((p) => p.get("adult")),
      "Each member must confirm adult eligibility in Profile.",
    );
  const blocks = await tx.getAll(
    ...ids.flatMap((id) =>
      [blockKey(id, guestId), blockKey(guestId, id)].map((k) =>
        db.doc("blocks/" + k),
      ),
    ),
  );
  requireThat(blocks.every((b) => !b.exists));
  const ref = db.doc("requests/" + digest([hostId, guestId].sort()));
  const old = await tx.get(ref);
  requireThat(
    !old.exists || old.get("expires") <= now,
    "Already pending or in cooldown.",
  );
  const day = Math.floor(now / (24 * hour));
  const count = me.requestDay === day ? me.requestCount : 0;
  requireThat(count < 5, "Daily limit reached.");
  const sentField = ticket ? "inviteSent" : "discoverSent";
  tx.update(db.doc("users/" + uid), {
    ...(me.pilotStudy ? { ["pilotStudy." + sentField]: (me.pilotStudy[sentField] ?? 0) + 1 } : {}),
    requestDay: day,
    requestCount: count + 1,
  });
  tx.set(ref, {
    members,
    sender: uid,
    guest: guestId,
    approvals: [uid],
    mode,
    aliases: profiles.map((p) => p.get("alias") || "Study buddy"),
    message: clean(data.message, 200),
    epochs: profiles.map((p) => p.get("epoch") ?? 0),
    circle: host.circle || null,
    version: circle?.version ?? 0,
    nonce: randomBytes(12).toString("hex"),
    expires: now + 72 * hour,
    publicMatch: !ticket,
    studyStart: me.pilotStudy?.start ?? null,
  });
  if (ticket) tx.delete(ticket.ref);
}
export async function respond(
  db: Firestore,
  tx: Transaction,
  uid: string,
  data: DocumentData,
) {
  const ref = db.doc("requests/" + key(data.id));
  const r = (await tx.get(ref)).data();
  requireThat(
    r &&
      r.nonce === data.nonce &&
      r.members.includes(uid) &&
      r.expires > Date.now(),
  );
  if (data.action === "dismiss") {
    tx.set(ref, { expires: Date.now() + 24 * hour, members: [] });
    return;
  }
  requireThat(!r.approvals.includes(uid));
  const ids: string[] = r.members;
  requireThat(
    ids.length >= 2 &&
      ids.length <= 5 &&
      new Set(ids).size === ids.length &&
      (ids.length === 2 || groups()),
  );
  const users = await tx.getAll(...ids.map((x) => db.doc("users/" + x)));
  requireThat(
    users.every(
      (u, i) =>
        u.exists &&
        !u.get("deleting") &&
        !u.get("suspended") &&
        (u.get("epoch") ?? 0) === r.epochs[i] &&
        (u.get("circle") || null) === (u.id === r.guest ? null : r.circle),
    ),
    "Roster changed. Dismiss this request.",
  );
  if (r.publicMatch)
    requireThat(
      discover() &&
        users.every((u) => u.get("adult")) &&
        users.at(-1)?.get("listing")?.expires > Date.now(),
    );
  const blocks = await tx.getAll(
    ...ids
      .slice(0, -1)
      .flatMap((x) =>
        [blockKey(x, r.guest), blockKey(r.guest, x)].map((k) =>
          db.doc("blocks/" + k),
        ),
      ),
  );
  requireThat(blocks.every((b) => !b.exists));
  const prior = await loadCircle(db, tx, ids[0], r.circle);
  requireThat(
    (prior?.version ?? 0) === r.version &&
      (!prior || prior.ids.length === ids.length - 1),
  );
  const approvals = [...r.approvals, uid];
  if (!ids.every((x) => approvals.includes(x))) {
    tx.update(ref, { approvals });
    return;
  }
  const circle = r.circle
    ? db.doc("circles/" + r.circle)
    : db.collection("circles").doc();
  const now = Date.now();
  tx.set(circle, {
    version: r.version + 1,
    ids,
    joined: Object.fromEntries(ids.map((x) => [x, prior?.joined[x] ?? now])),
  });
  for (const user of users) {
    const study = user.get("pilotStudy");
    const field = r.publicMatch ? "discoverAccepted" : "inviteAccepted";
    const conversion = user.id === r.sender && study && study.start === r.studyStart;
    tx.update(user.ref, {
      ...(conversion ? { ["pilotStudy." + field]: (study[field] ?? 0) + 1 } : {}),
      ...(study?.solo && study.firstMatchHours === undefined
        ? { "pilotStudy.firstMatchHours": Math.max(0, now - study.start) / hour }
        : {}),
      circle: circle.id,
      epoch: (user.get("epoch") ?? 0) + 1,
      listing: null,
      invite: null,
    });
  }
  tx.delete(ref);
}
