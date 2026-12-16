"use client";
import { pilot, workspace } from "../lib/v2/config";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  collection,
  getDocs,
  doc,
  onSnapshot,
  query,
  where,
  deleteDoc,
  setDoc,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { signOut, type User } from "firebase/auth";
import { apiFetch, firebaseClient } from "../lib/firebase-client";
import { clearAccountQueue } from "../lib/offline-queue";
import {
  localDay,
  weekday,
  shift,
  readable,
  summarize,
  type ResultDay,
} from "../lib/dates";

const reasons = [
  "Insufficient time",
  "Lack of motivation",
  "Unexpected work",
  "Task too difficult",
  "Overplanned",
  "Other",
];
export function Reflection({ uid, date }: { uid: string; date: string }) {
  const [saved, set] = useState<{ reason: string; note: string }>();
  const [message, say] = useState("");
  const [busy, lock] = useState(false);
  useEffect(
    () =>
      onSnapshot(
        doc(firebaseClient().db, "users", uid, "reflections", date),
        (s) =>
          set({ reason: s.get("reason") ?? "", note: s.get("note") ?? "" }),
        () => say("Could not load your reflection."),
      ),
    [uid, date],
  );
  async function write(form?: FormData) {
    if (!navigator.onLine) {
      say("Reconnect and retry.");
      return;
    }
    lock(true);
    try {
      const ref = doc(firebaseClient().db, "users", uid, "reflections", date);
      if (form)
        await setDoc(ref, {
          reason: form.get("reason"),
          note: form.get("note"),
          updatedAt: serverTimestamp(),
        });
      else await deleteDoc(ref);
      say(form ? "Reflection saved." : "Reflection cleared.");
    } catch {
      say("Could not save. Please retry.");
    } finally {
      lock(false);
    }
  }
  return (
    <details className="reviewBox">
      <summary>Reflect on {readable(date)} · Only you</summary>
      {saved && (
        <form
          key={JSON.stringify(saved)}
          onSubmit={(e) => {
            e.preventDefault();
            write(new FormData(e.currentTarget));
          }}
        >
          <label htmlFor={"reflect-reason-" + date}>What got in the way?</label>
          <select
            id={"reflect-reason-" + date}
            required
            name="reason"
            defaultValue={saved.reason}
          >
            <option value="">Choose a reason</option>
            {reasons.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <label htmlFor={"reflect-note-" + date}>Note (optional)</label>
          <textarea
            id={"reflect-note-" + date}
            rows={3}
            name="note"
            maxLength={500}
            defaultValue={saved.note}
          />
          <button className="button" disabled={busy}>
            Save reflection
          </button>
          {saved.reason && (
            <button type="button" disabled={busy} onClick={() => write()}>
              Clear reflection
            </button>
          )}
        </form>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
type Person = { uid: string; name: string; zone: string };
type PairProps = { pairId: string; people: Person[]; pairedAt: number };
export function Week(props: PairProps) {
  const [offset, move] = useState(0);
  const [, wake] = useState(0);
  useEffect(() => {
    const refresh = () => wake((n) => n + 1);
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const today = localDay(props.people[0].zone);
  const start = shift(today, 1 - weekday(today) + offset * 7);
  return (
    <section className="planner weekly">
      <h1>Week in review</h1>
      <div className="flex flex-wrap justify-between items-center gap-2">
        <button onClick={() => move(offset - 1)}>← Previous</button>
        <strong>
          {readable(start)} – {readable(shift(start, 6))},{" "}
          {shift(start, 6).slice(0, 4)}
        </strong>
        <button disabled={!offset} onClick={() => move(offset + 1)}>
          Next →
        </button>
      </div>
      <WeekData key={start + props.pairId} {...props} start={start} />
    </section>
  );
}
function WeekData({
  people,
  pairId,
  pairedAt,
  start,
}: PairProps & { start: string }) {
  const [days, set] = useState<ResultDayMap>();
  const [tasks, list] =
    useState<{ ownerId: string; date: string; status: string }[]>();
  const [failed, error] = useState(false);
  const [selected, pick] = useState("");
  const first = shift(new Date(pairedAt).toISOString().slice(0, 10), -1);
  const memberKey = JSON.stringify(people.map((p) => p.uid));
  useEffect(() => {
    const pair = doc(firebaseClient().db, workspace, pairId);
    let live = true;
    const days = collection(pair, "days");
    const range = (from: string, to: string) =>
      query(days, where("date", ">=", from), where("date", "<", to));
    let recent: ResultDayMap | undefined;
    let older: ResultDayMap | undefined;
    const publish = () => {
      if (live && recent && older) set({ ...older, ...recent });
    };
    const a = onSnapshot(
      range(start, shift(start, 7)),
      (s) => {
        recent = Object.fromEntries(
          s.docs.map((d) => [d.id, d.data() as ResultDay]),
        );
        publish();
      },
      () => error(true),
    );
    // Earlier weeks are closed. Read backwards only until both streaks have broken.
    async function previous() {
      const history: ResultDayMap = {};
      let active: string[] = JSON.parse(memberKey);
      let end = start;
      while (live && active.length && end > first) {
        const from = shift(end, -14);
        const page = await getDocs(range(from, end));
        for (const d of page.docs) history[d.id] = d.data() as ResultDay;
        active = active.filter((uid) => {
          for (let day = from; day < end; day = shift(day)) {
            const d = history[uid + "_" + day];
            if (
              !d?.rest &&
              (!d?.committedAt || !d.totalCount || d.doneCount !== d.totalCount)
            )
              return false;
          }
          return true;
        });
        end = from;
      }
      older = history;
      publish();
    }
    previous().catch(() => {
      if (live) error(true);
    });
    const b = onSnapshot(
      query(
        collection(pair, "tasks"),
        where("date", ">=", start),
        where("date", "<", shift(start, 7)),
      ),
      (s) =>
        list(
          s.docs.map((d) => ({
            ownerId: d.get("ownerId"),
            date: d.get("date"),
            status: d.get("status"),
          })),
        ),
      () => error(true),
    );
    return () => {
      live = false;
      a();
      b();
    };
  }, [start, pairId, first, memberKey]);
  if (failed)
    return (
      <button onClick={() => location.reload()}>Retry weekly review</button>
    );
  if (!days || !tasks)
    return (
      <>
        <p className="visually-hidden" role="status">
          Loading weekly totals…
        </p>
        <div className="skeleton" aria-busy="true" aria-hidden="true" inert>
          <div className="scores">
            <article className="score">
              <strong>You</strong>
              <h2>Loading weekly summary</h2>
              <p>Loading daily counts and streak</p>
            </article>
            <article className="score">
              <strong>Partner</strong>
              <h2>Loading weekly summary</h2>
              <p>Loading daily counts and streak</p>
            </article>
          </div>
        </div>
      </>
    );
  const summary = people.map(({ uid, zone }) => {
    const history: ResultDayMap = {};
    for (const [id, d] of Object.entries(days))
      if (id === uid + "_" + d.date) history[d.date] = { ...d };
    for (const t of tasks)
      if (t.ownerId === uid && t.status !== "skipped" && history[t.date]) {
        const day = history[t.date];
        day.drafts = (day.drafts ?? 0) + 1;
        if (t.status !== "done") day.incomplete = true;
      }
    const paired = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(
      pairedAt,
    );
    return summarize(history, start, localDay(zone), paired);
  });
  const mine = summary[0];
  return (
    <>
      <div className="scores">
        {summary.map((s, i) => (
          <article className="score" key={people[i].uid}>
            <strong>{people[i].name}</strong>
            <h2>
              {s.percent} · {s.done}/{s.total} originals
            </h2>
            <p>
              {s.committed} committed days · {s.fulfilled} fulfilled ·{" "}
              {s.missed} missed
            </p>
            <p>
              {s.uncommitted} uncommitted · {s.rest} rest · {s.extras} extras
              done
            </p>
            <b>
              Streak · {s.streak} {s.streak === 1 ? "day" : "days"}
            </b>
          </article>
        ))}
      </div>
      <p>
        Today is provisional in each person’s timezone. Streaks include closed
        days only.
      </p>
      {summary.every((s) => !s.committed && !s.rest) && !tasks.length && (
        <p>No plans recorded this week.</p>
      )}
      <div className="weekgrid">
        <b>Date</b>
        {people.map((p) => (
          <b key={p.uid}>{p.name}</b>
        ))}
        {mine.rows.map((row, i) => (
          <div className="weekrow" key={row.date}>
            <strong>{readable(row.date)}</strong>
            {summary.map((s, j) => {
              const r = s.rows[i];
              const text = (
                <>
                  {r.status}
                  <br />
                  {r.counts} {r.percent}
                  {r.provisional && " · Provisional"}
                </>
              );
              if (j === 1 && !["Upcoming", "Before pairing"].includes(r.status))
                return (
                  <Link key={j} href={"/partner?date=" + r.date}>
                    {text}
                  </Link>
                );
              if (!j && r.incomplete)
                return (
                  <button
                    key={j}
                    aria-pressed={selected === r.date}
                    onClick={() => pick(r.date)}
                  >
                    {text}
                    <br />
                    Reflect ↓
                  </button>
                );
              return <span key={j}>{text}</span>;
            })}
          </div>
        ))}
      </div>
      {selected && (
        <Reflection key={selected} uid={people[0].uid} date={selected} />
      )}
      {localDay(people[0].zone) >= shift(start, 6) && (
        <div className="panel">
          <h2>Sunday summary</h2>
          {summary.map((s, i) => (
            <p key={i}>
              {people[i].name} · Fulfilled {s.fulfilled} of {s.committed}{" "}
              commitments with {s.done} originals completed and {s.extras}{" "}
              extras.
            </p>
          ))}
        </div>
      )}
    </>
  );
}
type ResultDayMap = Record<string, ResultDay>;

export function Preferences({ uid }: { uid: string }) {
  const [visible, set] = useState<boolean>();
  const [error, say] = useState("");
  useEffect(
    () =>
      onSnapshot(
        doc(firebaseClient().db, "users", uid),
        (s) => set(s.get("defaultTitleVisible") !== false),
        () => say("Reload to see your preferences."),
      ),
    [uid],
  );
  return (
    <section className="panel">
      <h2>Task privacy</h2>
      <label className="flex gap-3 items-center">
        <input
          type="checkbox"
          disabled={visible === undefined}
          checked={visible ?? false}
          onChange={async (e) => {
            const value = e.currentTarget.checked;
            set(value);
            try {
              await updateDoc(doc(firebaseClient().db, "users", uid), {
                defaultTitleVisible: value,
              });
              say("");
            } catch {
              set(visible);
              say("Could not save. Retry.");
            }
          }}
        />
        {pilot?"Show new task titles to my circle":"Show new task titles to my partner"}
      </label>
      <p>
        Existing tasks and routines keep their visibility. Hidden titles also
        keep proof photos private. Scores are shared.
      </p>
      <p role="status">{error}</p>
    </section>
  );
}
// The profile listener can remount the deletion panel as soon as access closes.
const removing = new Map<string, Promise<void>>();
export function DeleteAccount({
  user,
  pending = false,
}: {
  user: User;
  pending?: boolean;
}) {
  const [confirm, ask] = useState(pending);
  const [busy, lock] = useState(() => removing.has(user.uid));
  const [message, say] = useState("");
  function failed() {
    lock(false);
    say("Deletion could not finish. Reconnect and retry.");
  }
  useEffect(() => {
    removing.get(user.uid)?.catch(failed);
  }, [user.uid]);
  function remove() {
    if (removing.has(user.uid)) return;
    lock(true);
    const request = (async () => {
      const res = await apiFetch("/api/account/delete", {
        method: "POST",
        headers: { Authorization: "Bearer " + (await user.getIdToken()) },
      });
      if (!res.ok) throw Error();
      await clearAccountQueue(user.uid).catch(() => {});
      await signOut(firebaseClient().auth);
      location.replace("/");
    })();
    removing.set(user.uid, request);
    request.catch(failed).finally(() => removing.delete(user.uid));
  }
  return (
    <section className="panel danger">
      <h2>Delete account</h2>
      {confirm ? (
        <>
          <p>
            This permanently deletes your account, tasks, proof, reflections and
            history. It ends your partnership. Your partner keeps their own
            data.
          </p>
          <button className="button dark" disabled={busy} onClick={remove}>
            {busy
              ? "Deleting…"
              : pending || message
                ? "Retry deletion"
                : "Permanently delete my account"}
          </button>
          {!pending && !message && (
            <button disabled={busy} onClick={() => ask(false)}>
              Cancel
            </button>
          )}
        </>
      ) : (
        <button className="button missedBtn" onClick={() => ask(true)}>
          Delete my account
        </button>
      )}
      <p role="alert">{message}</p>
    </section>
  );
}
