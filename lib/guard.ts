import "server-only";
import { getAppCheck } from "firebase-admin/app-check";
import type { Firestore } from "firebase-admin/firestore";
import { createHash } from "node:crypto";
export async function guard(
  req: Request,
  db: Firestore,
  uid: string,
  kind: "pair" | "write" | "view" | "delete" | "photo",
) {
  const mode = process.env.APP_CHECK_MODE;
  if (mode === "monitor" || mode === "enforce") {
    const token = req.headers.get("x-firebase-appcheck");
    const result =
      token &&
      (await getAppCheck()
        .verifyToken(token)
        .catch(() => null));
    if (!result || result.appId !== process.env.NEXT_PUBLIC_FIREBASE_APP_ID) {
      console.warn("App Check missing or invalid", kind);
      if (mode === "enforce")
        return Response.json(
          { error: "Refresh and verify this browser." },
          { status: 403 },
        );
    }
  }
  const limit = { pair: 10, write: 120, view: 90, delete: 6, photo: 15 }[kind];
  const ref = db.collection("rateLimits").doc(
    createHash("sha256")
      .update(uid + "/" + kind)
      .digest("hex"),
  );
  const minute = Math.floor(Date.now() / 60000);
  const allowed = await db.runTransaction(async (tx) => {
    const row = await tx.get(ref);
    const count = row.get("minute") === minute ? row.get("count") : 0;
    if (count >= limit) return false;
    tx.set(ref, {
      minute,
      count: count + 1,
      expiresAt: new Date((minute + 2) * 60000),
    });
    return true;
  });
  if (!allowed)
    return Response.json(
      { error: "Too many requests. Try again in a minute." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
}
