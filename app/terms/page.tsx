import Notice from "../../components/notice";
export const metadata = {
  title: "Terms | Planly",
  description: "Development preview terms for sample and saved data.",
};
export default function Page() {
  return (
    <Notice title="Terms">
      This is a development preview. Use the sample to explore Planly. Sample
      checklist changes reset on reload. Account and pairing changes are saved.
    </Notice>
  );
}
