export const outcomes = ["Yes", "Partly", "No", "Too early to tell"];
export const barriers = [
  "Nothing got in the way",
  "Planning was confusing",
  "Could not find a partner",
  "Waiting for a reply",
  "Different schedules",
  "My circle went quiet",
  "I forgot to check in",
  "Something else",
];
export type Answer = { outcome: string; barrier: string; mode: string };
export function answer(outcome: unknown, barrier: unknown, count: number): Answer | null {
  if (typeof outcome !== "string" || !outcomes.includes(outcome) ||
      typeof barrier !== "string" || !barriers.includes(barrier)) return null;
  return { outcome, barrier, mode: count > 2 ? "Group" : count === 2 ? "Duo" : "Solo" };
}

export function totals(rows: Answer[]) {
  const tally = (options: string[], field: keyof Answer) =>
    options.map(label => ({ label, count: rows.filter(r => r[field] === label).length }));
  return {
    responses: rows.length,
    outcomes: tally(outcomes, "outcome"),
    barriers: tally(barriers, "barrier"),
    modes: tally(["Solo", "Duo", "Group"], "mode"),
  };
}
