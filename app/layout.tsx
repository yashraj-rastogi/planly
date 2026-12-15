import localFont from "next/font/local";
import Link from "next/link";
import "./globals.css";

const title = localFont({
  src: "../node_modules/@fontsource/eczar/files/eczar-latin-800-normal.woff2",
  weight: "800",
  variable: "--display",
});
const body = localFont({
  src: "../node_modules/@fontsource/mukta/files/mukta-latin-400-normal.woff2",
  variable: "--body",
});
const label = localFont({
  src: "../node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2",
  variable: "--label",
});
export const metadata = {
  title: "Planly: study with a partner who sees your plan",
  description:
    "Commit to a daily plan and let a friend see whether you kept it.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={[title.variable, body.variable, label.variable].join(" ")}
    >
      <body className="min-h-screen flex flex-col">
        <header className="flex justify-between items-center">
          <Link href="/" className="brand">
            <span aria-hidden>✓</span>Planly
          </Link>
          <Link className="button dark" href="/login">
            Sign in ↗
          </Link>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="flex items-center gap-6">
          <strong className="mr-auto">Planly</strong>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </footer>
      </body>
    </html>
  );
}
