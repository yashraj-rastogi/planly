import { medianMatchHours, summarize, type Study } from "../../../lib/v2/study";
import { answer, totals, type Answer } from "../../../lib/v2/feedback";
import { randomBytes } from "node:crypto";
import { firebaseAdmin } from "../../../lib/firebase-admin";
import { guard } from "../../../lib/guard";
import { pilot } from "../../../lib/v2/config";
import { board } from "../../../lib/v2/board";
import { saveProfile, search } from "../../../lib/v2/directory";
import {
  Invalid,
  requireThat,
  key,
  leave,
  loadCircle,
  propose,
  respond,
  discover,
  groups,
  hour,
  blockKey,
  clean,
} from "../../../lib/v2/circles";
const json = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function POST(req: Request) {
  if (!pilot) return json({}, 404);
  try {
    const { auth, db } = firebaseAdmin();
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (\S+)$/)?.[1];
    const identity =
      token && (await auth.verifyIdToken(token, true).catch(() => null));
    if (!identity || identity.firebase.sign_in_provider !== "google.com")
      return json({ error: "Sign in again." }, 401);
    const uid = identity.uid;
    const moderator =
      identity.planlyModerator === true ||
      (process.env.FIREBASE_ADMIN_PROJECT_ID === "demo-planlyyy" &&
        process.env.V2_EMULATOR_MODERATOR === identity.email &&
        !!identity.email);
    const data = await req.json().catch(() => null);
    requireThat(
      data &&
        typeof data.action === "string" &&
        JSON.stringify(data).length < 4096,
      "Invalid request.",
    );
    const action = data.action;
    const blocked = await guard(
      req,
      db,
      uid,
      ["send", "code", "report", "signal"].includes(action) ? "pair" : "write",
    );
    if (blocked) return blocked;
    const result = await db.runTransaction(async (tx) => {
      const ref = db.doc("users/" + uid);
      const me = (await tx.get(ref)).data();
      requireThat(me && !me.deleting);
      if (action === "study") {
        requireThat(typeof data.enable === "boolean");
        if (!data.enable) tx.update(ref, { pilotStudy: null });
        else if (!me.pilotStudy)
          tx.update(ref, { pilotStudy: { start: Date.now(), solo: !me.circle } });
        return { ok: true };
      }
      if (action === "studyTotals") {
        requireThat(moderator, "Moderator access required.");
        const snapshot = await tx.get(db.collection("users")
          .where("pilotStudy.start", ">", 0).select("pilotStudy").limit(201));
        requireThat(snapshot.size <= 200, "Pilot exceeded 200 participants.");
        const rows = snapshot.docs.map(d => d.get("pilotStudy") as Study);
        return { median: medianMatchHours(rows), enrolled: rows.length, metrics: summarize(rows, Date.now()) };
      }
      const feedback = db.collection("pilotFeedback").doc(uid);
      if (action === "feedbackRead")
        return { response: (await tx.get(feedback)).data() ?? null };
      if (action === "feedbackRemove") {
        tx.delete(feedback);
        return { response: null };
      }
      if (action === "feedbackSave") {
        const circle = await loadCircle(db, tx, uid, me.circle);
        const response = answer(data.outcome, data.barrier, circle?.ids.length ?? 1);
        requireThat(response, "Choose an answer for both questions.");
        tx.set(feedback, response);
        return { response };
      }
      if (action === "feedbackTotals") {
        requireThat(moderator, "Moderator access required.");
        const snapshot = await tx.get(db.collection("pilotFeedback").limit(201));
        requireThat(snapshot.size <= 200, "Pilot exceeded 200 responses. Expand reporting before reviewing totals.");
        return totals(snapshot.docs.map(d => d.data() as Answer));
      }
      if (action === "state") {
        const pending = await tx.get(
          db
            .collection("requests")
            .where("members", "array-contains", uid)
            .limit(50),
        );
        const requests = pending.docs
          .filter((d) => d.get("expires") > Date.now())
          .map((d) => ({
            id: d.id,
            nonce: d.get("nonce"),
            approved: d.get("approvals").includes(uid),
            sender: d.get("sender"),
            message: d.get("message"),
            aliases: d.get("aliases"),
            mode: d.get("mode"),
          }));
        return {
          moderator,
          enrolled: !!me.pilotStudy,
          alias: me.alias || "",
          adult: !!me.adult,
          listing: me.listing?.expires > Date.now() ? me.listing : null,
          requests,
          discovery: discover(),
          groups: groups(),
          suspended: !!me.suspended,
          members: await board(db, tx, uid, me),
        };
      }
      if (action === "reports" || action === "resolve") {
        requireThat(moderator, "Moderator access required.");
        if (action === "reports") {
          const open = await tx.get(
            db.collection("reports").where("state", "==", "open").limit(20),
          );
          return {
            reports: open.docs.map((d) => ({
              id: d.id,
              reason: d.get("reason"),
              at: d.get("at"),
              target: d.get("target"),
            })),
          };
        }
        const report = db.doc("reports/" + key(data.id));
        const row = await tx.get(report);
        requireThat(row.get("state") === "open");
        const member = db.doc("users/" + key(row.get("target")));
        const peer = (await tx.get(member)).data();
        if (data.restrict === true && peer && !peer.deleting) {
          requireThat(member.id !== uid);
          await leave(db, tx, member.id, peer);
          tx.update(member, { suspended: true, listing: null, invite: null });
        }
        tx.update(report, {
          state: "reviewed",
          restricted: data.restrict === true,
          reviewedAt: Date.now(),
        });
        return { ok: true };
      }
      if (action === "search") return search(db, tx, uid, me, data);
      if (action === "profile") tx.update(ref, saveProfile(data, me));
      else if (action === "unlist") tx.update(ref, { listing: null });
      else if (action === "code") {
        requireThat(!me.suspended && me.alias, "Save your profile first.");
        const code = randomBytes(12).toString("hex");
        if (me.invite) tx.delete(db.doc("circleCodes/" + me.invite));
        tx.create(db.doc("circleCodes/" + code), {
          uid,
          epoch: me.epoch ?? 0,
          expires: Date.now() + 24 * hour,
        });
        tx.update(ref, { invite: code });
        return { code };
      } else if (action === "revoke") {
        if (me.invite) tx.delete(db.doc("circleCodes/" + me.invite));
        tx.update(ref, { invite: null });
      } else if (action === "send") {
        requireThat(me.alias, "Save your profile first.");
        await propose(db, tx, uid, me, data);
      } else if (action === "accept" || action === "dismiss")
        await respond(db, tx, uid, data);
      else if (action === "leave") {
        requireThat(me.circle && data.circle === me.circle);
        await leave(db, tx, uid, me);
      } else if (action === "signal") {
        const target = key(data.target);
        const c = await loadCircle(db, tx, uid, me.circle);
        requireThat(
          !me.suspended &&
            target !== uid &&
            c?.ids.includes(target) &&
            ["Keep going", "Well done", "Ready to check in?"].includes(
              data.text,
            ),
        );
        tx.update(db.doc("circles/" + me.circle), {
          signals: {
            ...c!.signals,
            [target]: { text: data.text, at: Date.now() },
          },
        });
      } else if (action === "block" || action === "report") {
        const target = key(data.target);
        requireThat(target !== uid);
        const peer = await tx.get(db.doc("users/" + target));
        requireThat(peer.exists && !peer.get("deleting"));
        if (action === "report") {
          tx.create(db.collection("reports").doc(), {
            target,
            by: uid,
            reason: clean(data.reason, 280),
            state: "open",
            at: Date.now(),
          });
        } else {
          const requests = await tx.get(
            db.collection("requests").where("members", "array-contains", uid),
          );
          if (me.circle && me.circle === peer.get("circle"))
            await leave(db, tx, uid, me);
          for (const r of requests.docs)
            if (r.get("members").includes(target)) tx.delete(r.ref);
          tx.set(db.doc("blocks/" + blockKey(uid, target)), {
            by: uid,
            target,
          });
        }
      } else throw new Invalid("Unknown action.");
      return { ok: true };
    });
    return json(result);
  } catch (e) {
    return e instanceof Invalid
      ? json({ error: e.message }, 409)
      : json({ error: "Unable to update. Refresh and retry." }, 503);
  }
}
