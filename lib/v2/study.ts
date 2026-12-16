const day = 86400000;
export type Study = {
  start: number;
  task?: boolean;
  returned?: boolean;
  solo?: boolean;
  inviteSent?: number;
  inviteAccepted?: number;
  discoverSent?: number;
  discoverAccepted?: number;
  firstMatchHours?: number;
};
export function studyWindow(start: number, now: number) {
  const age = now - start;
  return { first: age >= 0 && age < day, seventh: age >= 7 * day && age < 8 * day };
}
export function summarize(rows: Study[], now: number) {
  const mature = (days: number) => rows.filter(r => r.start <= now - days * day);
  const first = mature(1);
  const seventh = mature(8);
  const solo = seventh.filter(r => r.solo);

  const channels = (["invite","discover"] as const).map(key => ({
    label: key === "invite" ? "Private requests accepted" : "Discover requests accepted",
    count: rows.reduce((sum,r) => sum + (r[`${key}Accepted`] ?? 0), 0),
    total: rows.reduce((sum,r) => sum + (r[`${key}Sent`] ?? 0), 0),
  }));
  return [
    ...channels,
    { label: "Created a task within 24 hours", count: first.filter(r => r.task).length, total: first.length },
    { label: "Opened a session on day 7", count: seventh.filter(r => r.returned).length, total: seventh.length },
    { label: "Day 7 return among Solo starters", count: solo.filter(r => r.returned).length, total: solo.length },
  ];
}

export function medianMatchHours(rows: Study[]) {
  const hours = rows.flatMap(r => r.firstMatchHours === undefined ? [] : [r.firstMatchHours]).sort((a,b) => a-b);
  if (!hours.length) return null;
  const mid = Math.floor(hours.length / 2);
  return (hours[mid] + hours[Math.floor((hours.length - 1) / 2)]) / 2;
}
