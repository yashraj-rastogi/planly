export type MascotPose = "idle" | "talking" | "celebrating" | "confused";

export type TutorialStepId =
  | "intro"
  | "pair"
  | "privacy"
  | "commit"
  | "tick"
  | "react"
  | "finale";

export type TutorialStep = {
  id: TutorialStepId;
  panelLabel: string;
  title: string;
  pose: MascotPose;
  speech: string;
  doneSpeech: string;
  wrongClickSpeech: string;
  hint: string;
  instruction: string;
  sfx: string;
  bgMotif: "bolts" | "tickets" | "folders" | "padlocks" | "bars" | "cheers" | "confetti";
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "intro",
    panelLabel: "Panel 1 of 7",
    title: "Two friends, two different goals",
    pose: "talking",
    speech:
      "Different study goals? Counting hours fails. Ready to fix consistency together?",
    doneSpeech: "Nice! Two friends, zero leaderboard noise.",
    wrongClickSpeech: "Whoa, wrong spot! Tap the lime Start button.",
    hint: "Hint: Press Start the tour inside the highlighted frame.",
    instruction: "Click Start the tour.",
    sfx: "BOOM!",
    bgMotif: "bolts",
  },
  {
    id: "pair",
    panelLabel: "Panel 2 of 7",
    title: "Pair up with one friend",
    pose: "talking",
    speech: "No noisy groups here. Type Asha's code K7M2QX and tap Join!",
    doneSpeech: "Zapped together! Live sync is active.",
    wrongClickSpeech: "Almost! Type K7M2QX first, then press Join.",
    hint: "Hint: Click Use K7M2QX, then press Join.",
    instruction: "Enter K7M2QX and submit Join.",
    sfx: "ZAP!",
    bgMotif: "tickets",
  },
  {
    id: "privacy",
    panelLabel: "Panel 3 of 7",
    title: "Keep sensitive titles private",
    pose: "idle",
    speech: "Secret mock interview? Uncheck Show title to hide it live!",
    doneSpeech: "Shh! Ben only sees Private task plus category.",
    wrongClickSpeech: "Wrong spot! Uncheck Show title to partner.",
    hint: "Hint: Uncheck Show title to partner in the task card.",
    instruction: "Uncheck Show title to partner.",
    sfx: "SHH!",
    bgMotif: "folders",
  },
  {
    id: "commit",
    panelLabel: "Panel 4 of 7",
    title: "Commit your morning plan",
    pose: "talking",
    speech: "Morning plan ready? Tap Commit today so goalposts stay honest.",
    doneSpeech: "Locked in! Your denominator stays fair all day.",
    wrongClickSpeech: "Not sleepy yet! Lock your plan with Commit today.",
    hint: "Hint: Press Commit today (not Rest day).",
    instruction: "Click Commit today to freeze your plan.",
    sfx: "LOCKED!",
    bgMotif: "padlocks",
  },
  {
    id: "tick",
    panelLabel: "Panel 5 of 7",
    title: "Check off tasks live",
    pose: "idle",
    speech: "Finished solving arrays? Tap Mark done so Ben sees it live!",
    doneSpeech: "Boom! Progress jumped straight to 50%.",
    wrongClickSpeech: "Wait, tap the Mark done button on the task card!",
    hint: "Hint: Click Mark done below Solve two array problems.",
    instruction: "Click Mark done to update live progress.",
    sfx: "POW!",
    bgMotif: "bars",
  },
  {
    id: "react",
    panelLabel: "Panel 6 of 7",
    title: "React to your partner's progress",
    pose: "talking",
    speech: "Ben finished a drill! Tap a reaction to cheer him on.",
    doneSpeech: "Sweet! Ben sees your cheer without editing his list.",
    wrongClickSpeech: "Tap one of the four reactions on Ben's card!",
    hint: "Hint: Choose Well done (or any reaction) in the spotlight.",
    instruction: "Select any preset reaction for Ben.",
    sfx: "NICE!",
    bgMotif: "cheers",
  },
  {
    id: "finale",
    panelLabel: "Panel 7 of 7",
    title: "Ready to study together",
    pose: "celebrating",
    speech: "You nailed every move! Pair up, commit today, and show up.",
    doneSpeech: "You are ready! Open Today whenever you want to begin.",
    wrongClickSpeech: "Tour complete! Open Today or Replay anytime.",
    hint: "Hint: Click Open Today to start your real plan.",
    instruction: "Review what you learned and jump into Today.",
    sfx: "TA-DA!",
    bgMotif: "confetti",
  },
];

export const RECAP_ITEMS = [
  "Pair with exactly one friend using a 6-character code",
  "Hide sensitive task titles while keeping accountability",
  "Lock morning plans with Commit today (extras count separately)",
  "Tick tasks live and cheer your partner with reactions",
  "Keep tomorrow clean so unfinished tasks wait in Backlog",
];
