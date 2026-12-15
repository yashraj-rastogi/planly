import TutorialProvider from "../../components/tutorial/TutorialProvider";

export const metadata = {
  title: "How it works | planlyyy",
  description:
    "Play through planlyyy's interactive comic tutorial to practice pairing, private tasks, soft-lock commits, and live progress.",
};

export default function TutorialPage() {
  return (
    <div className="tutPage">
      <h1>How planlyyy works</h1>
      <p className="tutLead">
        Play seven quick comic panels to practice pairing, private tasks, and
        live accountability.
      </p>
      <a href="/login">Skip to sign in →</a>
      <TutorialProvider />
    </div>
  );
}
