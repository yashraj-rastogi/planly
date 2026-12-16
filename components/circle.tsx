"use client";
import { useRef, useState, useEffect, useCallback } from "react";
import type { User } from "firebase/auth";
import { apiFetch } from "../lib/auth-client";
import { interests, modes, times } from "../lib/v2/config";
import { outcomes, barriers, type Answer, type totals } from "../lib/v2/feedback";
import Link from "next/link";

type Listing = {
  id: string;
  alias: string;
  bio: string;
  categories: string[];
  time: string;
  mode: string;
  language: string;
};
type Member = {
  id: string;
  alias: string;
  total: number;
  done: number;
  signal?: string;
  tasks: {
    title: string | null;
    category: string;
    score: number | null;
    done: boolean;
  }[];
};
type RequestRow = {
  id: string;
  nonce: string;
  aliases: string[];
  approved: boolean;
  message: string;
  sender: string;
  mode: string;
};
type State = {
  enrolled: boolean;
  moderator: boolean;
  members: Member[];
  alias: string;
  adult: boolean;
  listing?: Listing;
  requests: RequestRow[];
  groups: boolean;
  discovery: boolean;
  suspended: boolean;
};
type Results = { results: Listing[]; cursor?: { id: string; expires: number } };
async function call<T>(
  user: User,
  action: string,
  data: object = {},
): Promise<T> {
  const res = await apiFetch("/api/circle", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + (await user.getIdToken()),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...data, action }),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Please refresh.");
  return result;
}
const fields = (form: HTMLFormElement) =>
  Object.fromEntries(new FormData(form));
export default function Circle({
  user,
  circle,
}: {
  user: User;
  circle: string;
}) {
  const [state, set] = useState<State>();
  const [busy, lock] = useState(false);
  const [status, say] = useState("");
  const [code, invite] = useState("");
  const [people, list] = useState<Results>();
  const [filter, remember] = useState<object>({});
  const [reports, queue] = useState<
    { id: string; target: string; reason: string; at: number }[]
  >([]);
  const [response, showResponse] = useState<Answer | null>();
  const [summary, showSummary] = useState<ReturnType<typeof totals>>();
  type StudyReport = { median: number | null; enrolled: number; metrics: { label: string; count: number; total: number }[] };
  const [study, showStudy] = useState<StudyReport>();
  const [tab, select] = useState("Circle");
  const revision = useRef(0);
  const lastRefresh = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++revision.current;
    lastRefresh.current = Date.now();
    try {
      const next = await call<State>(user, "state");
      if (revision.current === request) set(next);
    } catch {
      if (revision.current !== request) return;
      set(undefined);
      say("Can’t load your circle. Check your connection and refresh.");
    }
  }, [user]);
  useEffect(() => {
    let live = true;
    const update = () => {
      if (live && !document.hidden && navigator.onLine &&
          Date.now() - lastRefresh.current > 15000) void refresh();
    };
    const timer = setTimeout(() => { if (tab === "Circle" || tab === "Requests") update(); }, 0);
    const id = tab === "Circle" || tab === "Requests" ? setInterval(update, 90000) : undefined;
    const clear = () => {
      revision.current++;
      lastRefresh.current = 0;
      set(undefined);
      list(undefined);
    };
    document.addEventListener("visibilitychange", update);
    window.addEventListener("offline", clear);
    window.addEventListener("online", update);
    window.addEventListener("focus", update);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", update);
      clearTimeout(timer);
      clearInterval(id);
      window.removeEventListener("offline", clear);
      window.removeEventListener("online", update);
      window.removeEventListener("focus", update);
    };
  }, [refresh, tab]);
  async function run(action: string, data: object = {}) {
    if (busy) return;
    lock(true);
    say("");
    try {
      if (action === "studyTotals") {
        showStudy(undefined);
        showStudy(await call<StudyReport>(user, action));
        return;
      }
      if (action === "study") showStudy(undefined);
      if (action === "feedbackTotals") {
        showSummary(undefined);
        showSummary(await call<ReturnType<typeof totals>>(user, action));
        return;
      }
      if (["feedbackRead", "feedbackSave", "feedbackRemove"].includes(action)) {
        const result = await call<{ response: Answer | null }>(user, action, data);
        showResponse(result.response);
        showSummary(undefined);
        if (action !== "feedbackRead")
          say(result.response ? "Thank you. Your check-in is saved." : "Check-in removed.");
        return;
      }
      if (action === "reports" || action === "resolve") {
        if (action === "resolve") await call(user, action, data);
        queue(
          (await call<{ reports: typeof reports }>(user, "reports")).reports,
        );
        return;
      }
      if (action === "search") {
        list(await call<Results>(user, action, data));
        return;
      }
      const r = await call<{ code?: string }>(user, action, data);
      if (r.code) invite(r.code);
      if (action === "revoke") invite("");
      list(undefined);
      say(
        (
          {
            study: data && "enable" in data && data.enable ? "Joined the study." : "Study data removed.",
            profile: "Profile saved.",
            send: "Request sent. Everyone must agree to join.",
            accept: "Approval saved.",
            dismiss: "Request closed.",
            block: "Blocked.",
            report: "Report sent for review.",
            signal: "Encouragement sent.",
            unlist: "Profile hidden.",
            code: "Private code created.",
            revoke: "Code cancelled.",
          } as Record<string, string>
        )[action] || "Saved.",
      );
      await refresh();
    } catch (e) {
      say(e instanceof Error ? e.message : "Try again.");
    } finally {
      lock(false);
    }
  }
  function safety(target: string) {
    if (target === user.uid) return null;
    return (
      <div className="flex gap-4 text-sm">
        <button
          onClick={() => {
            const reason = prompt(
              "Describe the issue for the moderator. Omit contact details.",
            );
            if (reason) void run("report", { target, reason });
          }}
        >
          Report
        </button>
        <button
          onClick={() => {
            if (
              confirm(
                "Block this person? If you share a circle you will leave it immediately.",
              )
            )
              void run("block", { target });
          }}
        >
          Block
        </button>
      </div>
    );
  }
  const members = state?.members ?? [];
  const full = members.length >= 5 || (!state?.groups && !!circle);
  const profile = state?.listing;
  return (
    <section className="v2circle">
      <div className="eyebrow">
        Accountability ·{" "}
        {circle ? (members.length > 2 ? "Group" : "Duo") : "Solo"}
      </div>
      <h1>My circle</h1>
      <p>
        Keep your personal plan as you change circles. New tasks share their
        category, progress and score with current members. You control titles.
        Photos and reflections stay private.
      </p>
      <div role="group" aria-label="Circle sections" className="circle-sections flex gap-2 flex-wrap my-5">
        {[
          "Circle",
          "Profile",
          ...(state?.discovery ? ["Discover"] : []),
          "Requests",
          "Feedback",
          ...(state?.moderator ? ["Review"] : []),
        ].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              if (busy) return;
              select(t);
              if (t === "Feedback") {
                showResponse(undefined);
                showSummary(undefined);
                void run("feedbackRead");
              }
              say("");
              list(undefined);
            }}
          >
            {t}
            {t === "Requests" && state?.requests.length
              ? " · " + state.requests.length
              : ""}
          </button>
        ))}
        <button
          onClick={() => {
            say("");
            void refresh();
          }}
        >
          Refresh
        </button>
      </div>
      <p role="status">{busy ? "Working…" : status}</p>
      {!state ? (
        <p>Waiting for circle data…</p>
      ) : (
        <fieldset disabled={busy}>
          {state.suspended && (
            <p>Account restricted. Contact support for review.</p>
          )}
          {tab === "Feedback" && (
            <>
              <h2>How did this week go?</h2>
              <p>Optional pilot check-in. We save one response linked to your account, including your current mode. Moderators see totals. Your circle cannot see your answers.</p>
              {response === undefined ? (
                <button onClick={() => run("feedbackRead")}>{busy ? "Loading…" : "Retry check-in"}</button>
              ) : (
                <form key={JSON.stringify(response)} onSubmit={e => {
                  e.preventDefault();
                  void run("feedbackSave", fields(e.currentTarget));
                }}>
                  <label>Did Planlyyy help you follow through on your plans?
                    <select name="outcome" required defaultValue={response?.outcome ?? ""}>
                      <option value="" disabled>Choose an answer</option>
                      {outcomes.map(o => <option key={o}>{o}</option>)}
                    </select>
                  </label>
                  <label>What got in the way most?
                    <select name="barrier" required defaultValue={response?.barrier ?? ""}>
                      <option value="" disabled>Choose an answer</option>
                      {barriers.map(o => <option key={o}>{o}</option>)}
                    </select>
                  </label>
                  <button className="button" type="submit">{response ? "Update check-in" : "Save check-in"}</button>
                  {response && <button type="button" onClick={() => run("feedbackRemove")}>Remove my check-in</button>}
                </form>
              )}
              <article>
                <h2>Optional activity study</h2>
                <p>From enrollment, we record your starting mode, whether you create a task within 24 hours and whether you return on day 7. We also count requests sent and accepted by channel and time to your first match. No task text or messages. Moderators see totals. Leaving erases your study data and keeps your check-in.</p>
                <button onClick={() => run("study", { enable: !state.enrolled })}>
                  {state.enrolled ? "Leave study and erase data" : "Join activity study"}
                </button>
              </article>
              {state.moderator && <article>
                <h2>Activity study</h2>
                <button onClick={() => run("studyTotals")}>Load study results</button>
                {study && <>
                  <p>{study.enrolled} enrolled. Return and task rates use completed windows. Request totals include pending requests.</p>
                  <p>Median time from Solo enrollment to first match · {study.median === null ? "No matches yet" : Math.round(study.median * 60) + " min"}</p>
                  {study.metrics.map(m => <div key={m.label}>
                    <strong>{m.label}</strong>
                    <p>{m.total ? m.count + " of " + m.total + " · " + Math.round(100 * m.count / m.total) + "%" : "No eligible data yet"}</p>
                  </div>)}
                </>}
              </article>}
              {state.moderator && (
                <article>
                  <h2>Pilot results</h2>
                  <button onClick={() => run("feedbackTotals")}>Load current totals</button>
                  {summary && <>
                    <p>{summary.responses} responses · Latest answer per account</p>
                    {(["outcomes", "barriers", "modes"] as const).map(group => (
                      <div key={group}>
                        <h3>{{ outcomes: "Helped follow through", barriers: "Biggest obstacle", modes: "Mode at check-in" }[group]}</h3>
                        {summary[group].map(row => (
                          <div key={row.label} className="flex justify-between gap-3">
                            <span>{row.label}</span><strong>{row.count}</strong>
                          </div>
                        ))}
                      </div>
                    ))}
                  </>}
                </article>
              )}
            </>
          )}
          {tab === "Circle" && (
            <>
              {!members.length && (
                <article>
                  <h2>Start on your own</h2>
                  <p>
                    Make a plan first, or save an alias in Profile to invite
                    someone.
                  </p>
                  <Link className="button" href="/today">
                    Plan today →
                  </Link>
                </article>
              )}
              {members.length > 0 && (
                <p>
                  Last seven days · shared tasks completed, including extras.
                  Your Week score counts original commitments separately.
                </p>
              )}
              {members.map((m) => (
                <article key={m.id}>
                  <h2>
                    {m.alias}
                    {m.id === user.uid ? " · You" : ""}
                  </h2>
                  <strong>
                    {m.done} of {m.total} finished
                  </strong>
                  <progress
                    aria-label="Shared progress"
                    value={m.done}
                    max={m.total || 1}
                  />
                  {m.signal && <p>From your circle · {m.signal}</p>}
                  <h3>Today</h3>
                  {!m.tasks.length && <p>No shared tasks yet.</p>}
                  {m.tasks.map((t, i) => (
                    <p key={i}>
                      {t.done ? "✓" : "○"} {t.title || "Private task"} ·{" "}
                      {t.category}
                      {t.score != null ? " · Score " + t.score : ""}
                    </p>
                  ))}
                  {m.id !== user.uid && (
                    <div className="flex flex-wrap gap-2">
                      {["Keep going", "Well done", "Ready to check in?"].map(
                        (text) => (
                          <button
                            key={text}
                            onClick={() =>
                              run("signal", { target: m.id, text })
                            }
                          >
                            {text}
                          </button>
                        ),
                      )}
                    </div>
                  )}
                  {safety(m.id)}
                </article>
              ))}
              {!full && state.alias && (
                <article>
                  <h2>Invite a friend</h2>
                  <p>
                    Send this single-use code privately. It expires after 24
                    hours. All members approve each addition.
                  </p>
                  <button onClick={() => run("code")}>Create new code</button>{" "}
                  <button onClick={() => run("revoke")}>Cancel code</button>
                  {code && (
                    <div>
                    <label>
                      Copy your invite code
                      <input
                        readOnly
                        value={code}
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                    <button type="button" onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(code);
                        say("Invite code copied.");
                      } catch {
                        say("Select the invite code and copy it manually.");
                      }
                    }}>Copy code</button>
                    </div>
                  )}
                  {!circle && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run("send", fields(e.currentTarget));
                      }}
                    >
                      <label>
                        Friend’s code
                        <input name="code" required />
                      </label>
                      <label>
                        Introduction
                        <input required name="message" maxLength={200} />
                      </label>
                      <button className="button">Request to join</button>
                    </form>
                  )}
                </article>
              )}
              {circle && (
                <button
                  onClick={() => {
                    if (
                      confirm(
                        "Return to Solo? You will keep your personal tasks.",
                      )
                    )
                      void run("leave", { circle });
                  }}
                >
                  Leave circle
                </button>
              )}
            </>
          )}
          {tab === "Profile" && (
            <article>
              <h2>Your profile</h2>
              <form
                key={JSON.stringify([profile, state.alias, state.adult])}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run("profile", {
                    ...fields(e.currentTarget),
                    categories: f.getAll("category"),
                    adult: f.has("adult"),
                    publish: f.has("publish"),
                  });
                }}
              >
                <label>
                  Alias
                  <input
                    name="alias"
                    required
                    maxLength={32}
                    defaultValue={state.alias}
                  />
                </label>
                {state.discovery && (
                  <>
                    <label>
                      <input
                        type="checkbox"
                        name="adult"
                        defaultChecked={state.adult}
                      />{" "}
                      I am 18 or older and want access to discovery.
                    </label>
                    {!circle && (
                      <>
                        <p>
                          Listing is optional. Eligible signed-in members see
                          your alias and the fields below for seven days. Leave
                          out contact details.
                        </p>
                        <label>
                          Introduction
                          <textarea
                            name="bio"
                            maxLength={180}
                            defaultValue={profile?.bio}
                          />
                        </label>
                        <div className="flex flex-wrap gap-3">
                          {interests.map((i) => (
                            <label key={i}>
                              <input
                                type="checkbox"
                                name="category"
                                value={i}
                                defaultChecked={profile?.categories.includes(i)}
                              />{" "}
                              {i}
                            </label>
                          ))}
                        </div>
                        <label>
                          Looking for
                          <select name="mode" defaultValue={profile?.mode}>
                            {modes.map((m) => (
                              <option key={m}>{m}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Check-in time
                          <select name="time" defaultValue={profile?.time}>
                            {times.map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Languages
                          <input
                            name="language"
                            maxLength={32}
                            defaultValue={profile?.language}
                          />
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            name="publish"
                            defaultChecked={!!profile}
                          />{" "}
                          List my profile for seven days
                        </label>
                      </>
                    )}
                  </>
                )}
                <button className="button">Save profile</button>
              </form>
              {profile && (
                <button onClick={() => run("unlist")}>Hide listing now</button>
              )}
            </article>
          )}
          {tab === "Discover" &&
            state.discovery &&
            (!state.adult || !state.alias ? (
              <p>
                Save an alias and confirm adult eligibility in Profile first.
              </p>
            ) : full ? (
              <p>Your circle is full.</p>
            ) : (
              <>
                <article>
                  <h2>Find your people</h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = fields(e.currentTarget);
                      remember(f);
                      void run("search", f);
                    }}
                  >
                    <label>
                      Community
                      <select name="category">
                        <option value="">All communities</option>
                        {interests.map((i) => (
                          <option key={i}>{i}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Mode
                      <select name="mode">
                        {!circle && (
                          <>
                            <option value="">Any</option>
                            <option>Duo</option>
                          </>
                        )}
                        {state.groups && <option>Group</option>}
                      </select>
                    </label>
                    <label>
                      Check-in
                      <select name="time">
                        <option value="">Any time</option>
                        {times.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Language
                      <input name="language" />
                    </label>
                    <button className="button">Search</button>
                  </form>
                </article>
                {people && !people.results.length && (
                  <p>
                    No matches on this page. Try another page or a wider filter.
                  </p>
                )}
                {people?.results.map((p) => (
                  <article key={p.id}>
                    <h2>{p.alias}</h2>
                    <p>{p.bio}</p>
                    <p>{p.categories.join(" · ")}</p>
                    <p>
                      {p.language} · {p.time} · {p.mode}
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run("send", {
                          ...fields(e.currentTarget),
                          target: p.id,
                          mode:
                            circle ||
                            p.mode === "Group" ||
                            ("mode" in filter && filter.mode === "Group")
                              ? "Group"
                              : "Duo",
                        });
                      }}
                    >
                      <label>
                        Short message
                        <input name="message" required maxLength={200} />
                      </label>
                      <button className="button">Send request</button>
                    </form>
                    {safety(p.id)}
                  </article>
                ))}
                {people?.cursor && (
                  <button
                    onClick={() =>
                      run("search", { ...filter, cursor: people.cursor })
                    }
                  >
                    Next page →
                  </button>
                )}
              </>
            ))}
          {tab === "Review" && state.moderator && (
            <>
              <button onClick={() => run("reports")}>Load open reports</button>
              {reports.map((r) => (
                <article key={r.id}>
                  <h2>Review · {new Date(r.at).toLocaleDateString()}</h2>
                  <p>Subject {r.target}</p>
                  <p>{r.reason}</p>
                  <button onClick={() => run("resolve", { id: r.id })}>
                    Close without action
                  </button>
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          "Remove this account from its circle and disable social access?",
                        )
                      )
                        void run("resolve", { id: r.id, restrict: true });
                    }}
                  >
                    Restrict social access
                  </button>
                </article>
              ))}
            </>
          )}
          {tab === "Requests" && (
            <>
              <p>
                Requests expire in 72 hours. A group starts with two people and
                expands by unanimous approval, up to five.
              </p>
              {!state.requests.length && <p>No pending requests.</p>}
              {state.requests.map((r) => (
                <article key={r.nonce}>
                  <h2>
                    {r.mode} · {r.aliases.join(", ")}
                  </h2>
                  <p>{r.message}</p>
                  {r.approved ? (
                    <p>Waiting for other members</p>
                  ) : (
                    <button
                      className="button"
                      onClick={() =>
                        run("accept", { id: r.id, nonce: r.nonce })
                      }
                    >
                      Approve
                    </button>
                  )}
                  <button
                    onClick={() => run("dismiss", { id: r.id, nonce: r.nonce })}
                  >
                    {r.approved ? "Cancel" : "Decline"}
                  </button>
                  {safety(r.sender)}
                </article>
              ))}
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
