// Only explicit, isolated builds may enable the pilot.
export const pilot = process.env.NEXT_PUBLIC_PLANLY_V2 === "on";
export const workspace = pilot ? "plans" : "pairs";
export const interests = [
  "DSA & Placements",
  "College & Exams",
  "Open to anyone",
  "GATE",
  "UPSC",
  "Fitness",
  "Habit building",
  "JEE",
  "NEET",
] as const;
export const modes = ["Duo", "Group", "Both"] as const;
export const times = ["Morning", "Afternoon", "Evening", "Flexible"] as const;
