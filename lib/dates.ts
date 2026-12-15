export function localDay(timeZone: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
}
export function shift(date: string, n = 1) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function weekday(date: string) {
  return new Date(date + "T12:00:00Z").getUTCDay() || 7;
}
export function readable(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

// Locate the next calendar boundary without assuming a 24-hour local day.
export function toMidnight(zone: string, now = Date.now()) {
  const fmt = new Intl.DateTimeFormat("sv-SE", { timeZone: zone });
  const date = fmt.format(now);
  let low = now,
    high = now + 48 * 3600000;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (fmt.format(mid) === date) low = mid;
    else high = mid;
  }
  return high - now;
}
