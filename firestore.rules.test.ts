import test from "node:test";
import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
} from "@firebase/rules-unit-testing";

test("private records deny reads, queries and writes to all clients", async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error("Run npm test");
  const env = await initializeTestEnvironment({
    projectId: "demo-planly",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
  try {
    for (const ctx of [
      env.unauthenticatedContext(),
      env.authenticatedContext("alice"),
    ]) {
      const db = ctx.firestore();
      for (const path of ["users/alice", "pairs/example/days/today"]) {
        const ref = db.doc(path);
        await assertFails(ref.get());
        await assertFails(ref.parent.get());
        await assertFails(ref.set({ title: "test" }));
        await assertFails(ref.delete());
      }
    }
  } finally {
    await env.cleanup();
  }
});
