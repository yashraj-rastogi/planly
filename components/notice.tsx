import Link from "next/link";
export default function Notice({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="notice">
      <h2>{title}</h2>
      <p>{children}</p>
      <Link className="button" href="/">
        ← Back to Planly
      </Link>
    </section>
  );
}
