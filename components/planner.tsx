"use client";
import { pilot, workspace } from "../lib/v2/config";
import { Reflection } from "./review";
import { Nudges, Reaction } from "./support";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type Timestamp,
} from "firebase/firestore";
import { apiFetch, firebaseClient } from "../lib/firebase-client";
import { localDay, toMidnight, shift, weekday, readable } from "../lib/dates";
import { useBatch } from "./batch";
import {
  copyableDraft,
  enqueueMutation,
  listQueue,
  removeQueueEntry,
  replayQueue,
  type QueueEntry,
  type QueuedAction,
  type SendResult,
} from "../lib/offline-queue";

type Props = {
  epoch?: number;
  partner?: { uid: string; zone: string; name: string };
  user: User;
  pairId: string;
  zone: string;
};
type Fields = {
  title: string;
  category: string;
  titleVisible: boolean;
  priority: string;
};
type Task = Fields & {
  id: string;
  routineId: string | null;
  status: string;
  proof?: { id: string; expires: number } | null;
  score?: number;
  addedAfterCommit: boolean;
  changedAfterCommit: boolean;
  createdAt: Timestamp;
};
type Routine = Fields & {
  id: string;
  weekdays: number[];
  revision: number;
  startDate: string;
  endDate?: string;
};
const priorities = ["high", "medium", "low"];
function order(a: Task, b: Task) {
  return (
    Number(a.addedAfterCommit ?? false) - Number(b.addedAfterCommit ?? false) ||
    priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
    a.createdAt.seconds - b.createdAt.seconds ||
    a.createdAt.nanoseconds - b.createdAt.nanoseconds ||
    a.id.localeCompare(b.id)
  );
}
const week = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const daily = [1, 2, 3, 4, 5, 6, 7];
const blank = {
  title: "",
  category: "",
  priority: "medium",
  titleVisible: !pilot,
};
let recent: { key: string; at: number; work: Promise<unknown> } | undefined;
function send(
  user: User,
  payload: {
    action: string;
    date: string;
    pairId: string;
    [key: string]: unknown;
  },
) {
  if (payload.action !== "sweep") return transmit(user, payload);
  const key = JSON.stringify([user.uid, payload.pairId, payload.date]);
  if (recent?.key === key && Date.now() - recent.at < 300000)
    return recent.work;
  const work = transmit(user, payload).catch((e) => {
    if (recent?.work === work) recent = undefined;
    throw e;
  });
  recent = { key, at: Date.now(), work };
  return work;
}
async function transmit(user: User, payload: object) {
  const res = await apiFetch("/api/plan", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + (await user.getIdToken()),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  return result;
}
async function sendWithStatus(
  user: User,
  payload: object,
): Promise<SendResult> {
  try {
    const res = await apiFetch("/api/plan", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (await user.getIdToken()),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const result = await res.json().catch(() => ({}));
    if (res.ok) {
      return { ok: true, revision: result.revision, ids: result.ids };
    }
    return {
      ok: false,
      status: res.status,
      error: result.error || "Could not update the plan.",
      revision: result.revision,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: "Offline or unreachable. Saved locally.",
      network: true,
    };
  }
}
function useOnline() {
  const [online, set] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  useEffect(() => {
    const up = () => set(true);
    const down = () => set(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}
export default function Planner(props: Props) {
  const today = useCalendar(props.zone);
  const online = useOnline();
  const [selection, choose] = useState("");
  const next = selection === shift(today);
  const { user, pairId } = props;
  const [failed, error] = useState(false);
  useEffect(() => {
    let live = true;
    function sync() {
      if (!navigator.onLine) return;
      send(user, {
        action: "sweep",
        pairId,
        date: today,
        expectedRevision: 0,
        requestId: crypto.randomUUID(),
      })
        .then(() => {
          if (live) error(false);
        })
        .catch(() => {
          if (live) error(true);
        });
    }
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    return () => {
      live = false;
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
    };
  }, [today, user, pairId]);
  const date = next ? shift(today) : today;
  return (
    <section className="planner">
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <div>
          <span className="eyebrow">{readable(date)}</span>
          <h1 className="plannerTitle">{next ? "Tomorrow" : "Today"}</h1>
        </div>
        <Link href="/partner">{pilot ? "My circle ↗" : "My partner ↗"}</Link>
      </div>
      {!online && (
        <div className="panel offlineBanner" role="status">
          <strong>Offline</strong> · Draft edits and ticks are saved on this
          device and sync when you reconnect. Commit, rest, routines and backlog
          require a connection.
        </div>
      )}
      <div className="tabs">
        {["Today", "Tomorrow"].map((v, i) => (
          <button
            className="button"
            aria-pressed={next === !!i}
            key={v}
            onClick={() => choose(i ? shift(today) : "")}
          >
            {v}
          </button>
        ))}
      </div>
      {failed && online && (
        <p role="alert">
          Past days could not sync.{" "}
          <button onClick={() => location.reload()}>Retry</button>
        </p>
      )}
      <Daily
        today={!next}
        localToday={today}
        online={online}
        key={date + today}
        {...props}
        date={date}
        onSwitchToday={() => choose("")}
      />
    </section>
  );
}
function Daily({
  user,
  pairId,
  date,
  today,
  localToday,
  online,
  zone,
  partner,
  epoch,
  onSwitchToday,
}: Props & {
  date: string;
  today: boolean;
  localToday: string;
  online: boolean;
  onSwitchToday: () => void;
}) {
  const [day, rev] = useState<Day>();
  const revision = day?.revision,
    committed = !!day?.committedAt,
    rest = !!day?.rest;
  const [replace, replacing] = useState(false);
  const [savedTasks, list] = useState<Task[]>();
  const [preview, show] = useState<{
    action: string;
    data: Record<string, unknown>;
  }>();
  const tasks = savedTasks?.flatMap((t) => {
    if (!preview || preview.data.taskId !== t.id) return [t];
    if (preview.action === "remove") return [];
    if (preview.action === "tick")
      return [{ ...t, status: preview.data.done ? "done" : "planned" }];
    return [{ ...t, ...preview.data } as Task];
  });
  const reactions = useBatch(
    pairId,
    "reactions",
    "kind",
    pilot ? [] : (savedTasks?.map((t) => t.id) ?? []),
  );
  const [proofs, links] = useState<Record<string, string>>({});
  const [titles, privateList] = useState<Record<string, string>>({});
  const [series, routines] = useState<Routine[]>();
  const [form, fill] = useState(blank);
  const [days, select] = useState<number[]>([]);
  const [target, edit] = useState<{
    task?: string;
    routine?: Routine;
    revision: number;
  }>();
  const [message, say] = useState("");
  const [busy, lock] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [confirm, setConfirm] = useState("");
  const [defaultVisible, visibility] = useState(true);
  const [retry, refresh] = useState(0);
  const uid = user.uid;
  const reloadQueue = useCallback(async () => {
    try {
      setQueue(await listQueue(uid, pairId));
    } catch {}
  }, [uid, pairId]);
  const flushing = useRef(false);
  const flushQueue = useCallback(
    async (includeFailed = false) => {
      if (!navigator.onLine || flushing.current) return;
      flushing.current = true;
      const pending = await listQueue(uid, pairId).catch(() => []);
      if (!pending.length) {
        flushing.current = false;
        setQueue([]);
        return;
      }
      setSyncing(true);
      try {
        const res = await replayQueue({
          uid,
          pairId,
          today: localToday,
          includeFailed,
          sendFn: (entry) =>
            sendWithStatus(user, {
              action: entry.action,
              ...entry.payload,
              date: entry.date,
              pairId: entry.pairId,
              requestId: entry.requestId,
              expectedRevision: entry.expectedRevision,
            }),
        });
        setQueue(res.entries);
        if (res.synced > 0) {
          say(
            res.synced === 1
              ? "Synced 1 offline change."
              : `Synced ${res.synced} offline changes.`,
          );
        }
      } finally {
        flushing.current = false;
        setSyncing(false);
      }
    },
    [uid, pairId, localToday, user],
  );
  useEffect(() => {
    let active = true;
    listQueue(uid, pairId)
      .then((items) => {
        if (!active) return;
        setQueue(items);
        if (online && items.some((q) => q.status === "pending")) {
          void flushQueue(false);
        }
      })
      .catch(() => {});
    const onFocus = () => {
      if (navigator.onLine) void flushQueue(false);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [uid, pairId, flushQueue, online]);
  useEffect(() => {
    const { db } = firebaseClient();
    const pair = doc(db, workspace, pairId),
      me = doc(db, "users", uid);
    function failure() {
      say("Unable to sync. Check your connection and retry.");
    }
    const own = (name: string) =>
      query(
        collection(pair, name),
        where("ownerId", "==", uid),
        where("date", "==", date),
      );
    const stop = [
      onSnapshot(
        me,
        (s) => {
          const show = s.data()?.defaultTitleVisible !== false;
          visibility(show);
          fill((f) =>
            f.title || f.category ? f : { ...f, titleVisible: show },
          );
        },
        failure,
      ),
      onSnapshot(
        doc(pair, "days", uid + "_" + date),
        (s) => rev((s.data() ?? { revision: 0 }) as Day),
        failure,
      ),
      onSnapshot(
        own("tasks"),
        (s) =>
          list(
            s.docs
              .map((d) => ({ ...d.data(), id: d.id }) as Task)
              .filter((t) => t.status !== "skipped")
              .sort(order),
          ),
        failure,
      ),
      onSnapshot(
        own("taskTitles"),
        (s) => {
          links(
            Object.fromEntries(
              s.docs.map((d) => [d.id, d.get("proof")?.id ?? ""]),
            ),
          );
          privateList(
            Object.fromEntries(s.docs.map((d) => [d.id, d.get("title")])),
          );
        },
        failure,
      ),
      onSnapshot(
        collection(me, "routines"),
        (s) =>
          routines(
            s.docs
              .map((d) => ({ ...d.data(), id: d.id }) as Routine)
              .filter((r) => !r.endDate),
          ),
        failure,
      ),
    ];
    return () => stop.forEach((fn) => fn());
  }, [uid, pairId, date, retry]);
  const lastRoutine = useRef("");
  useEffect(() => {
    if (
      !online ||
      rest ||
      committed ||
      revision === undefined ||
      !series?.length
    )
      return;
    const key = JSON.stringify([date, pairId, series, retry]);
    if (lastRoutine.current === key) return;
    lastRoutine.current = key;
    let live = true;
    send(user, {
      action: "reconcile",
      shareEpoch: epoch,
      date,
      pairId,
      requestId: crypto.randomUUID(),
      expectedRevision: revision,
    }).catch((e) => {
      if (lastRoutine.current === key) lastRoutine.current = "";
      if (live && !e.message.startsWith("Plan changed"))
        say("Routine sync failed. Retry to load scheduled tasks.");
    });
    return () => {
      live = false;
    };
  }, [
    online,
    rest,
    committed,
    revision,
    series,
    date,
    pairId,
    user,
    retry,
    epoch,
  ]);
  function reset() {
    replacing(false);
    fill({ ...blank, titleVisible: defaultVisible });
    select([]);
    edit(undefined);
    setConfirm("");
  }
  const queueable = new Set<string>(["add", "edit", "remove", "tick"]);
  function describeAction(
    action: string,
    data: Record<string, unknown>,
  ): string {
    if (typeof data.title === "string" && data.title.trim()) {
      return `${action === "add" ? "Add" : "Edit"}: ${data.title.trim()}`;
    }
    const id = typeof data.taskId === "string" ? data.taskId : "";
    const existing = tasks?.find((t) => t.id === id);
    const label = (id && titles[id]) || existing?.title || "Task";
    if (action === "tick") {
      return `${data.done ? "Mark done" : "Undo done"}: ${label}`;
    }
    if (action === "remove") return `Remove: ${label}`;
    if (action === "proof") return `Proof/score: ${label}`;
    return `${action}: ${label}`;
  }
  async function run(
    action: string,
    data: Record<string, unknown> = {},
    fromForm = false,
  ) {
    if (busy || revision === undefined) return;
    if (!online && !queueable.has(action)) {
      say("Reconnect to complete this action.");
      return;
    }
    if (fromForm && target && target.revision !== revision) {
      say(
        "Plan changed on another device. Review the current list before saving again.",
      );
      edit({ ...target, revision });
      return;
    }
    if (pilot) data = { ...data, shareEpoch: epoch };
    const requestId = crypto.randomUUID();
    const label = describeAction(action, data);
    if (!online && queueable.has(action)) {
      lock(true);
      try {
        await enqueueMutation({
          uid,
          pairId,
          date,
          expectedRevision: revision,
          requestId,
          action: action as QueuedAction,
          payload: data,
          label,
        });
        await reloadQueue();
        if (fromForm) reset();
        setConfirm("");
        say("Saved locally · Pending sync.");
      } finally {
        lock(false);
      }
      return;
    }
    lock(true);
    if (queueable.has(action)) show({ action, data });
    say("");
    try {
      const res = await sendWithStatus(user, {
        action,
        ...data,
        date,
        pairId,
        requestId,
        expectedRevision: revision,
      });
      if (res.ok) {
        if (fromForm) reset();
        setConfirm("");
        return;
      }
      if (res.network && queueable.has(action)) {
        await enqueueMutation({
          uid,
          pairId,
          date,
          expectedRevision: revision,
          requestId,
          action: action as QueuedAction,
          payload: data,
          label,
        });
        await reloadQueue();
        if (fromForm) reset();
        setConfirm("");
        say("Connection dropped · Saved locally as pending.");
        return;
      }
      say(res.error || "Could not save. Please retry.");
    } finally {
      show(undefined);
      lock(false);
    }
  }
  async function resolveEntry(
    entry: QueueEntry,
    mode: "apply" | "copy" | "discard",
  ) {
    if (mode === "discard") {
      await removeQueueEntry(entry.id);
      await reloadQueue();
      return;
    }
    if (mode === "copy") {
      const draft = copyableDraft(entry);
      if (draft) {
        onSwitchToday();
        fill(draft);
        edit(undefined);
        replacing(false);
        await removeQueueEntry(entry.id);
        await reloadQueue();
        say("Draft copied into Today. Review and save when ready.");
        document.getElementById("task-title")?.focus();
      }
      return;
    }
    if (mode === "apply" && revision !== undefined) {
      if (entry.date < localToday || !online) {
        say("Reconnect on a current day to apply this change.");
        return;
      }
      lock(true);
      try {
        const res = await sendWithStatus(user, {
          action: entry.action,
          ...entry.payload,
          date: entry.date,
          pairId: entry.pairId,
          requestId: crypto.randomUUID(),
          expectedRevision: revision,
        });
        if (res.ok) {
          await removeQueueEntry(entry.id);
          await reloadQueue();
          say("Applied offline change to the latest plan.");
        } else {
          say(res.error);
        }
      } finally {
        lock(false);
      }
    }
  }
  function start(item: Task | Routine, swap = false) {
    replacing(swap);
    const routine = "weekdays" in item;
    fill({
      title: routine ? item.title : (titles[item.id] ?? item.title),
      category: item.category,
      priority: item.priority,
      titleVisible: item.titleVisible,
    });
    select(routine ? item.weekdays : []);
    edit({
      task: routine ? undefined : item.id,
      routine: routine ? item : undefined,
      revision: revision!,
    });
    say("");
    document.getElementById("task-title")?.focus();
  }
  const upcoming = Array.from({ length: 7 }, (_, i) =>
    shift(
      target?.routine && target.routine.startDate > date
        ? target.routine.startDate
        : date,
      i,
    ),
  ).find((d) => days.includes(weekday(d)));
  return (
    <>
      {message && (
        <div className="panel" role="alert">
          {message}{" "}
          <button
            className="underline"
            onClick={() => {
              say("");
              refresh((v) => v + 1);
            }}
          >
            Refresh list
          </button>
        </div>
      )}
      {queue.length > 0 && (
        <section className="panel queuePanel" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Offline changes ({queue.length})</h2>
            {online &&
              queue.some(
                (q) => q.status === "pending" || q.status === "failed",
              ) && (
                <button
                  type="button"
                  className="button"
                  disabled={syncing || busy}
                  onClick={() => flushQueue(true)}
                >
                  {syncing ? "Syncing…" : "Retry sync"}
                </button>
              )}
          </div>
          {queue.map((entry) => {
            const draft = copyableDraft(entry);
            return (
              <article key={entry.id} className="draft">
                <div className="flags">
                  <span>
                    {entry.status === "pending"
                      ? "Pending"
                      : entry.status === "failed"
                        ? "Sync failed"
                        : entry.status === "conflict"
                          ? "Review changes"
                          : "Closed day"}
                  </span>
                  <span>{readable(entry.date)}</span>
                </div>
                <h3>{entry.label}</h3>
                {entry.error && <p>{entry.error}</p>}
                {entry.status === "conflict" && (
                  <>
                    <p>
                      Latest server plan is on revision {revision ?? "current"}.
                      Compare with the tasks below before applying or
                      discarding.
                    </p>
                    {entry.date >= localToday && (
                      <button
                        type="button"
                        className="button"
                        disabled={busy || !online}
                        onClick={() => resolveEntry(entry, "apply")}
                      >
                        Apply to latest
                      </button>
                    )}
                    {draft && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => resolveEntry(entry, "copy")}
                      >
                        Edit in form
                      </button>
                    )}
                  </>
                )}
                {entry.status === "closed" && draft && (
                  <button
                    type="button"
                    className="button"
                    disabled={busy}
                    onClick={() => resolveEntry(entry, "copy")}
                  >
                    Copy text to today
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => resolveEntry(entry, "discard")}
                >
                  {entry.status === "closed" ? "Dismiss" : "Discard"}
                </button>
              </article>
            );
          })}
        </section>
      )}
      {today && (
        <>
          <div className="scores">
            <Score name="You" day={day} items={tasks} date={date} zone={zone} />
            {partner && <PartnerDrafts compact pairId={pairId} {...partner} />}
          </div>
          {partner && (
            <Nudges compact uid={uid} pairId={pairId} partner={partner.uid} />
          )}
          {preview?.action === "add" && (
            <article className="draft" role="status">
              {String(preview.data.title)} · Saving…
            </article>
          )}
          {!rest && tasks?.some((t) => t.status !== "done") && (
            <Reflection uid={uid} date={date} />
          )}
          <BacklogCount uid={uid} pairId={pairId} />
          {!committed && day && tasks && (
            <div className="actions">
              {rest ? (
                <button
                  disabled={busy || !online}
                  className="button"
                  onClick={() => run("rest", { rest: false })}
                >
                  Undo rest
                </button>
              ) : confirm === "rest" ? (
                <>
                  <p>
                    Pause your drafts for today? You can resume before midnight.
                    Paused tasks won’t enter the backlog.
                  </p>
                  <button
                    disabled={busy || !online}
                    className="button"
                    onClick={() => run("rest", { rest: true })}
                  >
                    Confirm rest
                  </button>
                  <button onClick={() => setConfirm("")}>Cancel</button>
                </>
              ) : (
                <>
                  <button
                    className="button"
                    disabled={busy || !online || !tasks.length}
                    onClick={() => run("commit")}
                  >
                    Commit today
                  </button>
                  <button
                    className="button sky"
                    disabled={
                      busy || !online || tasks.some((t) => t.status === "done")
                    }
                    onClick={() => setConfirm("rest")}
                  >
                    Rest day
                  </button>
                  <p>
                    {online
                      ? "Commit once. Later additions count separately."
                      : "Connect to commit or declare rest."}
                  </p>
                </>
              )}
            </div>
          )}
        </>
      )}
      {!rest && (
        <div className="planGrid">
          <div>
            <div className="flex items-center justify-between mb-5">
              <h2>{committed ? "Original plan" : "My plan"}</h2>
              <small aria-live="polite">
                {committed ? "Committed" : (tasks?.length ?? 0) + " drafts"}
              </small>
            </div>
            {committed && <Originals uid={uid} pairId={pairId} date={date} />}
            <p className="visually-hidden" role="status">
              {!tasks ? "Loading your plan…" : ""}
            </p>
            {!tasks ? (
              <div
                className="skeleton"
                aria-busy="true"
                aria-hidden="true"
                inert
              >
                <article className="draft">
                  <span className="rank medium">Medium</span>
                  <h3>Loading planned task title</h3>
                  <p>Loading status and actions</p>
                </article>
                <article className="draft">
                  <span className="rank low">Low</span>
                  <h3>Loading second planned task</h3>
                  <p>Loading status and actions</p>
                </article>
              </div>
            ) : !tasks.length ? (
              <div className="empty">
                Nothing planned yet. Add your first task.
              </div>
            ) : (
              tasks.map((t, i) => {
                const title =
                  preview?.action === "edit" && preview.data.taskId === t.id
                    ? t.title
                    : (titles[t.id] ?? t.title);
                const taskLabel = title || t.category || "task";
                const pendingItem = queue.some(
                  (q) => q.date === date && q.payload.taskId === t.id,
                );
                return (
                  <article key={t.id} className="draft">
                    {t.addedAfterCommit && !tasks[i - 1]?.addedAfterCommit && (
                      <h2>Extras</h2>
                    )}
                    <div className="flex gap-2 flex-wrap">
                      <span className={"rank " + t.priority}>{t.priority}</span>
                      <span>{t.category}</span>
                    </div>
                    <h3>{title || "Loading title…"}</h3>
                    <Flags task={t} pending={pendingItem} />
                    {today && t.status === "done" && (
                      <ProofEditor
                        key={t.id}
                        taskId={t.id}
                        taskLabel={taskLabel}
                        savedPhoto={proofs[t.id]}
                        savedScore={t.score}
                        titleVisible={t.titleVisible}
                        busy={busy}
                        online={online}
                        onSave={(proofPhoto, score) =>
                          run("proof", {
                            taskId: t.id,
                            proofPhoto,
                            score,
                          })
                        }
                      />
                    )}
                    {!pilot && (
                      <Reaction
                        kind={reactions.values[t.id] ?? ""}
                        failed={reactions.failed}
                        pairId={pairId}
                        taskId={t.id}
                      />
                    )}
                    {today && t.status !== "dropped" && (
                      <button
                        className="tick"
                        aria-pressed={t.status === "done"}
                        aria-label={
                          (t.status === "done" ? "Undo done" : "Mark done") +
                          ": " +
                          taskLabel
                        }
                        disabled={busy}
                        onClick={() =>
                          run("tick", {
                            taskId: t.id,
                            done: t.status !== "done",
                          })
                        }
                      >
                        {t.status === "done" ? "Undo done" : "Mark done"}
                      </button>
                    )}
                    <p>
                      {t.titleVisible ? "Title shared" : "Private title"}
                      {t.routineId ? " · Recurring" : ""}
                    </p>
                    {t.status !== "dropped" && (
                      <>
                        {committed && day?.originalIds.includes(t.id) && (
                          <button
                            disabled={!title || busy || !online}
                            aria-label={"Replace goal: " + taskLabel}
                            onClick={() => start(t, true)}
                          >
                            Replace goal
                          </button>
                        )}
                        <button
                          disabled={!title || busy}
                          aria-label={"Edit: " + taskLabel}
                          onClick={() => start(t)}
                        >
                          Edit
                        </button>
                        {confirm === t.id && committed && (
                          <p>
                            {day?.originalIds.includes(t.id)
                              ? "Dropping this original leaves it in your total and counts it as unfinished."
                              : "This extra will stop counting toward extra completions."}
                          </p>
                        )}
                        {confirm === t.id ? (
                          <>
                            <button
                              disabled={busy}
                              onClick={() => run("remove", { taskId: t.id })}
                            >
                              {committed
                                ? "Confirm drop"
                                : t.routineId
                                  ? "Confirm skip"
                                  : "Confirm removal"}
                            </button>
                            <button onClick={() => setConfirm("")}>
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            aria-label={
                              (committed
                                ? "Drop"
                                : t.routineId
                                  ? "Skip this date"
                                  : "Remove") +
                              ": " +
                              taskLabel
                            }
                            onClick={() => setConfirm(t.id)}
                          >
                            {committed
                              ? "Drop"
                              : t.routineId
                                ? "Skip this date"
                                : "Remove"}
                          </button>
                        )}
                      </>
                    )}
                  </article>
                );
              })
            )}
            {!!series?.length && (
              <section className="series">
                <h2>My routines</h2>
                {series.map((r) => (
                  <article className="draft" key={r.id}>
                    <h3>{r.title}</h3>
                    <p>
                      {r.weekdays.length === 7
                        ? "Daily"
                        : week
                            .filter((_, i) => r.weekdays.includes(i + 1))
                            .join(", ")}
                    </p>
                    <button
                      disabled={busy || !online}
                      aria-label={"Edit routine: " + r.title}
                      onClick={() => start(r)}
                    >
                      Edit routine
                    </button>
                    {confirm === r.id ? (
                      <>
                        <p>
                          Existing drafts stay in your plan. Use Skip this date
                          to remove them separately.
                        </p>
                        <button
                          disabled={busy || !online}
                          onClick={() =>
                            run("endRoutine", {
                              routineId: r.id,
                              routineRevision: r.revision,
                            })
                          }
                        >
                          Confirm end
                        </button>
                        <button onClick={() => setConfirm("")}>Cancel</button>
                      </>
                    ) : (
                      <button
                        disabled={busy || !online}
                        aria-label={"End routine: " + r.title}
                        onClick={() => setConfirm(r.id)}
                      >
                        End routine
                      </button>
                    )}
                  </article>
                ))}
              </section>
            )}
          </div>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const r = target?.routine;
              run(
                r
                  ? "changeRoutine"
                  : target?.task
                    ? replace
                      ? "replace"
                      : "edit"
                    : days.length
                      ? "routine"
                      : "add",
                {
                  ...form,
                  weekdays: days,
                  routineId: r?.id,
                  routineRevision: r?.revision,
                  taskId: target?.task,
                },
                true,
              );
            }}
          >
            <h2>
              {target?.routine
                ? "Edit routine"
                : target
                  ? "Edit task"
                  : "Add a task"}
            </h2>
            {replace && (
              <p>
                This drops the original and adds a new extra. The original still
                counts toward your total.
              </p>
            )}
            <label htmlFor="task-title">Task title</label>
            <input
              id="task-title"
              required
              maxLength={120}
              placeholder="Solve two array problems"
              value={form.title}
              onChange={(e) => fill({ ...form, title: e.target.value })}
            />
            <label htmlFor="category">Category</label>
            <input
              id="category"
              required
              maxLength={30}
              placeholder="DSA"
              value={form.category}
              onChange={(e) => fill({ ...form, category: e.target.value })}
            />
            <label htmlFor="priority">Priority</label>
            <select
              id="priority"
              value={form.priority}
              onChange={(e) => fill({ ...form, priority: e.target.value })}
            >
              {priorities.map((p) => (
                <option key={p} value={p}>
                  {p[0].toUpperCase() + p.slice(1)}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={form.titleVisible}
                onChange={(e) =>
                  fill({ ...form, titleVisible: e.target.checked })
                }
              />
              {pilot
                ? "Allow this title in my circle"
                : "Show title to partner"}
            </label>
            {!form.titleVisible && (
              <p>
                {pilot
                  ? "Circle members can see the category on shared tasks."
                  : "Your partner still sees the category."}
              </p>
            )}
            {!target?.task && (
              <fieldset>
                <legend>Repeat</legend>
                {!target?.routine && (
                  <button
                    type="button"
                    aria-pressed={!days.length}
                    onClick={() => select([])}
                  >
                    Once
                  </button>
                )}
                <button
                  type="button"
                  aria-pressed={days.length === 7}
                  onClick={() => select(daily)}
                >
                  Daily
                </button>
                <div className="flex flex-wrap">
                  {week.map((name, i) => (
                    <button
                      type="button"
                      key={name}
                      aria-pressed={days.includes(i + 1)}
                      onClick={() =>
                        select(
                          days.includes(i + 1)
                            ? days.filter((d) => d !== i + 1)
                            : [...days, i + 1],
                        )
                      }
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {upcoming && <p>Next scheduled date · {readable(upcoming)}</p>}
                {target?.routine && (
                  <p>Changes apply to new occurrences only.</p>
                )}
              </fieldset>
            )}
            <button
              className="button"
              disabled={
                busy ||
                revision === undefined ||
                (!!target?.routine && !days.length) ||
                (!online && (days.length > 0 || !!target?.routine || replace))
              }
            >
              {busy
                ? "Saving…"
                : target
                  ? replace
                    ? "Confirm replacement"
                    : "Save changes"
                  : days.length
                    ? "Create routine"
                    : "Add task"}
            </button>
            {target && (
              <button type="button" onClick={reset}>
                Cancel
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}

type Day = {
  revision: number;
  committedAt?: Timestamp;
  originalIds: string[];
  doneCount: number;
  totalCount: number;
  extraDone: number;
  rest: boolean;
  finalized: boolean;
};
function useCalendar(zone: string) {
  const [today, set] = useState(() => localDay(zone));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function wake() {
      clearTimeout(timer);
      set(localDay(zone));
      timer = setTimeout(wake, toMidnight(zone) + 50);
    }
    timer = setTimeout(wake, toMidnight(zone) + 50);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [zone]);
  return today;
}
function Score({
  day,
  items,
  date,
  zone,
  name,
  closed = false,
}: {
  day?: Day;
  items?: Task[];
  date: string;
  zone: string;
  name: string;
  closed?: boolean;
}) {
  const total = day?.totalCount ?? 0,
    done = day?.doneCount ?? 0;
  const committed = !!day?.committedAt;
  const status = day?.rest
    ? "Rest day"
    : !committed
      ? items?.length
        ? "Planning"
        : "Not planned"
      : total && done === total
        ? "Completed"
        : closed
          ? "Missed"
          : done
            ? "In progress"
            : "Committed";
  const time = day?.committedAt?.toDate().toLocaleTimeString("en-IN", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <section className="score" aria-live="polite">
      <div className="flex flex-wrap justify-between gap-2">
        <strong>{name}</strong>
        <span>{readable(date)}</span>
      </div>
      {!day || !items ? (
        <p>Loading plan…</p>
      ) : (
        <>
          <b
            className={
              status === "Completed"
                ? "finished"
                : status === "Missed"
                  ? "missed"
                  : ""
            }
          >
            {status === "Completed"
              ? "✓ "
              : status === "Missed"
                ? "× "
                : day.rest
                  ? "☾ "
                  : "◷ "}
            {status}
          </b>
          {day.rest ? (
            <p>Drafts paused</p>
          ) : committed ? (
            <>
              <p>
                {done} of {total} committed ·{" "}
                {total ? Math.round((done / total) * 100) + "%" : "—"}
              </p>
              <progress
                aria-label={name + " commitment progress"}
                value={done}
                max={total || 1}
              />
              <div>
                {day.extraDone ?? 0} extra done · Committed at {time}
              </div>
            </>
          ) : (
            <p>
              {items.length} {items.length === 1 ? "draft" : "drafts"} ·{" "}
              {items.filter((t) => t.status === "done").length} done
              {closed ? " · Uncommitted" : ""}
            </p>
          )}
        </>
      )}
    </section>
  );
}
function Flags({
  task,
  closed = false,
  pending = false,
}: {
  task: Task;
  closed?: boolean;
  pending?: boolean;
}) {
  return (
    <div className="flags">
      {pending && <span>◷ Pending sync</span>}
      {task.status === "done" && <span className="finished">✓ Done</span>}
      {task.status === "dropped" && <span>× Dropped</span>}
      {(task.status === "missed" || (closed && task.status === "planned")) && (
        <span className="missed">× Missed</span>
      )}
      {task.addedAfterCommit && <span>+ Added after commit</span>}
      {task.changedAfterCommit && <span>✎ Changed after commit</span>}
    </div>
  );
}
export function PartnerDrafts({
  uid,
  zone,
  pairId,
  compact = false,
  name = "Partner",
}: {
  uid: string;
  zone: string;
  pairId: string;
  compact?: boolean;
  name?: string;
}) {
  const today = useCalendar(zone);
  const [chosen, pick] = useState(() => {
    const d = new URLSearchParams(location.search).get("date") ?? "";
    return !compact &&
      /^\d{4}-\d{2}-\d{2}$/.test(d) &&
      d < today &&
      Number.isFinite(Date.parse(d))
      ? d
      : "";
  });
  const date = chosen || today;
  return (
    <div className="partnerDrafts">
      {!compact && (
        <div className="daypick">
          <label htmlFor="partner-date">Study date</label>
          <input
            id="partner-date"
            type="date"
            max={today}
            value={date}
            onChange={(e) =>
              pick(e.target.value >= today ? "" : e.target.value)
            }
          />
          <button onClick={() => pick("")}>Today</button>
        </div>
      )}
      <SharedDay
        key={date}
        {...{ uid, zone, pairId, date, compact, name }}
        closed={date < today}
      />
    </div>
  );
}
function SharedDay({
  uid,
  zone,
  pairId,
  date,
  compact,
  name,
  closed,
}: {
  uid: string;
  zone: string;
  pairId: string;
  date: string;
  compact: boolean;
  name: string;
  closed: boolean;
}) {
  const [day, set] = useState<Day>();
  const [items, list] = useState<Task[]>();
  const reactions = useBatch(
    pairId,
    "reactions",
    "kind",
    items?.map((t) => t.id) ?? [],
  );
  const [failed, error] = useState(false);
  useEffect(() => {
    const pair = doc(firebaseClient().db, workspace, pairId);
    const stop = onSnapshot(
      doc(pair, "days", uid + "_" + date),
      (s) => set((s.data() ?? {}) as Day),
      () => error(true),
    );
    const unlisten = onSnapshot(
      query(
        collection(pair, "tasks"),
        where("ownerId", "==", uid),
        where("date", "==", date),
      ),
      (s) =>
        list(
          s.docs
            .map((d) => ({ ...d.data(), id: d.id }) as Task)
            .filter((t) => t.status !== "skipped")
            .sort(order),
        ),
      () => error(true),
    );
    return () => {
      stop();
      unlisten();
    };
  }, [uid, date, pairId]);
  if (failed)
    return (
      <button onClick={() => location.reload()}>Retry partner view</button>
    );
  return (
    <>
      <Score {...{ day, items, date, zone, name, closed }} />
      {!compact &&
        !day?.rest &&
        items?.map((t, i) => (
          <article className="draft" key={t.id}>
            {t.addedAfterCommit && !items[i - 1]?.addedAfterCommit && (
              <h2>Extras</h2>
            )}
            <span className={"rank " + t.priority}>{t.priority}</span>{" "}
            {t.category}
            <h3>{t.titleVisible ? t.title : "Private task"}</h3>
            <Flags task={t} closed={closed} />
            {t.status === "done" && (
              <div className="proofPartner">
                {t.score != null && <strong>Score · {t.score} </strong>}
                {t.titleVisible && t.proof && (
                  <RemoteProof
                    key={t.proof.id}
                    taskId={t.id}
                    alt={"Proof photo for " + (t.title || t.category)}
                  />
                )}
              </div>
            )}
            <Reaction
              kind={reactions.values[t.id] ?? ""}
              failed={reactions.failed}
              editable
              pairId={pairId}
              taskId={t.id}
            />
          </article>
        ))}
    </>
  );
}
function Originals({
  uid,
  pairId,
  date,
}: {
  uid: string;
  pairId: string;
  date: string;
}) {
  const [rows, set] = useState<(Fields & { id: string })[]>();
  const [failed, error] = useState(false);
  useEffect(
    () =>
      onSnapshot(
        doc(
          firebaseClient().db,
          workspace,
          pairId,
          "commitments",
          uid + "_" + date,
        ),
        (s) => set(s.get("originals")),
        () => error(true),
      ),
    [uid, pairId, date],
  );
  return (
    <details className="originals">
      <summary>View original wording · Only you</summary>
      {failed
        ? "Could not load the original plan."
        : !rows
          ? "Loading…"
          : rows.map((r) => (
              <p key={r.id}>
                <strong>{r.title}</strong> · {r.category} · {r.priority}
              </p>
            ))}
    </details>
  );
}
function BacklogCount({ uid, pairId }: { uid: string; pairId: string }) {
  const [count, set] = useState(0);
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(firebaseClient().db, workspace, pairId, "backlog"),
          where("ownerId", "==", uid),
          where("state", "==", "open"),
        ),
        (s) => set(s.size),
        () => set(0),
      ),
    [uid, pairId],
  );
  return count ? <Link href="/backlog">Backlog ({count}) ↗</Link> : null;
}
type Entry = {
  sourceTaskId: string;
  originalDate: string;
  backlogSince: string;
};
export function Backlog({ user, pairId, zone, epoch }: Omit<Props, "partner">) {
  const today = useCalendar(zone);
  return <Recovery key={today + pairId} {...{ user, pairId, today, epoch }} />;
}
function Recovery({
  epoch,
  user,
  pairId,
  today,
}: {
  user: User;
  pairId: string;
  epoch?: number;
  today: string;
}) {
  const [items, list] = useState<Entry[]>();
  const ids = items?.map((t) => t.sourceTaskId) ?? [];
  const titles = useBatch(pairId, "taskTitles", "title", ids, user.uid);
  const categories = useBatch(pairId, "tasks", "category", ids);
  const [day, update] = useState<Day>();
  const [message, say] = useState("");
  const [busy, lock] = useState(false);
  const [failed, error] = useState(false);
  const online = useOnline();
  const uid = user.uid;
  useEffect(() => {
    const pair = doc(firebaseClient().db, workspace, pairId);
    const stop = onSnapshot(
      query(
        collection(pair, "backlog"),
        where("ownerId", "==", uid),
        where("state", "==", "open"),
      ),
      (s) =>
        list(
          s.docs
            .map((d) => d.data() as Entry)
            .sort((a, b) => a.backlogSince.localeCompare(b.backlogSince)),
        ),
      () => error(true),
    );
    const off = onSnapshot(
      doc(pair, "days", uid + "_" + today),
      (s) => update((s.data() ?? { revision: 0 }) as Day),
      () => error(true),
    );
    if (navigator.onLine) {
      send(user, {
        action: "sweep",
        date: today,
        pairId,
        expectedRevision: 0,
        requestId: crypto.randomUUID(),
      }).catch(() => error(true));
    }
    return () => {
      stop();
      off();
    };
  }, [uid, user, pairId, today, online]);
  async function handle(action: string, sourceTaskId: string) {
    if (busy || !day) return;
    if (!navigator.onLine) {
      say("Reconnect to update your backlog.");
      return;
    }
    lock(true);
    say("");
    try {
      await send(user, {
        action,
        sourceTaskId,
        shareEpoch: epoch,
        date: today,
        pairId,
        expectedRevision: day.revision,
        requestId: crypto.randomUUID(),
      });
      say(action === "pull" ? "Added to Today." : "Dropped from backlog.");
    } catch (e) {
      say(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock(false);
    }
  }
  return (
    <section className="account">
      <div className="eyebrow">Only you</div>
      <h1>Backlog</h1>
      <p>Pull a task into today or drop it. Past scores stay the same.</p>
      {!online && (
        <div className="panel offlineBanner" role="status">
          <strong>Offline</strong> · Reconnect to pull or drop backlog items.
        </div>
      )}
      {day?.rest ? (
        <p>Undo rest in Today to pull a task.</p>
      ) : day?.committedAt ? (
        <p>New tasks count as extras today.</p>
      ) : null}
      <p role="status">{message}</p>
      {failed ? (
        <button onClick={() => location.reload()}>Could not sync. Retry</button>
      ) : !items ? (
        <div className="skeleton" aria-busy="true" aria-hidden="true" inert>
          <article className="draft">
            <span className="rank">Category</span>
            <h3>Loading backlog item</h3>
          </article>
        </div>
      ) : !items.length ? (
        <div className="empty">Backlog is clear</div>
      ) : (
        items.map((item) => (
          <BacklogRow
            key={item.sourceTaskId}
            {...{ item, today, handle }}
            title={titles.values[item.sourceTaskId]}
            category={categories.values[item.sourceTaskId]}
            failed={titles.failed || categories.failed}
            disabled={busy || !day || !online}
            rest={!!day?.rest}
          />
        ))
      )}
    </section>
  );
}
function BacklogRow({
  title,
  category,
  failed,
  today,
  item,
  disabled,
  rest,
  handle,
}: {
  title: string;
  category: string;
  failed: boolean;
  today: string;
  item: Entry;
  disabled: boolean;
  rest: boolean;
  handle: (action: string, id: string) => void;
}) {
  const [confirm, ask] = useState(false);
  const id = item.sourceTaskId;
  const age = Math.floor(
    (Date.parse(today) - Date.parse(item.backlogSince)) / 86400000,
  );
  return (
    <article className="draft">
      <span className="rank">{category}</span> {item.originalDate} · {age}{" "}
      {age === 1 ? "day" : "days"} in backlog
      {age > 7 && <strong className="block">Still relevant?</strong>}
      <h3>{failed ? "Could not load this task" : title || "Loading…"}</h3>
      {confirm ? (
        <>
          <p>Drop this item permanently from the backlog?</p>
          <button disabled={disabled} onClick={() => handle("drop", id)}>
            Confirm drop
          </button>
          <button onClick={() => ask(false)}>Cancel</button>
        </>
      ) : (
        <>
          <button
            className="button"
            disabled={disabled || rest || !title}
            aria-label={"Pull into today: " + (title || "task")}
            onClick={() => handle("pull", id)}
          >
            Pull into today
          </button>
          <button
            disabled={disabled}
            aria-label={"Drop: " + (title || "task")}
            onClick={() => ask(true)}
          >
            Drop
          </button>
        </>
      )}
    </article>
  );
}

function RemoteProof({ taskId, alt }: { taskId: string; alt: string }) {
  const [photo, set] = useState("");
  const [status, say] = useState("View photo");
  if (photo) return <ProofLightbox src={photo} alt={alt} />;
  return (
    <button
      type="button"
      disabled={status === "Loading…"}
      onClick={async () => {
        say("Loading…");
        try {
          const token = await firebaseClient().auth.currentUser?.getIdToken();
          const res = await apiFetch("/api/proof", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ taskId }),
          });
          if (!res.ok) throw Error();
          set((await res.json()).photo);
        } catch {
          say("Photo unavailable or expired. Retry");
        }
      }}
    >
      {status}
    </button>
  );
}
function ProofLightbox({ src, alt }: { src: string; alt: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className="proofThumbBtn"
        onClick={() => dialogRef.current?.showModal()}
      >
        {/* Private in-memory data URLs must stay out of the image optimizer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="proofThumb" loading="lazy" />
        <span>View proof photo</span>
      </button>
      <dialog
        ref={dialogRef}
        className="proofDialog"
        aria-label={alt}
        {...({ closedby: "any" } as Record<string, string>)}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="proofDialogBody">
          {/* Private in-memory data URLs must stay out of the image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className="proofFull" />
          <div className="flex justify-end">
            <button
              type="button"
              className="button dark"
              onClick={() => dialogRef.current?.close()}
            >
              Close
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

function ProofEditor({
  taskId,
  taskLabel,
  savedPhoto,
  savedScore,
  titleVisible,
  busy,
  online,
  onSave,
}: {
  taskId: string;
  taskLabel: string;
  savedPhoto?: string;
  savedScore?: number;
  titleVisible: boolean;
  busy: boolean;
  online: boolean;
  onSave: (proofPhoto: string | null, score: number | null) => void;
}) {
  return (
    <details className="reviewBox">
      <summary>
        Proof photo and score
        {savedPhoto ? " · Photo" : ""}
        {savedScore != null ? " · " + savedScore : ""}
      </summary>
      <ProofForm
        key={JSON.stringify([savedPhoto, savedScore])}
        {...{
          taskId,
          taskLabel,
          savedPhoto,
          savedScore,
          titleVisible,
          busy,
          online,
          onSave,
        }}
      />
    </details>
  );
}

function ProofForm({
  taskId,
  taskLabel,
  savedPhoto,
  savedScore,
  titleVisible,
  busy,
  online,
  onSave,
}: {
  taskId: string;
  taskLabel: string;
  savedPhoto?: string;
  savedScore?: number;
  titleVisible: boolean;
  busy: boolean;
  online: boolean;
  onSave: (proofPhoto: string | null, score: number | null) => void;
}) {
  const [draftPhoto, setDraftPhoto] = useState<string | null | undefined>(
    undefined,
  );
  const [compressing, setCompressing] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const activePhoto =
    draftPhoto !== undefined ? draftPhoto : savedPhoto || null;

  async function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    setCompressing(true);
    setPhotoError("");
    try {
      const compressed = await (
        await import("../lib/image")
      ).compressProofPhoto(file);
      setDraftPhoto(compressed);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : "Could not process that photo.",
      );
      if (fileRef.current) fileRef.current.value = "";
    } finally {
      setCompressing(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        onSave(
          draftPhoto === undefined && savedPhoto ? "keep" : activePhoto,
          data.get("score") === "" ? null : Number(data.get("score")),
        );
      }}
    >
      <label htmlFor={"proof-photo-" + taskId}>
        Upload proof photo (screenshot or photo)
      </label>
      <input
        ref={fileRef}
        id={"proof-photo-" + taskId}
        type="file"
        accept="image/*"
        disabled={busy || compressing}
        onChange={pickFile}
      />
      {compressing && <p role="status">Compressing photo…</p>}
      {photoError && <p role="alert">{photoError}</p>}
      {activePhoto && (
        <div className="proofPreview">
          {draftPhoto === undefined ? (
            <RemoteProof taskId={taskId} alt={"Proof photo for " + taskLabel} />
          ) : (
            <ProofLightbox
              src={activePhoto}
              alt={"Proof photo for " + taskLabel}
            />
          )}
          <button
            type="button"
            disabled={busy || compressing}
            onClick={() => {
              setDraftPhoto(null);
              setPhotoError("");
              if (fileRef.current) fileRef.current.value = "";
            }}
          >
            Remove photo
          </button>
        </div>
      )}
      <label htmlFor={"proof-score-" + taskId}>Score</label>
      <input
        id={"proof-score-" + taskId}
        type="number"
        name="score"
        min="0"
        max="100000"
        step="any"
        defaultValue={savedScore ?? ""}
      />
      <p>
        {pilot
          ? "Photos stay private. Scores on shared tasks are visible."
          : titleVisible
            ? "Your partner can see both the photo and score."
            : "Only the score is shared while the title is hidden."}{" "}
        Photos expire 48 hours after upload.
      </p>
      {!online && <p role="status">Reconnect to save a proof photo.</p>}
      <button
        className="button"
        disabled={busy || compressing || !online || savedPhoto === undefined}
      >
        Save proof
      </button>
    </form>
  );
}
