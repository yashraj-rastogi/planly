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
export type ResultDay = {
  date: string;
  committedAt?: unknown;
  rest?: boolean;
  totalCount: number;
  doneCount: number;
  extraDone: number;
  originalIds?: string[];
  drafts?: number;
  incomplete?: boolean;
};
export function summarize(
  history: Record<string, ResultDay>,
  start: string,
  today: string,
  paired: string,
) {
  const dates = Array.from({ length: 7 }, (_, i) => shift(start, i));
  let committed = 0,
    fulfilled = 0,
    missed = 0,
    uncommitted = 0,
    rest = 0,
    extras = 0,
    total = 0,
    done = 0,
    streak = 0;
  let paused = false;
  const end = dates[6] < today ? dates[6] : shift(today, -1);
  for (let date = paired; date <= end; date = shift(date)) {
    if (weekday(date) === 1) paused = false;
    const d = history[date];
    if (d?.rest && !paused) {
      paused = true;
      continue;
    }
    if (
      !d?.rest &&
      d?.committedAt &&
      d.totalCount > 0 &&
      d.doneCount === d.totalCount
    )
      streak++;
    else streak = 0;
  }
  const rows = dates.map((date) => {
    const d = history[date];
    const provisional = date === today;
    const base = {
      date,
      provisional,
      percent: "—",
      counts: "",
      incomplete: false,
    };
    if (date > today || date < paired)
      return {
        ...base,
        status: date > today ? "Upcoming" : "Before pairing",
        provisional: false,
      };
    if (d?.rest) {
      rest++;
      return { ...base, status: "Rest day" };
    }
    if (!d?.committedAt) {
      uncommitted++;
      return {
        ...base,
        status: d?.drafts ? "Planning" : "Not planned",
        incomplete: !!d?.incomplete,
      };
    }
    committed++;
    extras += d.extraDone ?? 0;
    if (!d.originalIds?.length || !d.totalCount)
      return { ...base, status: "Legacy" };
    total += d.totalCount;
    done += d.doneCount;
    const complete = d.doneCount === d.totalCount;
    if (complete) fulfilled++;
    else if (!provisional) missed++;
    return {
      ...base,
      status: complete
        ? "Completed"
        : !provisional
          ? "Missed"
          : d.doneCount
            ? "In progress"
            : "Committed",
      counts: d.doneCount + "/" + d.totalCount,
      percent: Math.round((100 * d.doneCount) / d.totalCount) + "%",
      incomplete: !complete || !!d.incomplete,
    };
  });
  return {
    rows,
    committed,
    fulfilled,
    missed,
    uncommitted,
    rest,
    extras,
    done,
    total,
    streak,
    percent: total ? Math.round((100 * done) / total) + "%" : "—",
  };
}
