import test from "node:test";
import assert from "node:assert/strict";
import { localDay, shift, toMidnight } from "./lib/dates.ts";

test("calendar rollover respects DST, different partners and sleeping tabs", (t) => {
  const hour = 3600000;
  const ny = "America/New_York";
  assert.equal(toMidnight(ny, Date.parse("2026-03-08T05:00:00Z")), 23 * hour);
  assert.equal(toMidnight(ny, Date.parse("2026-11-01T04:00:00Z")), 25 * hour);
  const zone = "Asia/Kolkata";
  const now = Date.parse("2026-12-31T18:29:59Z");
  assert.equal(toMidnight(zone, now), 1000);
  t.mock.timers.enable({ apis: ["Date"], now });
  assert.equal(localDay(zone), "2026-12-31");
  t.mock.timers.tick(1000);
  assert.equal(localDay(zone), "2027-01-01");
  assert.equal(localDay(ny), "2026-12-31");
  t.mock.timers.tick(48 * hour);
  assert.equal(localDay(zone), "2027-01-03");
  assert.equal(shift("2028-02-28"), "2028-02-29");
});

import { draftUrl } from "./lib/whatsapp.ts";
test("WhatsApp draft preserves line breaks and uses only validated numbers", () => {
  const text = "How’s it going? 📚\nA & B + C #1";
  for (const [number, path] of [
    ["919876543210", "/919876543210"],
    ["", "/"],
    ["123?other", "/"],
    ["0", "/"],
  ]) {
    const link = new URL(draftUrl(number, text, "https://example.org"));
    assert.equal(link.origin, "https://wa.me");
    assert.equal(link.pathname, path);
    assert.equal(
      link.searchParams.get("text"),
      text + "\n\nhttps://example.org/partner",
    );
  }
});

import { summarize } from "./lib/dates.ts";
test("weighted review ignores future days, pauses once and keeps today provisional", () => {
  const monday = "2026-12-14";
  const day = (doneCount, totalCount, extraDone = 0) => ({
    committedAt: true,
    originalIds: ["original"],
    doneCount,
    totalCount,
    extraDone,
  });
  const history = Object.fromEntries(
    [
      day(1, 1),
      { rest: true },
      day(3, 3),
      day(0, 6, 2),
      { rest: true },
      day(1, 1),
      day(1, 1),
    ].map((d, i) => [shift(monday, i), d]),
  );
  const review = (n) => summarize(history, monday, shift(monday, n), monday);
  const thu = review(3);
  assert.equal(thu.percent, "40%");
  assert.equal(thu.streak, 2);
  assert.equal(thu.missed, 0);
  assert.equal(thu.fulfilled, 2);
  assert.equal(thu.extras, 2);
  assert.equal(thu.rows[3].provisional, true);
  assert.equal(thu.rows[4].status, "Upcoming");
  assert.equal(review(7).missed, 1);
  history[shift(monday, 3)] = day(6, 6);
  assert.equal(review(5).streak, 0);
  assert.equal(review(7).streak, 2);
  assert.equal(summarize({}, monday, shift(monday, 7), monday).percent, "—");
  assert.equal(
    summarize({}, monday, shift(monday, 7), shift(monday, 5)).uncommitted,
    2,
  );
});
