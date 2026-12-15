# Planly Interactive Comic Tutorial

## Editing steps & story copy
All panel copy, poses, comic SFX labels, hints, and background motifs live in [`lib/tutorial-steps.ts`](../../lib/tutorial-steps.ts) (`TUTORIAL_STEPS` and `RECAP_ITEMS`). Update text or reorder items there without modifying UI components.

## Swapping the mascot
The mascot SVG (`Checky`) lives in [`components/tutorial/Mascot.tsx`](./Mascot.tsx) and switches between four poses: `idle`, `talking`, `celebrating`, and `confused`. Replace the `<svg>` inside `Mascot` while preserving `var(--paper)`, `var(--surface)`, `var(--ink)`, `var(--accent)`, `var(--sky)`, and `aria-label`.

## Replaying the tutorial
Completion persists in `localStorage` under `planly_tutorial_done_v1`. Returning users see a compact summary card with a **Replay tutorial** button (or clear `planly_tutorial_done_v1` in browser storage).
