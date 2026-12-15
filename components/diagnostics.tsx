"use client";
import { useState, useEffect } from "react";
function safe<T extends { url: string }>(event: T) {
  const url = new URL(event.url, location.origin);
  if (
    !/^\/(login|today|week|partner|pair|backlog|settings|privacy|terms|tutorial)?$/.test(
      url.pathname,
    )
  )
    return null;
  return { ...event, url: location.origin + url.pathname };
}
let started = false;
function start() {
  if (started) return;
  started = true;
  if (process.env.NEXT_PUBLIC_METRICS === "on") {
    void import("@vercel/analytics")
      .then((m) => m.inject({ beforeSend: safe }))
      .catch(() => {});
    void import("@vercel/speed-insights")
      .then((m) => m.injectSpeedInsights({ beforeSend: safe }))
      .catch(() => {});
  }
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  let count = 0;
  function report(kind: "unhandled rejection" | "client error") {
    if (++count > 5) return;
    void import("@sentry/browser")
      .then((s) => {
        if (!s.getClient())
          s.init({
            dsn,
            defaultIntegrations: false,
            beforeSend: (e) => ({
              type: e.type,
              event_id: e.event_id,
              timestamp: e.timestamp,
              level: "error",
              message:
                e.message === "client error"
                  ? "client error"
                  : "unhandled rejection",
            }),
          });
        s.captureMessage(kind, "error");
      })
      .catch(() => {});
  }
  window.addEventListener("error", () => report("client error"));
  window.addEventListener("unhandledrejection", () =>
    report("unhandled rejection"),
  );
}
export default function Diagnostics() {
  const [enabled, set] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("diagnostics") === "yes") {
        start();
        queueMicrotask(() => set(true));
      }
    } catch {}
  }, []);
  if (
    !process.env.NEXT_PUBLIC_SENTRY_DSN &&
    process.env.NEXT_PUBLIC_METRICS !== "on"
  )
    return null;
  return (
    <button
      onClick={() => {
        try {
          localStorage.setItem("diagnostics", enabled ? "no" : "yes");
          if (enabled) location.reload();
          else {
            start();
            set(true);
          }
        } catch {
          window.alert("Browser storage is unavailable.");
        }
      }}
    >
      {enabled
        ? "Disable diagnostics and reload"
        : "Allow optional diagnostics"}
    </button>
  );
}
