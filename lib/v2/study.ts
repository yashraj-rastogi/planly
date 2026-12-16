const day = 86400000;
export type Study = {
  start: number;
  task?: boolean;
  returned?: boolean;
  solo?: boolean;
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
  return [
    { label: "Created a task within 24 hours", count: first.filter(r => r.task).length, total: first.length },
    { label: "Opened a session on day 7", count: seventh.filter(r => r.returned).length, total: seventh.length },
    { label: "Day 7 return among Solo starters", count: solo.filter(r => r.returned).length, total: solo.length },
  ];
}
