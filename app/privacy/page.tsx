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
      partner can read your name, photo and timezone. Unpairing ends shared
      access.
    </Notice>
  );
}
