import { firebaseAdmin } from "../../../lib/firebase-admin";
import { purge } from "../../../lib/proofs";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null, { status: 401 });
  const { db } = firebaseAdmin();
  const photos = await purge(
    db,
    db.collection("proofImages").where("expires", "<=", Date.now()),
    10,
  );
  const counters = await purge(
    db,
    db.collection("rateLimits").where("expiresAt", "<=", new Date()),
    10,
  );
  for (const name of ["circleCodes","requests"])await purge(db,db.collection(name).where("expires","<=",Date.now()),10);
  await purge(db,db.collection("reports").where("reviewedAt","<=",Date.now()-30*86400000),10);
  return Response.json(
    { photos, counters },
    { headers: { "Cache-Control": "no-store" } },
  );
}
