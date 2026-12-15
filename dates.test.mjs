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
