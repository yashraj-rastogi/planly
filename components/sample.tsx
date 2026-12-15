"use client";
import { useState } from "react";

const tasks = [
  "Solve two array problems",
  "Review probability notes",
  "Finish project README",
];
export default function Sample() {
  const [done, set] = useState([true, true, false]);
  const count = done.filter(Boolean).length;
  return (
    <section className="sheet" aria-label="Interactive sample plan">
      <div className="flex items-center justify-between">
        <h2>Today’s plan</h2>
        <small>Sample</small>
      </div>
      {tasks.map((task, i) => (
        <label key={task} className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={done[i]}
            onChange={() => set(done.map((v, j) => (i === j ? !v : v)))}
          />
          <span>{task}</span>
        </label>
      ))}
      <div className="summary" aria-live="polite">
        {count} of 3 committed · {Math.round((count / 3) * 100)}%
      </div>
      <progress aria-label="Sample progress" value={count} max={3} />
      <div className="partner flex items-center gap-3">
        <b aria-hidden>A</b>
        <span>Anya’s plan</span>
        <span className="ml-auto">1 of 2 done</span>
      </div>
    </section>
  );
}
