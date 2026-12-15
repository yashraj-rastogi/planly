import Sample from "../components/sample";
export default function Home() {
  return (
    <>
      <div className="hero grid items-center">
        <div>
          <div className="eyebrow">Study planner for two</div>
          <h1>
            Study apart.
            <br />
            <mark>Show up</mark>
            <br />
            together.
          </h1>
          <p>
            Make a daily plan with a friend. See what each of you finished, even
            when you’re studying for different goals.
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
    </>
  );
}
