# Planly Design System (`DESIGN.md`)

Extracted from [app/globals.css](app/globals.css), [app/layout.tsx](app/layout.tsx), and [../references/ui_ux_guidelines.md](../references/ui_ux_guidelines.md).

## Colors
- `--paper`: `#f5f2ea` — page background
- `--surface`: `#ffffff` — cards, panels, dialogs, inputs
- `--ink`: `#0f1f1a` — primary text, borders, hard shadows
- `--accent`: `#c9f558` — primary buttons, active nav, completed state
- `--sky`: `#c6c9ff` — secondary highlight, committed state, chips
- `--hair`: `#d4d7d6` — thin row dividers
- `--missed`: `#ff6b4a` — missed / danger states

## Typography
- **Display (`--display`):** `Eczar` 800, fallback `Georgia`
  - Hero `h1`: `clamp(40px, 7vw, 84px)`, line-height `1.05`, letter-spacing `-0.045em`
  - Notice `h1`: `clamp(32px, 5vw, 44px)`, line-height `1.2`
  - Section `h2`: `26px`, line-height `1.2`
  - Draft card `h3`: `23px`, line-height `1.3`
- **Body (`--body`):** `Mukta` 400, fallback `system-ui`, `17px`, line-height `1.6` (lead `20px` / `1.45`)
- **Labels & buttons (`--label`):** `Inter` 500, fallback `system-ui`, `14px`, line-height `1.5`, letter-spacing `0.04em`
- **Eyebrow / tags:** `12px`, uppercase, letter-spacing `0.13em`

## Spacing, Borders & Radius
- `4px` base unit (`4, 8, 12, 16, 20, 24, 28, 32, 40, 64px`), container `min(1120px, 90%)`, minimum touch target `44px`.
- Border radius: `0px` everywhere (`50%` only on `.partner b` avatars).
- Primary border (`--edge`): `2px solid var(--ink)`.

## Shadows & Components
- **Cards (`.panel`, `.sheet`, `.notice`):** `--surface`, `--edge`, `box-shadow: 5px 5px 0 var(--ink)`.
- **Score cards (`.score`):** `--surface`, `--edge`, `box-shadow: 4px 4px 0 var(--ink)`.
- **Buttons (`.button`):** `--accent` (or `.dark` `--ink` / `.sky` `--sky`), `--edge`, `box-shadow: 3px 3px 0 var(--ink)` (`.dark` uses `3px 3px 0 var(--accent)`), `padding: 12px 22px`.
- **Inputs & Drafts:** `--surface`, `--edge`, `box-shadow: 3px 3px 0 var(--ink)`.
- **Small badges (`.eyebrow`, `small`):** `2px 2px 0 var(--ink)`.

## Motion
- **Press:** `120ms`, `cubic-bezier(0.2, 0.8, 0.2, 1)`, shifts `2px, 2px` with shadow `1px 1px 0 var(--ink)`.
- **Spring feel:** snappy, zero-overshoot-lag spring mapped to `120ms`–`280ms` motion (`transform` and `opacity` only).
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` removes movement and falls back to simple opacity fades.
