"use client";
import {
  getToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
} from "firebase/app-check";
import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";

function init() {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
  if (Object.values(config).some((v) => !v))
    throw Error("Missing Firebase web configuration");
  if (process.env.NEXT_PUBLIC_PLANLY_V2 === "on" && config.projectId !== "demo-planlyyy" && !config.projectId?.endsWith("-staging"))
    throw Error("V2 requires isolated staging");
  const app = initializeApp(config);
  const site = process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY;
  const check =
    site && config.projectId !== "demo-planlyyy"
      ? initializeAppCheck(app, {
          provider: new ReCaptchaEnterpriseProvider(site),
          isTokenAutoRefreshEnabled: true,
        })
      : null;
  const auth = getAuth(app);

  if (config.projectId === "demo-planlyyy") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099");
  }
  return { auth, app, check };
}

let instance: ReturnType<typeof init> | undefined;
export function authClient() {
  if (typeof window === "undefined") throw Error("Browser required");
  return (instance ??= init());
}

export async function apiFetch(url: string, options: RequestInit) {
  const { check } = authClient();
  const headers = new Headers(options.headers);
  if (check) {
    const token = await getToken(check).catch(() => null);
    if (token) headers.set("X-Firebase-AppCheck", token.token);
  }
  return fetch(url, { ...options, headers });
}
