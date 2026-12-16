import {pilot} from "../lib/v2/config";
import Diagnostics from "../components/diagnostics";
import Shell from "../components/shell";
import { ServiceWorkerRegister } from "../components/pwa";
import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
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
export const metadata: Metadata = {
  title: "planlyyy: study with a partner who sees your plan",
  description:
    "Commit to a daily plan and let a friend see whether you kept it.",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
};
export const viewport: Viewport = {
  themeColor: "#0f1f1a",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={[title.variable, body.variable, label.variable].join(" ")}
    >
      <body className="min-h-screen flex flex-col">
        <a href="#main-content" className="skip-link visually-hidden">
          Skip to main content
        </a>
        <ServiceWorkerRegister />
        <Shell>{children}</Shell>
        <footer className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <strong className="mr-auto">planlyyy</strong>
          {process.env.NEXT_PUBLIC_SUPPORT_EMAIL && (
            <a href={"mailto:" + process.env.NEXT_PUBLIC_SUPPORT_EMAIL}>
              Feedback or report abuse
            </a>
          )}
          <Link prefetch={false} href="/tutorial">
            How it works
          </Link>
          <Link href="/study-accountability">Study guide</Link>
          <Link href="/faq">FAQ</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          {!pilot && <Diagnostics />}
        </footer>
        {!pilot && <Analytics />}
      </body>
    </html>
  );
}
