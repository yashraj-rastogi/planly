import Link from "next/link";
import { origin, pageMeta, pages } from "../lib/site";
export const metadata = pageMeta("/");
const structured = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: "planlyyy", url: origin },
    { "@type": "WebApplication", name: "planlyyy", url: origin,
      description: pages["/"][1], applicationCategory: "EducationalApplication",
      operatingSystem: "Web browser", offers: { "@type": "Offer", price: "0", priceCurrency: "INR" } },
  ],
};
import Sample from "../components/sample";
export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured) }} />
      <div className="hero grid items-center">
        <div>
          <div className="eyebrow">Free study accountability app for two</div>
          <h1>
            Study apart.
            <br />
            <mark>Show up</mark>
            <br />
            together.
          </h1>
          <p>
            Stay consistent with someone who keeps you accountable.
          </p>
          <a className="button" href="#steps">
            How it works ↓
          </a>
        </div>
        <Sample />
      </div>
      <ol
        id="steps"
        aria-label="How it works"
        className="grid md:grid-cols-3 gap-8"
      >
        {["Pair up", "Commit today", "Check in"].map((s, i) => (
          <li key={s}>
            <h2>
              <span>0{i + 1}</span>
              {s}
            </h2>
            <p>
              {
                [
                  "Share your private invite with one trusted partner. They can sign in and join with your code.",
                  "Hide sensitive titles before saving. Categories and scores are still shared.",
                  "Commit to lock your original goal. Extras don’t change your score. Tick tasks to share progress.",
                ][i]
              }
            </p>
          </li>
        ))}
      </ol>
      <section className="my-12 max-w-2xl space-y-4">
        <h2 className="text-3xl">Can we study together on different schedules?</h2>
        <p className="text-xl">Yes. With planlyyy, you each set your own daily goals and see what the other finished. You can practise coding in the morning while your friend revises for an exam at night. Review your week together without scheduling a video call.</p>
        <div className="flex flex-wrap gap-5 underline">
          <Link href="/study-accountability">Try a seven-day routine</Link>
          <Link href="/faq">What can my partner see?</Link>
        </div>
      </section>
    </>
  );
}
