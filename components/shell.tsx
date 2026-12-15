"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
const loading = () => (
  <p role="status" className="skeleton">
    Opening planlyyy…
  </p>
);
const Account = dynamic(() => import("./account"), { ssr: false, loading });
const Menu = dynamic(() => import("./account").then((m) => m.AccountLink), {
  ssr: false,
});
export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const account = [
    "/login",
    "/today",
    "/pair",
    "/partner",
    "/week",
    "/settings",
    "/backlog",
  ].includes(path);
  return (
    <>
      <header className="flex justify-between items-center">
        <Link href="/" className="brand">
          <span aria-hidden>✓</span>planlyyy
        </Link>
        {account ? (
          <Menu />
        ) : (
          <Link prefetch={false} className="button dark" href="/login">
            Sign in / Open plan ↗
          </Link>
        )}
      </header>
      <main id="main-content" tabIndex={-1} className="flex-1">
        {children}
        {account && <Account />}
      </main>
    </>
  );
}
