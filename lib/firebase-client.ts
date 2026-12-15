"use client";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { authClient } from "./auth-client";
export { apiFetch } from "./auth-client";
function init() {
  const client = authClient();
  const db = getFirestore(client.app);
  if (client.app.options.projectId === "demo-planlyyy")
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  return { ...client, db };
}
let instance: ReturnType<typeof init> | undefined;
export function firebaseClient() {
  return (instance ??= init());
}
