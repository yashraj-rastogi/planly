"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section role="alert">
      <h1>Couldn’t load this page</h1>
      <p>Check your connection. Save any open drafts before reloading.</p>
      <button onClick={reset}>Retry</button>{" "}
      <button onClick={() => location.reload()}>Reload</button>
    </section>
  );
}
