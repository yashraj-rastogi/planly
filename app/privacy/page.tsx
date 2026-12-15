import Notice from "../../components/notice";
export const metadata = {
  title: "Privacy | Planly",
  description:
    "How Planly handles Google profiles, sample tasks and pair access.",
};
export default function Page() {
  return (
    <Notice title="Privacy">
      The sample checklist stays in this tab. It resets on reload. Signing in
      stores your Google name, email, photo and timezone in Firebase. Your
      partner can read your name, photo, timezone, optional contact number and
      shared task details. Hiding a title also hides the proof link. Scores
      remain visible. Reflections are private. Unpairing ends shared access.
    </Notice>
  );
}
