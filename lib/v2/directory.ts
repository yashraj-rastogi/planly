import type {
  Firestore,
  Transaction,
  DocumentData,
} from "firebase-admin/firestore";
import { FieldPath } from "firebase-admin/firestore";
import { blockKey, clean, discover, hour, key, requireThat } from "./circles";
import { interests, modes, times } from "./config";

export function saveProfile(data: DocumentData, me: DocumentData) {
  const alias = clean(data.alias, 32);
  const adult = data.adult === true;
  if (!data.publish) return { alias, adult, listing: null };
  requireThat(
    discover() && adult && !me.suspended && !me.circle,
    "Listing requires an eligible adult Solo account.",
  );
  requireThat(
    modes.includes(data.mode) &&
      times.includes(data.time) &&
      Array.isArray(data.categories) &&
      data.categories.length >= 1 &&
      data.categories.length <= interests.length &&
      data.categories.every((x: (typeof interests)[number]) =>
        interests.includes(x),
      ),
  );
  return {
    alias,
    adult,
    listing: {
      alias,
      bio: clean(data.bio, 180),
      mode: data.mode,
      time: data.time,
      language: clean(data.language, 32),
      categories: [...new Set(data.categories)],
      expires: Date.now() + 7 * 24 * hour,
    },
  };
}
export async function search(
  db: Firestore,
  tx: Transaction,
  uid: string,
  me: DocumentData,
  data: DocumentData,
) {
  requireThat(
    discover() && me.adult && !me.suspended,
    "Enable adult discovery in your profile first.",
  );
  // Read one bounded page, excluding private fields from the response.
  let q = db
    .collection("users")
    .where("listing.expires", ">", Date.now())
    .orderBy("listing.expires")
    .orderBy(FieldPath.documentId())
    .limit(12)
    .select("listing", "suspended", "deleting", "circle");
  if (data.cursor) {
    requireThat(Number.isSafeInteger(data.cursor.expires));
    q = q.startAfter(data.cursor.expires, key(data.cursor.id));
  }
  const page = await tx.get(q);
  const matches = page.docs.filter((d) => {
    const l = d.get("listing");
    return (
      d.id !== uid &&
      !d.get("deleting") &&
      !d.get("circle") &&
      !d.get("suspended") &&
      (!data.mode || l.mode === "Both" || l.mode === data.mode) &&
      (!data.category || l.categories.includes(data.category)) &&
      (!data.time || l.time === "Flexible" || l.time === data.time) &&
      (!data.language ||
        l.language.toLowerCase().includes(String(data.language).toLowerCase()))
    );
  });
  const blocks = matches.length
    ? await tx.getAll(
        ...matches.flatMap((d) =>
          [blockKey(uid, d.id), blockKey(d.id, uid)].map((k) =>
            db.doc("blocks/" + k),
          ),
        ),
      )
    : [];
  const last = page.docs.at(-1);
  return {
    results: matches
      .filter((_, i) => !blocks[i * 2].exists && !blocks[i * 2 + 1].exists)
      .map((d) => ({ id: d.id, ...d.get("listing") })),
    cursor:
      page.size === 12 && last
        ? { expires: last.get("listing.expires"), id: last.id }
        : null,
  };
}
