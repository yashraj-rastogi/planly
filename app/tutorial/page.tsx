import { pageMeta } from "../../lib/site";
import TutorialProvider from "../../components/tutorial/TutorialProvider";

export const metadata = pageMeta("/tutorial");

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
