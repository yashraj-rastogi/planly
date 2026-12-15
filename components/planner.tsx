"use client";
import { Reflection } from "./review";
import { Nudges, Reaction } from "./support";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type Timestamp,
} from "firebase/firestore";
import { firebaseClient } from "../lib/firebase-client";
import { localDay, toMidnight, shift, weekday, readable } from "../lib/dates";

type Props = {
  partner: { uid: string; zone: string; name: string };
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
  proofUrl?: string;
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
  titleVisible: true,
};
async function send(user: User, payload: object) {
  const res = await fetch("/api/plan", {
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
export default function Planner(props: Props) {
  const today = useCalendar(props.zone);
  const [selection, choose] = useState("");
  const next = selection === shift(today);
  const { user, pairId } = props;
  const [failed, error] = useState(false);
  useEffect(() => {
    let live = true;
    function sync() {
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
      <div className="flex justify-between items-center">
        <span className="eyebrow">{readable(date)}</span>
        <Link href="/partner">My partner ↗</Link>
      </div>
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
      {failed && (
        <p role="alert">
          Past days could not sync.{" "}
          <button onClick={() => location.reload()}>Retry</button>
        </p>
      )}
      <Daily today={!next} key={date + today} {...props} date={date} />
    </section>
  );
}
function Daily({
  user,
  pairId,
  date,
  today,
  zone,
  partner,
}: Props & { date: string; today: boolean }) {
  const [day, rev] = useState<Day>();
  const revision = day?.revision,
    committed = !!day?.committedAt,
    rest = !!day?.rest;
  const [replace, replacing] = useState(false);
  const [tasks, list] = useState<Task[]>();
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
  const [confirm, setConfirm] = useState("");
  const [defaultVisible, visibility] = useState(true);
  const [retry, refresh] = useState(0);
  const uid = user.uid;
  useEffect(() => {
    const { db } = firebaseClient();
    const pair = doc(db, "pairs", pairId),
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
              s.docs.map((d) => [d.id, d.get("proofUrl") ?? ""]),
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
  useEffect(() => {
    if (rest || committed || revision === undefined || !series?.length) return;
    let live = true;
    send(user, {
      action: "reconcile",
      date,
      pairId,
      requestId: crypto.randomUUID(),
      expectedRevision: revision,
    }).catch((e) => {
      if (live && !e.message.startsWith("Plan changed"))
        say("Routine sync failed. Retry to load scheduled tasks.");
    });
    return () => {
      live = false;
    };
  }, [rest, committed, revision, series, date, pairId, user, retry]);
  function reset() {
    replacing(false);
    fill({ ...blank, titleVisible: defaultVisible });
    select([]);
    edit(undefined);
    setConfirm("");
  }
  async function run(action: string, data: object = {}, fromForm = false) {
    if (busy || revision === undefined) return;
    if (fromForm && target && target.revision !== revision) {
      say(
        "Plan changed on another device. Review the current list before saving again.",
      );
      edit({ ...target, revision });
      return;
    }
    lock(true);
    say("");
    try {
      await send(user, {
        action,
        ...data,
        date,
        pairId,
        requestId: crypto.randomUUID(),
        expectedRevision: revision,
      });
      if (fromForm) reset();
      setConfirm("");
    } catch (e) {
      say(e instanceof Error ? e.message : "Could not save. Please retry.");
    } finally {
      lock(false);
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
      {today && (
        <>
          <div className="scores">
            <Score name="You" day={day} items={tasks} date={date} zone={zone} />
            <PartnerDrafts compact pairId={pairId} {...partner} />
          </div>
          <Nudges compact uid={uid} pairId={pairId} partner={partner.uid} />
          {!rest && tasks?.some((t) => t.status !== "done") && (
            <Reflection uid={uid} date={date} />
          )}
          <BacklogCount uid={uid} pairId={pairId} />
          {!committed && day && tasks && (
            <div className="actions">
              {rest ? (
                <button
                  disabled={busy}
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
                    disabled={busy}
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
                    disabled={busy || !tasks.length}
                    onClick={() => run("commit")}
                  >
                    Commit today
                  </button>
                  <button
                    disabled={busy || tasks.some((t) => t.status === "done")}
                    onClick={() => setConfirm("rest")}
                  >
                    Rest day
                  </button>
                  <p>Commit once. Later additions count separately.</p>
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
            {!tasks ? (
              <p>Loading your plan…</p>
            ) : !tasks.length ? (
              <div className="empty">
                Nothing planned yet. Add your first task.
              </div>
            ) : (
              tasks.map((t, i) => {
                const title = titles[t.id] ?? t.title;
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
                    <Flags task={t} />
                    {today && t.status === "done" && (
                      <details className="reviewBox">
                        <summary>
                          Proof and score
                          {t.score != null ? " · " + t.score : ""}
                        </summary>
                        <form
                          key={JSON.stringify([proofs[t.id], t.score])}
                          onSubmit={(e) => {
                            e.preventDefault();
                            const data = new FormData(e.currentTarget);
                            run("proof", {
                              taskId: t.id,
                              proofUrl:
                                String(data.get("proofUrl")).trim() || null,
                              score:
                                data.get("score") === ""
                                  ? null
                                  : Number(data.get("score")),
                            });
                          }}
                        >
                          <label>
                            Proof link
                            <input
                              type="url"
                              pattern="https://.+"
                              placeholder="https://"
                              name="proofUrl"
                              defaultValue={proofs[t.id] ?? ""}
                            />
                          </label>
                          <label>
                            Score
                            <input
                              type="number"
                              name="score"
                              min="0"
                              max="100000"
                              step="any"
                              defaultValue={t.score ?? ""}
                            />
                          </label>
                          <p>
                            {t.titleVisible
                              ? "Your partner can see both fields."
                              : "Only the score is shared."}{" "}
                            Clear a field and save to remove it.
                          </p>
                          <button
                            className="button"
                            disabled={busy || proofs[t.id] === undefined}
                          >
                            Save proof
                          </button>
                        </form>
                      </details>
                    )}
                    <Reaction pairId={pairId} taskId={t.id} />
                    {today && t.status !== "dropped" && (
                      <button
                        className="tick"
                        aria-pressed={t.status === "done"}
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
                            disabled={!title || busy}
                            onClick={() => start(t, true)}
                          >
                            Replace goal
                          </button>
                        )}
                        <button
                          disabled={!title || busy}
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
                          <button onClick={() => setConfirm(t.id)}>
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
                    <button disabled={busy} onClick={() => start(r)}>
                      Edit routine
                    </button>
                    {confirm === r.id ? (
                      <>
                        <p>
                          Existing drafts stay in your plan. Use Skip this date
                          to remove them separately.
                        </p>
                        <button
                          disabled={busy}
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
                      <button onClick={() => setConfirm(r.id)}>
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
              Show title to partner
            </label>
            {!form.titleVisible && <p>Your partner still sees the category.</p>}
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
                (!!target?.routine && !days.length)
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
function Flags({ task, closed = false }: { task: Task; closed?: boolean }) {
  return (
    <div className="flags">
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
          <label>
            Study date{" "}
            <input
              type="date"
              max={today}
              value={date}
              onChange={(e) =>
                pick(e.target.value >= today ? "" : e.target.value)
              }
            />
          </label>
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
  const [failed, error] = useState(false);
  useEffect(() => {
    const pair = doc(firebaseClient().db, "pairs", pairId);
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
              <div>
                {t.score != null && <strong>Score · {t.score} </strong>}
                {t.titleVisible && t.proofUrl?.startsWith("https://") && (
                  <a
                    className="underline"
                    href={t.proofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View proof ↗
                  </a>
                )}
              </div>
            )}
            <Reaction editable pairId={pairId} taskId={t.id} />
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
          "pairs",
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
          collection(firebaseClient().db, "pairs", pairId, "backlog"),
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
export function Backlog({ user, pairId, zone }: Omit<Props, "partner">) {
  const today = useCalendar(zone);
  return <Recovery key={today + pairId} {...{ user, pairId, today }} />;
}
function Recovery({
  user,
  pairId,
  today,
}: {
  user: User;
  pairId: string;
  today: string;
}) {
  const [items, list] = useState<Entry[]>();
  const [day, update] = useState<Day>();
  const [message, say] = useState("");
  const [busy, lock] = useState(false);
  const [failed, error] = useState(false);
  const uid = user.uid;
  useEffect(() => {
    const pair = doc(firebaseClient().db, "pairs", pairId);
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
    send(user, {
      action: "sweep",
      date: today,
      pairId,
      expectedRevision: 0,
      requestId: crypto.randomUUID(),
    }).catch(() => error(true));
    return () => {
      stop();
      off();
    };
  }, [uid, user, pairId, today]);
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
      {day?.rest ? (
        <p>Undo rest in Today to pull a task.</p>
      ) : day?.committedAt ? (
        <p>New tasks count as extras today.</p>
      ) : null}
      <p role="status">{message}</p>
      {failed ? (
        <button onClick={() => location.reload()}>Could not sync. Retry</button>
      ) : !items ? (
        "Loading…"
      ) : !items.length ? (
        <div className="empty">Backlog is clear</div>
      ) : (
        items.map((item) => (
          <BacklogRow
            key={item.sourceTaskId}
            {...{ item, pairId, today, handle }}
            disabled={busy || !day}
            rest={!!day?.rest}
          />
        ))
      )}
    </section>
  );
}
function BacklogRow({
  pairId,
  today,
  item,
  disabled,
  rest,
  handle,
}: {
  pairId: string;
  today: string;
  item: Entry;
  disabled: boolean;
  rest: boolean;
  handle: (action: string, id: string) => void;
}) {
  const [title, set] = useState("");
  const [category, label] = useState("");
  const [confirm, ask] = useState(false);
  const [failed, error] = useState(false);
  const id = item.sourceTaskId;
  useEffect(() => {
    const pair = doc(firebaseClient().db, "pairs", pairId);
    const off = onSnapshot(
      doc(pair, "taskTitles", id),
      (s) => set(s.get("title")),
      () => error(true),
    );
    const stop = onSnapshot(
      doc(pair, "tasks", id),
      (s) => label(s.get("category")),
      () => error(true),
    );
    return () => {
      off();
      stop();
    };
  }, [id, pairId]);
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
            onClick={() => handle("pull", id)}
          >
            Pull into today
          </button>
          <button disabled={disabled} onClick={() => ask(true)}>
            Drop
          </button>
        </>
      )}
    </article>
  );
}
