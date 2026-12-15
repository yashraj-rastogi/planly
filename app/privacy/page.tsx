import Notice from "../../components/notice";

export const metadata = {
  title: "Privacy | planlyyy",
  description:
    "How planlyyy handles Google sign-in, shared partner data, private records and offline storage.",
};

export default function Page() {
  return (
    <Notice title="Privacy">
      The sample checklist stays in your browser tab and resets on reload. When
      you sign in with Google, planlyyy stores your name, email, photo URL and
      detected timezone in Firebase. Your paired study partner can see your
      display name, photo, timezone, optional WhatsApp number, shared task
      categories, scores, reactions, nudges and task titles when visibility is
      on. Hidden task titles, proof photos on hidden tasks, original commitment
      wording, routines, backlog entries and reflections remain private to you.
      Your partner can open proof photos on visible tasks. Access expires 48
      hours after upload. Private cloud storage schedules deletion after two
      days. Processing may take longer, including for replaced photos. Unpairing
      ends shared access. Archived plan records are retained until account
      deletion. Optional diagnostics send page paths and performance
      measurements to Vercel and error categories to Sentry. The providers
      receive your network address. You can switch diagnostics off in the
      footer. Your choice and tutorial completion are stored on this device.
      Offline draft edits stored locally in IndexedDB are cleared when you sign
      out, unpair or delete your account. Deleting your account removes your
      profile, history and Firebase Auth account. Updated 15 December 2026.
    </Notice>
  );
}
