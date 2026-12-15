"use client";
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
import { localDay, shift, weekday, readable } from "../lib/dates";

type Props = { user: User; pairId: string; zone: string };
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
  const [today, setToday] = useState(() => localDay(props.zone));
  const [next, toggle] = useState(false);
  useEffect(() => {
    function refresh() {
      setToday(localDay(props.zone));
    }
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [props.zone]);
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
            onClick={() => toggle(!!i)}
          >
            {v}
          </button>
        ))}
      </div>
      <Daily key={date} {...props} date={date} />
    </section>
  );
}
function Daily({ user, pairId, date }: Props & { date: string }) {
  const [revision, rev] = useState<number>();
  const [tasks, list] = useState<Task[]>();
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
        (s) => rev(s.data()?.revision ?? 0),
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
        (s) =>
          privateList(
            Object.fromEntries(s.docs.map((d) => [d.id, d.get("title")])),
          ),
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
    if (revision === undefined || !series?.length) return;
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
  }, [revision, series, date, pairId, user, retry]);
  function reset() {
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
  function start(item: Task | Routine) {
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
      <div className="planGrid">
        <div>
          <div className="flex items-center justify-between mb-5">
            <h2>My plan</h2>
            <small aria-live="polite">{tasks?.length ?? 0} drafts</small>
          </div>
          {!tasks ? (
            <p>Loading your plan…</p>
          ) : !tasks.length ? (
            <div className="empty">
              Nothing planned yet. Add your first task.
            </div>
          ) : (
            tasks.map((t) => {
              const title = titles[t.id] ?? t.title;
              return (
                <article key={t.id} className="draft">
                  <div className="flex gap-2 flex-wrap">
                    <span className={"rank " + t.priority}>{t.priority}</span>
                    <span>{t.category}</span>
                  </div>
                  <h3>{title || "Loading title…"}</h3>
                  <p>
                    {t.titleVisible ? "Title shared" : "Private title"}
                    {t.routineId ? " · Recurring" : ""}
                  </p>
                  <button disabled={!title || busy} onClick={() => start(t)}>
                    Edit
                  </button>
                  {confirm === t.id ? (
                    <>
                      <button
                        disabled={busy}
                        onClick={() => run("remove", { taskId: t.id })}
                      >
                        {t.routineId ? "Confirm skip" : "Confirm removal"}
                      </button>
                      <button onClick={() => setConfirm("")}>Cancel</button>
                    </>
                  ) : (
                    <button onClick={() => setConfirm(t.id)}>
                      {t.routineId ? "Skip this date" : "Remove"}
                    </button>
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
                        Existing drafts stay in your plan. Use Skip this date to
                        remove them separately.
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
                  ? "edit"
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
              {target?.routine && <p>Changes apply to new occurrences only.</p>}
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
                ? "Save changes"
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
    </>
  );
}

export function PartnerDrafts({
  uid,
  zone,
  pairId,
}: {
  uid: string;
  zone: string;
  pairId: string;
}) {
  const [date, change] = useState(() => localDay(zone));
  const [items, list] = useState<Task[]>();
  const [failed, error] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => change(localDay(zone)), 15000);
    const stop = onSnapshot(
      query(
        collection(firebaseClient().db, "pairs", pairId, "tasks"),
        where("ownerId", "==", uid),
        where("date", "==", date),
      ),
      (s) => {
        list(
          s.docs
            .map((d) => ({ ...d.data(), id: d.id }) as Task)
            .filter((t) => t.status === "planned")
            .sort(order),
        );
      },
      () => error(true),
    );
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [uid, date, pairId, zone]);
  return (
    <div aria-live="polite" className="partnerDrafts">
      <p>{readable(date)} · Draft plan</p>
      {failed ? (
        <button onClick={() => location.reload()}>Retry loading drafts</button>
      ) : !items ? (
        "Loading…"
      ) : !items.length ? (
        "Nothing planned yet."
      ) : (
        items.map((t) => (
          <article className="draft" key={t.id}>
            <span className={"rank " + t.priority}>{t.priority}</span>{" "}
            {t.category}
            <h3>{t.titleVisible ? t.title : "Private task"}</h3>
          </article>
        ))
      )}
    </div>
  );
}
