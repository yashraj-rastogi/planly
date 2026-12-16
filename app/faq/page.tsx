import {pilot} from "../../lib/v2/config";
import Link from "next/link";
import { pageMeta } from "../../lib/site";

export const metadata = pageMeta("/faq");

const questions = pilot?[
 ["Can I plan alone?","Yes. Start in Today. You keep your plans when you leave a circle."],
 ["How do I join a circle?","Save an alias in Circle, share a private code and approve the request. If enabled, adults can also find people in Discover. Every member must approve additions, up to five people."],
 ["What stays private?","Earlier tasks stay private to new members. New tasks share categories, progress, scores and optional titles. Reflections and proof photos stay private."]
 ]:[
  ["What is planlyyy?", "A free web app for two study partners. Each person sets a daily plan, marks tasks complete and reviews progress with the other person."],
  ["Can I find a study partner here?", "Bring a friend you already know. The current app pairs two people by invitation. There is no public partner directory, group mode or full solo planner. You can try the sample checklist without signing in."],
  ["How do we pair up?", "Both of you sign in with Google. One person creates an invitation and privately shares the link or code. The other opens the link or enters the code to join."],
  ["What can my partner see?", "Your partner sees progress, task categories and scores. Hide a title to keep its wording and proof photo private. On visible tasks your partner can open the photo for 48 hours after upload. Reflections stay private."],
  ["How is my commitment score calculated?", "If you commit to four tasks and finish three, your score is 75%. Finishing another task added after committing counts as an extra. Your original score stays at 75%."],
  ["What if I miss a day?", "Unfinished planned tasks can move to your backlog when the day rolls over. Choose which ones to bring into today. Your partner can keep following their own plan."],
];

export default function FAQ() {
  return <article className="mx-auto my-14 max-w-2xl">
    <h1 className="text-5xl">Questions about planlyyy</h1>
    {questions.map(([q,a]) => <section key={q} className="my-7">
      <h2 className="text-2xl">{q}</h2><p className="mt-2 text-xl">{a}</p>
    </section>)}
    <Link className="underline" href="/tutorial" prefetch={false}>Walk through your first plan</Link>
  </article>;
}
