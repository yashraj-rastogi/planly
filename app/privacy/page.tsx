import Notice from "../../components/notice";
export const metadata = {
  title: "Privacy | Planly",
  description:
    "The sample checklist stays in this tab. It resets on reload. This preview does not send your tasks to Firebase.",
};
export default function Page() {
  return (
    <Notice title="Privacy">
      The sample checklist stays in this tab. It resets on reload. This preview
      does not send your tasks to Firebase.
    </Notice>
  );
}
