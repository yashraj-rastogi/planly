"use client";
import { pilot } from "../lib/v2/config";
import dynamic from "next/dynamic";
import { InstallHelp } from "./pwa";
import { clearAccountQueue } from "../lib/offline-queue";
import { useState, useEffect, useRef } from "react";
import {
  onAuthStateChanged,
  signOut,
  signInWithPopup,
  GoogleAuthProvider,
  type User,
} from "firebase/auth";
import type { Timestamp } from "firebase/firestore";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, authClient } from "../lib/auth-client";
import { invite } from "../lib/invite";

const loading = () => (
  <p role="status" className="skeleton">
    Loading…
  </p>
);
const Circle = dynamic(() => import("./circle"), { loading });
const Contact = dynamic(() => import("./support").then((m) => m.Contact), {
  loading,
});
const Nudges = dynamic(() => import("./support").then((m) => m.Nudges), {
  loading,
});
const Week = dynamic(() => import("./review").then((m) => m.Week), { loading });
const Preferences = dynamic(
  () => import("./review").then((m) => m.Preferences),
  { loading },
);
const DeleteAccount = dynamic(
  () => import("./review").then((m) => m.DeleteAccount),
  { loading },
);
const Planner = dynamic(() => import("./planner").then((m) => m.default), {
  loading,
});
const Backlog = dynamic(() => import("./planner").then((m) => m.Backlog), {
  loading,
});
const PartnerDrafts = dynamic(
  () => import("./planner").then((m) => m.PartnerDrafts),
  { loading },
);
type Pair = {
  id: string;
  state: "waiting" | "active";
  inviteCode: string;
  inviteExpiresAt: Timestamp;
  pairedAt?: Timestamp;
  createdAt: Timestamp;
  memberIds: string[];
  members: Record<string, { displayName: string; timezone: string }>;
};

async function post(user: User, action: string, data: object = {}) {
  const res = await apiFetch("/api/pair/" + action, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + (await user.getIdToken()),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  return result;
}
function query() {
  return invite(new URLSearchParams(location.search).get("code"));
}
export function AccountLink() {
  const [user, set] = useState<User | null>(null);
  useEffect(() => {
    try {
      return onAuthStateChanged(authClient().auth, set);
    } catch {}
  }, []);
  return user ? (
    <div className="flex items-center gap-3">
      <Link href="/today">My plan</Link>
      <button
        className="button dark"
        onClick={async () => {
          await clearAccountQueue(user.uid).catch(() => {});
          await signOut(authClient().auth);
          location.replace("/");
        }}
      >
        Sign out
      </button>
    </div>
  ) : (
    <Link className="button dark" href="/login">
      Sign in ↗
    </Link>
  );
}

export default function Account() {
  const path = usePathname(),
    router = useRouter();
  const [pending, pause] = useState<User | null>(null);
  const [session, set] = useState<{
    user: User | null;
    personal?: { zone: string; since: number; circle: string; epoch: number };
    pair: Pair | null;
  } | null>(null);
  const [error, report] = useState("");
  const [busy, lock] = useState(false);
  const [morePath, setMorePath] = useState<string | null>(null);
  const moreOpen = morePath === path;
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMorePath(null);
    };
    const onPointer = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node))
        setMorePath(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [moreOpen]);
  useEffect(() => {
    let live = true,
      stopProfile = () => {},
      stopPair = () => {},
      revision = 0;
    const problem = () => {
      if (live)
        report("Could not load your account. Check your connection and retry.");
    };
    try {
      const { auth } = authClient();
      const off = onAuthStateChanged(auth, async (user) => {
        const current = ++revision;
        stopProfile();
        stopPair();
        set(null);
        pause(null);
        report("");
        if (!user) {
          set({ user: null, pair: null });
          return;
        }
        try {
          const [result, { doc, onSnapshot }, { firebaseClient }] =
            await Promise.all([
              post(user, "session", {
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              }),
              import("firebase/firestore"),
              import("../lib/firebase-client"),
            ]);
          const { db } = firebaseClient();
          if (!live || current !== revision) return;
          if (result.deleting) {
            pause(user);
            return;
          }
          let version = 0;
          let previous: string | null | undefined;
          stopProfile = onSnapshot(
            doc(db, "users", user.uid),
            (snap) => {
              if (snap.get("deleting") || !snap.exists()) {
                stopPair();
                clearAccountQueue(user.uid).catch(() => {});
                pause(user);
                return;
              }
              if (pilot) {
                set({
                  user,
                  pair: null,
                  personal: {
                    epoch: snap.get("epoch") ?? 0,
                    zone: snap.get("timezone"),
                    since: snap.get("createdAt")?.toMillis() ?? Date.now(),
                    circle: snap.get("circle") || "",
                  },
                });
                return;
              }
              if (previous === snap.get("pairId") && previous !== undefined)
                return;
              previous = snap.get("pairId");
              const generation = ++version;
              stopPair();
              set(null);
              const id = snap.data()?.pairId;
              if (!id) {
                clearAccountQueue(user.uid).catch(() => {});
                set({ user, pair: null });
                return;
              }
              stopPair = onSnapshot(
                doc(db, "pairs", id),
                (p) => {
                  const pair = { ...p.data(), id } as Pair;
                  set({ user, pair });
                },
                async () => {
                  if (!live || generation !== version || current !== revision)
                    return;
                  set(null);
                  try {
                    // Pair access can disappear before the profile listener receives its update.
                    const latest = await post(user, "membership");
                    if (!live || generation !== version || current !== revision)
                      return;
                    if (latest.deleting) {
                      pause(user);
                      return;
                    }
                    if (!latest.pairId) {
                      clearAccountQueue(user.uid).catch(() => {});
                      set({ user, pair: null });
                    } else if (latest.pairId !== id) location.replace("/today");
                    else problem();
                  } catch {
                    problem();
                  }
                },
              );
            },
            problem,
          );
        } catch {
          problem();
        }
      });
      return () => {
        live = false;
        off();
        stopProfile();
        stopPair();
      };
    } catch {
      queueMicrotask(() =>
        report(
          "Firebase is not configured. Add the web settings or use the local emulators.",
        ),
      );
    }
  }, []);
  const target = !session
    ? path
    : !session.user
      ? "/login"
      : pilot
        ? path === "/login"
          ? "/today"
          : path
        : !session.pair
          ? "/pair"
          : session.pair.state === "waiting"
            ? path === "/partner"
              ? path
              : "/pair"
            : ["/partner", "/week", "/settings", "/backlog"].includes(path)
              ? path
              : "/today";
  useEffect(() => {
    if (path === target || pending) return;
    const code = query();
    router.replace(
      target +
        (code && (target === "/login" || target === "/pair")
          ? "?code=" + code
          : ""),
    );
  }, [target, path, pending, router]);
  if (pending)
    return (
      <section className="account">
        <DeleteAccount user={pending} pending />
      </section>
    );
  if (!session || target !== path)
    return (
      <section className="notice">
        <p role="status">{error || "Loading your account…"}</p>
        {!error && (
          <div className="skeleton" aria-busy="true" aria-hidden="true" inert>
            <h2>Loading account</h2>
            <p>Checking session and pair membership</p>
          </div>
        )}
        {error && (
          <button className="button" onClick={() => location.reload()}>
            Retry
          </button>
        )}
      </section>
    );
  const { user, pair } = session;
  if (!user)
    return (
      <section className="notice">
        <h1>Welcome to planlyyy</h1>
        <p>
          {pilot
            ? "Start with your own plan. You can invite someone later."
            : "Sign in to connect with your study partner."}
        </p>
        <button
          className="button"
          disabled={busy}
          onClick={async () => {
            lock(true);
            report("");
            try {
              await signInWithPopup(
                authClient().auth,
                new GoogleAuthProvider(),
              );
            } catch (e) {
              if ((e as { code: string }).code !== "auth/popup-closed-by-user")
                report("Sign-in failed. Allow pop-ups and try again.");
            } finally {
              lock(false);
            }
          }}
        >
          Continue with Google
        </button>
        <p role="alert">{error}</p>
        <Link href="/">← Back to planlyyy</Link>
      </section>
    );
  if (pilot && session.personal) {
    const { zone, since, circle } = session.personal;
    const props = {
      user,
      zone,
      pairId: user.uid,
      epoch: session.personal.epoch,
    };
    return (
      <div key={user.uid}>
        <nav className="appnav flex-wrap" aria-label="Personal planner">
          {["today", "partner", "backlog", "week", "settings"].map((route) => (
            <Link
              key={route}
              href={"/" + route}
              aria-current={path === "/" + route ? "page" : undefined}
            >
              {route === "partner"
                ? "Circle"
                : route[0].toUpperCase() + route.slice(1)}
            </Link>
          ))}
        </nav>
        {path === "/week" ? (
          <Week
            pairId={user.uid}
            pairedAt={since}
            people={[{ uid: user.uid, name: "You", zone }]}
          />
        ) : path === "/backlog" ? (
          <Backlog {...props} />
        ) : path === "/settings" ? (
          <section className="account">
            <h1>Settings</h1>
            <Preferences uid={user.uid} />
            <InstallHelp />
            <DeleteAccount user={user} />
          </section>
        ) : path === "/pair" || path === "/partner" ? (
          <Circle key={session.personal.epoch} user={user} circle={circle} />
        ) : (
          <>
            {!circle && (
              <aside className="panel">
                <strong>Solo</strong> · Start with one task. Your plan stays
                yours when you join or leave a circle.
              </aside>
            )}
            <Planner {...props} />
          </>
        )}
      </div>
    );
  }
  const partnerId = pair?.memberIds.find((id) => id !== user.uid);
  if (pair?.state === "active" && partnerId)
    return (
      <>
        <nav className="appnav" aria-label="planlyyy">
          {["Today", "Partner", "Backlog", "Week", "Settings"].map((name) => {
            const href = "/" + name.toLowerCase();
            const mobileSecondary = name === "Week" || name === "Settings";
            return (
              <Link
                key={href}
                href={href}
                className={mobileSecondary ? "desktopOnly" : undefined}
                aria-current={path === href ? "page" : undefined}
              >
                {name}
              </Link>
            );
          })}
          <div className="mobileMore" ref={moreRef}>
            {moreOpen && (
              <div id="mobile-more-menu" className="moreMenu">
                <Link
                  href="/week"
                  aria-current={path === "/week" ? "page" : undefined}
                >
                  Week
                </Link>
                <Link
                  href="/settings"
                  aria-current={path === "/settings" ? "page" : undefined}
                >
                  Settings
                </Link>
              </div>
            )}
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls="mobile-more-menu"
              data-active={path === "/week" || path === "/settings"}
              onClick={() => setMorePath(moreOpen ? null : path)}
            >
              More
            </button>
          </div>
        </nav>
        {path === "/week" ? (
          <Week
            pairId={pair.id}
            pairedAt={(pair.pairedAt ?? pair.createdAt).toMillis()}
            people={[user.uid, partnerId].map((uid) => ({
              uid,
              zone: pair.members[uid].timezone,
              name: uid === user.uid ? "You" : pair.members[uid].displayName,
            }))}
          />
        ) : path === "/backlog" ? (
          <Backlog
            user={user}
            pairId={pair.id}
            zone={pair.members[user.uid].timezone}
          />
        ) : path === "/settings" ? (
          <section className="account">
            <h1>Settings</h1>
            <Link href="/tutorial" prefetch={false}>
              Replay tutorial
            </Link>
            <Preferences uid={user.uid} />
            <Contact uid={user.uid} pairId={pair.id} />
            <InstallHelp />
            <Pairing pair={pair} user={user} settings />
            <DeleteAccount user={user} />
          </section>
        ) : path === "/partner" ? (
          <section className="account">
            <h1>{pair.members[partnerId].displayName}</h1>
            <Nudges pairId={pair.id} uid={user.uid} partner={partnerId} />
            <PartnerDrafts
              uid={partnerId}
              zone={pair.members[partnerId].timezone}
              pairId={pair.id}
            />
          </section>
        ) : (
          <Planner
            partner={{
              uid: partnerId,
              zone: pair.members[partnerId].timezone,
              name: pair.members[partnerId].displayName,
            }}
            key={pair.id + user.uid}
            user={user}
            pairId={pair.id}
            zone={pair.members[user.uid].timezone || "Asia/Kolkata"}
          />
        )}
      </>
    );
  return (
    <>
      <Pairing
        key={pair ? pair.id + pair.inviteCode + pair.state : "new"}
        user={user}
        pair={pair}
      />
      <details className="account">
        <summary>Account settings</summary>
        <Link href="/tutorial" prefetch={false}>
          Replay tutorial
        </Link>
        <Preferences uid={user.uid} />
        <InstallHelp />
        <DeleteAccount user={user} />
      </details>
    </>
  );
}

function Pairing({
  user,
  pair,
  settings = false,
}: {
  user: User;
  pair: Pair | null;
  settings?: boolean;
}) {
  const [code, edit] = useState(query);
  const [message, say] = useState("");
  const [busy, lock] = useState(false);
  const [confirming, confirm] = useState(false);
  const expiry = pair?.inviteExpiresAt.toMillis() ?? 0;
  const [expired, expire] = useState(() => expiry <= Date.now());
  useEffect(() => {
    const timer = setTimeout(
      () => expire(true),
      Math.max(0, expiry - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expiry]);
  async function run(action: string, body: object = {}) {
    if (!navigator.onLine) {
      say("Reconnect to update your pairing.");
      return;
    }
    lock(true);
    say("");
    try {
      await post(user, action, body);
      if (action === "leave") {
        await clearAccountQueue(user.uid).catch(() => {});
        location.replace("/pair");
      }
    } catch (e) {
      say(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock(false);
    }
  }
  const waiting = pair?.state === "waiting";
  const partner = pair?.memberIds.find((id) => id !== user.uid);
  const share = pair
    ? "https://wa.me/?text=" +
      encodeURIComponent(
        "Join me on planlyyy with code " +
          pair.inviteCode +
          " " +
          location.origin +
          "/pair?code=" +
          pair.inviteCode,
      )
    : "";
  return (
    <section className="account">
      <div className="eyebrow">{user.displayName}</div>
      {!settings && (
        <h1>
          {!pair
            ? "Pair up."
            : waiting
              ? "Waiting for your partner."
              : "You’re paired."}
        </h1>
      )}
      {!pair ? (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="panel">
            <h2>Create a code</h2>
            <p>
              Invite one friend. Your code works once and expires in seven days.
            </p>
            <button
              disabled={busy}
              className="button"
              onClick={() => run("create")}
            >
              Create code
            </button>
          </div>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) run("join", { code });
            }}
          >
            <h2>Enter a code</h2>
            <label htmlFor="invite">Six-character invite</label>
            <input
              id="invite"
              required
              value={code}
              maxLength={6}
              autoComplete="off"
              onChange={(e) => edit(e.target.value.toUpperCase())}
            />
            <button disabled={busy} className="button dark">
              Join
            </button>
          </form>
        </div>
      ) : (
        <div className="panel">
          {waiting ? (
            <>
              {expired ? (
                <p>Invite expired. Regenerate your code to share it again.</p>
              ) : (
                <>
                  <h2 className="tracking-widest">{pair.inviteCode}</h2>
                  <p>Expires {new Date(expiry).toLocaleString()}</p>
                  <button
                    className="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(pair.inviteCode);
                        say("Copied.");
                      } catch {
                        say("Select the code above to copy manually.");
                      }
                    }}
                  >
                    Copy code
                  </button>
                  <a
                    className="button dark"
                    href={share}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Share invite on WhatsApp ↗
                  </a>
                  <p>Opens a draft. Choose your friend and tap Send.</p>
                </>
              )}
              <button
                disabled={busy}
                className="underline"
                onClick={() =>
                  run("rotate", { pairId: pair.id, code: pair.inviteCode })
                }
              >
                Regenerate code
              </button>
            </>
          ) : (
            <>
              <h2>{partner && pair.members[partner].displayName}</h2>
            </>
          )}
          {confirming ? (
            <div role="group" aria-label="Confirm change">
              <p>
                {waiting
                  ? "This will invalidate the invite."
                  : "Both of you will lose access to shared history. Private routines and reflections stay with you."}
              </p>
              <button
                className="button"
                disabled={busy}
                onClick={() =>
                  run("leave", {
                    pairId: pair.id,
                    requestId: crypto.randomUUID(),
                    expectedState: pair.state,
                  })
                }
              >
                {waiting ? "Confirm cancellation" : "Confirm unpair"}
              </button>
              <button onClick={() => confirm(false)}>Go back</button>
            </div>
          ) : (
            <button
              className="button sky"
              disabled={busy}
              onClick={() => confirm(true)}
            >
              {waiting ? "Cancel invite" : "Unpair"}
            </button>
          )}
        </div>
      )}
      <p role="status">{busy ? "Working…" : message}</p>
    </section>
  );
}
