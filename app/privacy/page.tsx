import {pilot} from "../../lib/v2/config";
import { pageMeta } from "../../lib/site";
import Notice from "../../components/notice";

export const metadata = pageMeta("/privacy");

export default function Page() {
  if(pilot)return <Notice title="Privacy · v2 pilot">
  Optional pilot check-ins store one answer set and mode per account. The separate opt-in activity study records enrollment time, whether you started Solo, added a task within 24 hours and opened a session on day seven. It counts sent and accepted requests by source and time from Solo enrollment to a first match. Moderators see totals. Remove either contribution in Circle → Feedback. Account deletion removes both.
  Google sign-in supplies your name, email and profile photo to Firebase. Your local timezone sets day boundaries. Solo tasks, reflections and proof photos are private. Photos expire after 48 hours and are removed by scheduled cleanup. After joining, existing members can see your alias, new task categories, status, scores and titles you choose to share. Earlier tasks stay private to new members. Leaving ends access to the shared view. Previously viewed information may have been copied.
  Adults can opt into a seven-day listing for eligible signed-in participants. Include no contact details. Invitations and introductions are visible to proposed members. Use Report or Block for unwanted contact. Moderators can review report text and the reported account ID. Reviewed reports are scheduled for removal after 30 days. Use the support link for appeals. Offline changes are saved in this browser. Delete your account in Settings to remove personal records.
  </Notice>;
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
      hours after upload. A daily job removes expired images from Firestore. Cleanup can take longer if delayed. Unpairing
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
