"use client";
import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function ServiceWorkerRegister() {
  const [update, offer] = useState<ServiceWorker>();
  useEffect(() => {
    if (
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV !== "production"
    )
      return;
    let live = true;
    navigator.serviceWorker
      .register("/sw.js?v=" + process.env.NEXT_PUBLIC_BUILD, {
        updateViaCache: "none",
      })
      .then((reg) => {
        const check = () => {
          if (live && reg.waiting && navigator.serviceWorker.controller)
            offer(reg.waiting);
        };
        check();
        const watch = () =>
          reg.installing?.addEventListener("statechange", check);
        watch();
        reg.addEventListener("updatefound", watch);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return update ? (
    <aside role="status">
      Update available. Save your edits and sync pending changes first.{" "}
      <button
        onClick={() => {
          navigator.serviceWorker.addEventListener(
            "controllerchange",
            () => location.reload(),
            { once: true },
          );
          update.postMessage("ACTIVATE");
        }}
      >
        Update and reload
      </button>
    </aside>
  ) : null;
}

export function InstallHelp() {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  });
  const [status, setStatus] = useState("");

  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)");
    const onMode = () => setInstalled(media.matches);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
      setStatus("planlyyy is installed on this device.");
    };
    media.addEventListener("change", onMode);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      media.removeEventListener("change", onMode);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") {
      setPrompt(null);
      setStatus("Installing planlyyy…");
    } else {
      setStatus("Installation dismissed. You can install anytime from here.");
    }
  }

  return (
    <section className="panel">
      <h2>Install planlyyy</h2>
      {installed ? (
        <p>planlyyy is running in standalone app mode on this device.</p>
      ) : prompt ? (
        <>
          <p>
            Install planlyyy for home-screen launch and offline shell support.
          </p>
          <button type="button" className="button" onClick={install}>
            Install app
          </button>
        </>
      ) : (
        <>
          <p>
            Add planlyyy to your home screen for quick launch. Private data
            stays out of static caches, while offline draft edits sync when you
            reconnect.
          </p>
          <ul>
            <li>
              <strong>iPhone / iPad (Safari):</strong> Tap Share, then choose{" "}
              <em>Add to Home Screen</em>.
            </li>
            <li>
              <strong>Android / Desktop (Chrome or Edge):</strong> Open the
              browser menu and choose <em>Install app</em> or{" "}
              <em>Add to Home screen</em>.
            </li>
          </ul>
        </>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
