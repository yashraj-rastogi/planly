import { studyWindow } from "../../../lib/v2/study";
import { pilot, workspace } from "../../../lib/v2/config";
import { guard } from "../../../lib/guard";
import { upload } from "../../../lib/proofs";
import { sweep } from "../../../lib/sweep";
import { createHash } from "node:crypto";
import { FieldValue, type DocumentData } from "firebase-admin/firestore";
import { firebaseAdmin } from "../../../lib/firebase-admin";
import { localDay, shift, weekday } from "../../../lib/dates";

class Problem extends Error {
  constructor(
    public status: number,
    message: string,
    public revision?: number,
  ) {
    super(message);
  }
}
function fail(status: number, message: string, revision?: number): never {
  throw new Problem(status, message, revision);
}
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const valid = (id: unknown) =>
  typeof id === "string" && /^[\w-]{1,100}$/.test(id);
const proofPhotoPattern =
  /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
const MAX_PROOF_DATA_URL_LENGTH = 350_000;
function fields(d: DocumentData) {
  const { priority, titleVisible } = d;
  const title = typeof d.title === "string" ? d.title.trim() : "";
  const category = typeof d.category === "string" ? d.category.trim() : "";
  if (
    !title ||
    title.length > 120 ||
    !category ||
    category.length > 30 ||
    !["high", "medium", "low"].includes(priority) ||
    typeof titleVisible !== "boolean"
  )
    fail(400, "Check the task title, category, visibility and priority.");
  return { title, category, priority, titleVisible };
}
export async function POST(req: Request) {
  try {
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) fail(401, "Sign in again.");
    const { auth, db } = firebaseAdmin();
    const { uid } = await auth
      .verifyIdToken(token, true)
      .catch(() => fail(401, "Sign in again."));
    const data = await req.json().catch(() => null);
    if (
      !data ||
      !valid(data.pairId) ||
      !valid(data.requestId) ||
      !Number.isSafeInteger(data.expectedRevision) ||
      data.expectedRevision < 0 ||
      typeof data.date !== "string"
    )
      fail(400, "Invalid plan request.");
    const {
      action,
      date,
      pairId,
      requestId,
      expectedRevision,
      taskId,
      routineId,
    } = data;
    const blocked = await guard(
      req,
      db,
      uid,
      action === "proof" ? "photo" : "write",
    );
    if (blocked) return blocked;
    if (pilot && pairId !== uid) fail(403, "Private plan.");
    const pair = db.collection(workspace).doc(pairId),
      me = db.collection("users").doc(uid);
    const tasks = pair.collection("tasks"),
      titles = pair.collection("taskTitles"),
      routines = me.collection("routines");
    const receipt = pair.collection("receipts").doc(uid + "_" + requestId),
      digest = hash(
        JSON.stringify(
          Object.fromEntries(
            Object.keys(data)
              .sort()
              .map((key) => [key, data[key]]),
          ),
        ),
      );
    const now = FieldValue.serverTimestamp();
    if (action === "sweep") {
      const member = await pair.get();
      if (
        pilot
          ? member.get("ownerId") !== uid
          : member.get("state") !== "active" ||
            !member.get("memberIds")?.includes(uid)
      )
        fail(403, "Pair unavailable.");
      await sweep(db, uid, pairId);
      return Response.json({ ok: true });
    }
    const result = await db.runTransaction(async (tx) => {
      const [membership, profile, prior] = await tx.getAll(pair, me, receipt);
      if (
        pilot
          ? membership.get("ownerId") !== uid ||
            !profile.exists ||
            profile.get("deleting")
          : membership.get("state") !== "active" ||
            !membership.get("memberIds")?.includes(uid) ||
            profile.get("pairId") !== pairId
      )
        fail(403, "This pair is no longer active.");
      if (prior.exists) {
        if (
          prior.get("hash") !== digest &&
          prior.get("hash") !== hash(JSON.stringify(data))
        )
          fail(409, "Request ID already used.");
        return prior.get("result");
      }
      const today = localDay(profile.get("timezone"));
      if (date !== today && date !== shift(today))
        fail(409, "Choose today or tomorrow.");
      const day = pair.collection("days").doc(uid + "_" + date);
      const current = (await tx.get(day)).data();
      const revision = current?.revision ?? 0;
      if (
        (current?.rest && action !== "rest" && action !== "drop") ||
        current?.finalized ||
        revision !== expectedRevision
      )
        fail(
          409,
          "Plan changed. Review the latest draft before retrying.",
          revision,
        );
      const ids: string[] = [];
      const patch: DocumentData = {};
      const committed = !!current?.committedAt;
      const originals: string[] = current?.originalIds ?? [];
      if (
        ["tick", "rest", "commit", "replace", "pull", "drop"].includes(
          action,
        ) &&
        date !== today
      )
        fail(409, "Only today can be changed this way.", revision);
      if (committed && ["rest", "commit", "reconcile"].includes(action))
        fail(409, "Already committed.", revision);
      const active = async () =>
        (
          await tx.get(
            tasks.where("ownerId", "==", uid).where("date", "==", date),
          )
        ).docs.filter((d) => ["planned", "done"].includes(d.get("status")));
      function adjust(id: string, delta: number) {
        if (!committed) return;
        const key = originals.includes(id) ? "doneCount" : "extraDone";
        patch[key] = (current?.[key] ?? 0) + delta;
      }
      let addedTask = false;
      function save(
        id: string,
        input: DocumentData,
        source: string | null,
        editing = false,
        lineage: { sourceTaskId: string; backlogSince: string } | null = null,
      ) {
        if (!editing) addedTask = true;
        const f = fields(input);
        const shared = {
          ...f,
          title: f.titleVisible ? f.title : null,
          ownerId: uid,
          date,
          routineId: source,
          revision: revision + 1,
          updatedAt: now,
        };
        if (editing)
          tx.update(tasks.doc(id), {
            ...shared,
            ...(committed ? { changedAfterCommit: true } : {}),
            ...(!f.titleVisible ? { proofPhoto: null, proofUrl: null } : {}),
          });
        else
          tx.create(tasks.doc(id), {
            ...shared,
            ...lineage,
            ...(pilot
              ? {
                  sharedCircle:
                    data.shareEpoch === (profile.get("epoch") ?? 0)
                      ? (profile.get("circle") ?? null)
                      : null,
                }
              : {}),
            status: "planned",
            doneAt: null,
            createdAt: now,
            addedAfterCommit: committed,
            changedAfterCommit: false,
          });
        tx.set(
          titles.doc(id),
          { ownerId: uid, title: f.title, date },
          { merge: true },
        );
        ids.push(id);
      }
      if (action === "pull" || action === "drop") {
        const source = data.sourceTaskId;
        if (!valid(source)) fail(400, "Invalid source task.");
        const entry = pair.collection("backlog").doc(source);
        const row = (await tx.get(entry)).data();
        if (!row || row.ownerId !== uid || row.sourceTaskId !== source)
          fail(403, "Backlog item unavailable.");
        if (row.state !== "open")
          fail(409, "This item has already been handled.", revision);
        if (action === "drop") {
          tx.update(entry, { state: "dropped" });
          const result = { revision, ids: [source] };
          tx.create(receipt, {
            hash: digest,
            operation: action,
            result,
            createdAt: now,
          });
          return result;
        }
        const [original, secret] = await tx.getAll(
          tasks.doc(source),
          titles.doc(source),
        );
        if (
          original.get("ownerId") !== uid ||
          secret.get("ownerId") !== uid ||
          original.get("status") !== "missed" ||
          original.get("date") >= today
        )
          fail(409, "The source task is unavailable.", revision);
        const next = tasks.doc();
        save(
          next.id,
          { ...original.data(), title: secret.get("title") },
          null,
          false,
          { sourceTaskId: source, backlogSince: row.backlogSince },
        );
        tx.update(entry, { state: "pulled", nextTaskId: next.id });
      } else if (action === "commit") {
        const rows = await active();
        if (!rows.length) fail(409, "Add a task before committing.", revision);
        const privateDocs = await tx.getAll(
          ...rows.map((t) => titles.doc(t.id)),
        );
        const snapshot = rows.map((t, i) => ({
          id: t.id,
          title: privateDocs[i].get("title"),
          category: t.get("category"),
          priority: t.get("priority"),
        }));
        ids.push(...rows.map((t) => t.id));
        tx.create(pair.collection("commitments").doc(day.id), {
          ownerId: uid,
          date,
          committedAt: now,
          originals: snapshot,
        });
        Object.assign(patch, {
          committedAt: now,
          originalIds: ids,
          totalCount: ids.length,
          doneCount: rows.filter((t) => t.get("status") === "done").length,
          extraDone: 0,
        });
      } else if (action === "rest") {
        if (typeof data.rest !== "boolean" || data.rest === !!current?.rest)
          fail(409, "Review your current rest status.", revision);
        if (
          data.rest &&
          (await active()).some((t) => t.get("status") === "done")
        )
          fail(409, "Undo completed tasks before resting.", revision);
        patch.rest = data.rest;
      } else if (action === "add") save(tasks.doc().id, data, null);
      else if (
        ["edit", "remove", "tick", "replace", "proof"].includes(action)
      ) {
        if (!valid(taskId)) fail(400, "Invalid task.");
        const ref = tasks.doc(taskId),
          task = (await tx.get(ref)).data();
        if (
          !task ||
          task.ownerId !== uid ||
          task.date !== date ||
          !["planned", "done"].includes(task.status)
        )
          fail(403, "Task is unavailable.");
        if (action === "proof") {
          if (task.status !== "done" || date !== today)
            fail(409, "Only completed tasks today can have proof.", revision);
          const { proofPhoto, score } = data;
          if (
            score !== null &&
            (typeof score !== "number" ||
              !Number.isFinite(score) ||
              score < 0 ||
              score > 100000)
          )
            fail(400, "Score must be between 0 and 100000.");
          const keep = proofPhoto === "keep";
          if (
            !keep &&
            proofPhoto !== null &&
            (typeof proofPhoto !== "string" ||
              proofPhoto.length > MAX_PROOF_DATA_URL_LENGTH ||
              !proofPhotoPattern.test(proofPhoto))
          )
            fail(400, "Choose a compressed photo under 250 KB.");
          const proof = keep
            ? ((await tx.get(titles.doc(taskId))).get("proof") ?? null)
            : proofPhoto === null
              ? null
              : upload(db, tx, uid, proofPhoto);
          tx.update(titles.doc(taskId), {
            proof,
            proofPhoto: null,
            proofUrl: FieldValue.delete(),
          });
          tx.update(ref, {
            score,
            proofPhoto: null,
            proofUrl: FieldValue.delete(),
            proof: task.titleVisible ? proof : null,
            updatedAt: now,
            revision: revision + 1,
          });
          ids.push(taskId);
        } else if (action === "edit") {
          const secret = await tx.get(titles.doc(taskId));
          save(taskId, data, task.routineId, true);
          if (task.status === "done")
            tx.update(ref, {
              proofPhoto: null,
              proof: data.titleVisible ? (secret.get("proof") ?? null) : null,
              proofUrl: null,
            });
        } else if (action === "tick") {
          if (typeof data.done !== "boolean")
            fail(400, "Choose a completion state.");
          const delta = Number(data.done) - Number(task.status === "done");
          if (!delta) fail(409, "Task already updated.", revision);
          adjust(taskId, delta);
          if (!data.done)
            tx.update(titles.doc(taskId), {
              proof: null,
              proofPhoto: null,
              proofUrl: FieldValue.delete(),
            });
          tx.update(ref, {
            status: data.done ? "done" : "planned",
            doneAt: data.done ? now : null,
            score: null,
            proof: null,
            proofPhoto: null,
            proofUrl: null,
            updatedAt: now,
            revision: revision + 1,
          });
          ids.push(taskId);
        } else if (committed) {
          if (action === "replace" && !originals.includes(taskId))
            fail(409, "Only original goals can be replaced.", revision);
          if (task.status === "done") adjust(taskId, -1);
          tx.update(titles.doc(taskId), {
            proof: null,
            proofPhoto: null,
            proofUrl: FieldValue.delete(),
          });
          tx.update(ref, {
            status: "dropped",
            score: null,
            proof: null,
            proofPhoto: null,
            proofUrl: null,
            doneAt: null,
            updatedAt: now,
            revision: revision + 1,
          });
          ids.push(taskId);
          if (action === "replace") save(tasks.doc().id, data, null);
        } else if (action === "replace")
          fail(409, "This is still a draft.", revision);
        else {
          if (task.routineId)
            tx.update(ref, {
              status: "skipped",
              title: null,
              proof: null,
              proofPhoto: null,
              proofUrl: null,
              updatedAt: now,
              revision: revision + 1,
            });
          else tx.delete(ref);
          tx.delete(titles.doc(taskId));
          ids.push(taskId);
        }
      } else if (action === "reconcile") {
        const all = await tx.get(routines);
        const due = all.docs.filter(
          (r) =>
            r.get("startDate") <= date &&
            (!r.get("endDate") || r.get("endDate") >= date) &&
            r.get("weekdays").includes(weekday(date)),
        );
        const refs = due.map((r) =>
          tasks.doc(hash(JSON.stringify([uid, r.id, date]))),
        );
        if (!refs.length) return { revision, ids };
        const existing = await tx.getAll(...refs);
        existing.forEach((s, i) => {
          if (!s.exists) save(s.id, due[i].data(), due[i].id);
        });
        if (!ids.length) return { revision, ids };
      } else if (["routine", "changeRoutine", "endRoutine"].includes(action)) {
        if (action !== "routine" && !valid(routineId))
          fail(400, "Invalid routine.");
        const ref =
          action === "routine" ? routines.doc() : routines.doc(routineId);
        const old = action === "routine" ? null : (await tx.get(ref)).data();
        if (
          action !== "routine" &&
          (!old || old.endDate || old.revision !== data.routineRevision)
        )
          fail(409, "Routine changed. Review and retry.", revision);
        if (action === "endRoutine") {
          tx.update(ref, { endDate: today, revision: old!.revision + 1 });
        } else {
          const days = data.weekdays;
          if (
            !Array.isArray(days) ||
            !days.length ||
            days.length > 7 ||
            days.some((n) => !Number.isInteger(n) || n < 1 || n > 7)
          )
            fail(400, "Select at least one weekday.");
          tx.set(ref, {
            ...fields(data),
            weekdays: [...new Set(days)],
            startDate: old?.startDate ?? date,
            revision: (old?.revision ?? 0) + 1,
          });
        }
        ids.push(ref.id);
      } else fail(400, "Unsupported plan action.");
      const study = profile.get("pilotStudy");
      if (pilot && addedTask && study && !study.task && studyWindow(study.start, Date.now()).first)
        tx.update(me, { "pilotStudy.task": true });
      const answer = { revision: revision + 1, ids };
      tx.set(
        day,
        {
          ...(!current
            ? {
                date,
                ownerId: uid,
                committedAt: null,
                finalized: false,
                originalIds: [],
                rest: false,
                totalCount: 0,
                doneCount: 0,
                missedCount: 0,
                extraDone: 0,
              }
            : {}),
          ...patch,
          revision: answer.revision,
        },
        { merge: true },
      );
      tx.create(receipt, {
        hash: digest,
        operation: action,
        result: answer,
        createdAt: now,
      });
      return answer;
    });
    return Response.json(result);
  } catch (e) {
    if (e instanceof Problem)
      return Response.json(
        { error: e.message, revision: e.revision },
        { status: e.status },
      );
    return Response.json(
      { error: "Could not update the plan. Please retry." },
      { status: 503 },
    );
  }
}
