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
    const pair = db.collection("pairs").doc(pairId),
      me = db.collection("users").doc(uid);
    const tasks = pair.collection("tasks"),
      titles = pair.collection("taskTitles"),
      routines = me.collection("routines");
    const receipt = pair.collection("receipts").doc(uid + "_" + requestId),
      digest = hash(JSON.stringify(data));
    const now = FieldValue.serverTimestamp();
    const result = await db.runTransaction(async (tx) => {
      const [membership, profile, prior] = await tx.getAll(pair, me, receipt);
      if (
        membership.get("state") !== "active" ||
        !membership.get("memberIds")?.includes(uid) ||
        profile.get("pairId") !== pairId
      )
        fail(403, "This pair is no longer active.");
      if (prior.exists) {
        if (prior.get("hash") !== digest) fail(409, "Request ID already used.");
        return prior.get("result");
      }
      const today = localDay(profile.get("timezone"));
      if (date !== today && date !== shift(today))
        fail(409, "Choose today or tomorrow.");
      const day = pair.collection("days").doc(uid + "_" + date);
      const current = (await tx.get(day)).data();
      const revision = current?.revision ?? 0;
      if (
        current?.rest ||
        current?.committedAt ||
        current?.finalized ||
        revision !== expectedRevision
      )
        fail(
          409,
          "Plan changed. Review the latest draft before retrying.",
          revision,
        );
      const ids: string[] = [];
      function save(
        id: string,
        input: DocumentData,
        source: string | null,
        editing = false,
      ) {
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
            ...(!f.titleVisible ? { proofUrl: null } : {}),
          });
        else
          tx.create(tasks.doc(id), {
            ...shared,
            status: "planned",
            doneAt: null,
            createdAt: now,
            addedAfterCommit: false,
            changedAfterCommit: false,
          });
        tx.set(titles.doc(id), { ownerId: uid, title: f.title, date });
        ids.push(id);
      }
      if (action === "add") save(tasks.doc().id, data, null);
      else if (action === "edit" || action === "remove") {
        if (!valid(taskId)) fail(400, "Invalid task.");
        const ref = tasks.doc(taskId),
          task = (await tx.get(ref)).data();
        if (
          !task ||
          task.ownerId !== uid ||
          task.date !== date ||
          task.status !== "planned"
        )
          fail(403, "Task is unavailable.");
        if (action === "edit") save(taskId, data, task.routineId, true);
        else {
          if (task.routineId)
            tx.update(ref, {
              status: "skipped",
              title: null,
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
