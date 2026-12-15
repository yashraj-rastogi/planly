import Link from "next/link";

export default function Notice({
  title,
  secondary,
  children,
}: {
  title: string;
  secondary?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section className="notice">
      <h1>{title}</h1>
      <p>{children}</p>
      <div className="flex flex-wrap gap-3">
        <Link className="button" href="/">
          ← Back to planlyyy
        </Link>
        {secondary && (
          <Link className="button dark" href={secondary.href}>
            {secondary.label}
          </Link>
        )}
      </div>
    </section>
  );
}
