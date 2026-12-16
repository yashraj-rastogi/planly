import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

export function firebaseAdmin() {
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(
    /\\n/g,
    "\n",
  );
  if (process.env.NEXT_PUBLIC_PLANLY_V2==="on" && (process.env.VERCEL_ENV==="production" || (projectId!=="demo-planlyyy" && (!projectId?.endsWith("-staging") || process.env.V2_STAGING_PROJECT!==projectId)))) throw Error("V2 requires isolated staging");
  const demo = projectId === "demo-planlyyy";
  if (!projectId || (!demo && projectId !== process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID))
    throw Error("Check Firebase project IDs");
  if (demo) {
    process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
    process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
  } else if (!clientEmail || !privateKey)
    throw Error("Missing Admin credentials");
  const app =
    getApps()[0] ??
    initializeApp(
      demo
        ? { projectId }
        : {
          projectId,
          credential: cert({ projectId, clientEmail, privateKey }),
        },
    );
  return { auth: getAuth(app), db: getFirestore(app) };
}
