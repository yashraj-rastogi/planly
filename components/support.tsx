"use client";
import { useEffect, useState } from "react";
import {
  doc,
  onSnapshot,
  deleteDoc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { firebaseClient } from "../lib/firebase-client";
import { draftUrl, phonePattern } from "../lib/whatsapp";

type IDs = { uid: string; pairId: string };
function record(pairId: string, group: string, id: string) {
  return doc(firebaseClient().db, "pairs", pairId, group, id);
}
function useNumber(pairId: string, id: string) {
  const [value, set] = useState<string | null>();
  useEffect(
    () =>
      onSnapshot(
        record(pairId, "contactProfiles", id),
        (s) => set(s.get("whatsappNumber") ?? ""),
        () => set(null),
      ),
    [pairId, id],
  );
  return value;
}
export function Contact({ uid, pairId }: IDs) {
  const saved = useNumber(pairId, uid);
  const [value, edit] = useState<string>();
  const [message, say] = useState("");
  const [busy, lock] = useState(false);
  async function save(clear = false) {
    const number = (value ?? saved ?? "").trim();
    if (!clear && !phonePattern.test(number)) {
      say("Use 8–15 digits, including the country code, without + or spaces.");
      return;
    }
    if (!navigator.onLine) {
      say("Reconnect to change your number.");
      return;
    }
    lock(true);
    try {
      const ref = record(pairId, "contactProfiles", uid);
      if (clear) await deleteDoc(ref);
      else await setDoc(ref, { whatsappNumber: number });
      edit(undefined);
      say(clear ? "Number cleared." : "Number saved.");
    } catch {
      say("Could not save. Please retry.");
    } finally {
      lock(false);
    }
  }
  return (
    <form
      className="support"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h2>WhatsApp contact</h2>
      <p>
        Optional. Your current study partner can read this number. Leave it
        blank to use the contact picker.
      </p>
      <label htmlFor="phone">Number with country code</label>
      <input
        id="phone"
        type="tel"
        inputMode="numeric"
        placeholder="919876543210"
        maxLength={15}
        value={value ?? saved ?? ""}
        onChange={(e) => {
          edit(e.target.value);
          say("");
        }}
      />
      <p>Example for India · 91 followed by your 10-digit number.</p>
      <button className="button" disabled={busy || saved == null}>
        Save number
      </button>
      <button
        type="button"
        disabled={busy || !saved}
        onClick={() => save(true)}
      >
        Clear number
      </button>
      <p role="status">
        {saved === null ? "Could not read settings. Reload to retry." : message}
      </p>
    </form>
  );
}
export function Nudges({
  uid,
  pairId,
  partner,
  compact = false,
}: IDs & { partner: string; compact?: boolean }) {
  const [latest, receive] = useState("");
  const [draft, edit] = useState("");
  const [sent, confirm] = useState("");
  const [busy, lock] = useState(false);
  const [failed, error] = useState(false);
  const [open, show] = useState(!compact);
  const phone = useNumber(pairId, partner);
  useEffect(
    () =>
      onSnapshot(
        record(pairId, "nudges", partner),
        (s) => receive(s.get("recipientId") === uid ? s.get("text") : ""),
        () => receive("Could not load nudges."),
      ),
    [pairId, uid, partner],
  );
  async function submit() {
    const text = draft.trim();
    if (!text || text.length > 280 || busy) return;
    if (!navigator.onLine) {
      error(true);
      return;
    }
    lock(true);
    error(false);
    confirm("");
    try {
      await setDoc(record(pairId, "nudges", uid), {
        recipientId: partner,
        text,
        sentAt: serverTimestamp(),
      });
      edit("");
      confirm(text);
    } catch {
      error(true);
    } finally {
      lock(false);
    }
  }
  function link(text: string, label: string) {
    return (
      <a
        target="_blank"
        rel="noopener noreferrer"
        href={draftUrl(phone ?? "", text, location.origin)}
      >
        {label} ↗
      </a>
    );
  }
  return (
    <section className="support">
      {latest && (
        <div className="incoming" aria-live="polite">
          <strong>Latest nudge</strong>
          <p>{latest}</p>
        </div>
      )}
      {compact && (
        <button
          className="button"
          aria-expanded={open}
          onClick={() => show(!open)}
        >
          {open ? "Close nudge" : "Nudge partner"}
        </button>
      )}
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label htmlFor="nudge">Send your partner a nudge</label>
          <textarea
            id="nudge"
            rows={2}
            maxLength={280}
            placeholder="How’s your study session going?"
            disabled={busy}
            value={draft}
            onChange={(e) => {
              edit(e.target.value);
              confirm("");
              error(false);
            }}
          />
          <div>{draft.length}/280</div>
          <button className="button" disabled={busy || !draft.trim()}>
            {busy ? "Saving…" : failed ? "Retry" : "Send nudge"}
          </button>
          {failed && (
            <p role="alert">
              Could not save your nudge. Check your connection and retry.
            </p>
          )}
          {sent && (
            <div role="status">
              Saved in planlyyy. {link(sent, "Open nudge in WhatsApp")}
            </div>
          )}
        </form>
      )}
      {!compact && link("How’s your study plan going?", "Ping on WhatsApp")}
      {(!compact || sent) && (
        <p>
          WhatsApp opens a draft{" "}
          {phone ? "for your partner" : "with the contact picker"}. Review it
          before tapping Send.
        </p>
      )}
    </section>
  );
}
const presets = ["Keep going", "Well done", "You've got this", "Almost there"];
export function Reaction({
  pairId,
  taskId,
  editable = false,
}: {
  pairId: string;
  taskId: string;
  editable?: boolean;
}) {
  const [kind, set] = useState("");
  const [busy, lock] = useState(false);
  const [error, say] = useState("");
  useEffect(
    () =>
      onSnapshot(
        record(pairId, "reactions", taskId),
        (s) => set(s.get("kind") ?? ""),
        () => say("Could not load reactions."),
      ),
    [pairId, taskId],
  );
  async function react(next: string) {
    const uid = firebaseClient().auth.currentUser?.uid;
    if (!uid || busy) return;
    if (!navigator.onLine) {
      say("Reconnect to react.");
      return;
    }
    lock(true);
    say("");
    try {
      const ref = record(pairId, "reactions", taskId);
      if (next === kind) await deleteDoc(ref);
      else
        await setDoc(ref, {
          taskId,
          senderUid: uid,
          kind: next,
          updatedAt: serverTimestamp(),
        });
    } catch {
      say("Could not update. Try again.");
    } finally {
      lock(false);
    }
  }
  if (!editable)
    return kind ? <p aria-live="polite">Partner · {kind}</p> : null;
  return (
    <div className="reactions" role="group" aria-label="React to this task">
      {presets.map((label) => (
        <button
          key={label}
          disabled={busy}
          aria-pressed={label === kind}
          onClick={() => react(label)}
        >
          {label === kind ? "✓ " : ""}
          {label}
        </button>
      ))}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
