import Link from "next/link";
import { pageMeta } from "../../lib/site";

export const metadata = pageMeta("/study-accountability");

export default function Guide() {
  return <article className="mx-auto my-14 max-w-2xl space-y-6 text-xl">
    <div className="eyebrow">Seven-day study guide</div>
    <h1 className="text-5xl">How to stay consistent with a study partner</h1>
    <p>Pick one small task each morning, agree on what counts as finished and check in once in the evening. After seven days, compare what you planned with what you finished. You can do this in a chat or use planlyyy to keep a record.</p>
    <h2 className="text-3xl">Day 1 · Agree on a routine</h2>
    <p>Choose a friend who can check in regularly. Different subjects are fine. Agree on a time window, what you want kept private and whether a reminder is welcome.</p>
    <blockquote className="border-l-4 pl-5">Want to try this for a week? Let’s share one goal before class and check in by 9 pm. If either of us misses a day, we’ll pick it back up tomorrow.</blockquote>
    <h2 className="text-3xl">Days 2–6 · Make progress easy to check</h2>
    <p>For DSA placement prep, replace “study arrays” with “solve Two Sum and explain why the hash map approach works.” Your friend might choose “complete 15 mock questions and review every mistake.” Both have a clear finish line.</p>
    <p>In planlyyy, enter each task before you commit. Tick it when done. If you also solve a bonus problem, add it as an extra. When a task slips, decide whether to bring it back from the backlog or break it into a smaller step.</p>
    <h2 className="text-3xl">Day 7 · Review the week together</h2>
    <p>Open Week and compare each person’s results with their own commitments. If you finished 6 of 10 original tasks, look at the four you missed. Were they too large, poorly timed or no longer important? Change one thing for next week.</p>
    <p>Ask each other whether the check-ins helped. If a daily reminder felt like pressure, try checking progress quietly and saving feedback for the weekly review.</p>
    <div className="flex flex-wrap gap-5 items-center">
      <Link href="/login" prefetch={false} className="button">Start with a friend</Link>
      <Link className="underline" href="/faq">Read the pairing and privacy FAQ</Link>
    </div>
  </article>;
}
