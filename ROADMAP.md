# planlyyy development roadmap

Build in order. Check off work only after verification. Each phase includes manual actions for Yashraj and a completion test. Follow AGENTS.md at phase boundaries.

## Phase 0 — Foundation
- [x] Scaffold Next.js App Router, TypeScript, Tailwind, fonts, design tokens and responsive components. Configure Firebase clients, Admin, emulators, environment template and secret exclusions.
- [x] Establish build, lint, type checks and test commands.
- [ ] Deploy a preview with default-deny rules.
- **Manual** — Create a Firebase project, enable Google sign-in and Firestore, choose a nearby region, register the web app and supply variables from architecture.md locally and in Vercel. Connect GitHub and authorize the deployed domain in Firebase.
- **Pass** — Local and hosted shells load, checks pass and private access is denied.

## Phase 1 — Entry and pairing
- [x] F1, F2, F10, F19 invite sharing and F27. Build S1, S11, S2, waiting S6 and leave control. Implement E1, E2, E4 and E5.
- [ ] Verify live Google accounts and deploy the rules after local credentials are configured.
- **Manual** — Sign in with two test accounts. Open an invite signed out, rotate it, join with the replacement and unpair. Deploy tested rules with Firebase CLI.
- **Pass** — Landing stays public. A third account cannot reuse the code. Concurrent joins have one winner. Former members lose access. Re-pair for Phase 2.

## Phase 2 — Daily planning
- [x] F3, F7, F11, F22–F24. Build S3 drafts, priorities, recurrence, Tomorrow, E6 transaction foundation and owner-private data rules.
- **Manual** — Open phone and laptop together. Generate the same weekday twice, skip one date, end the routine and inspect a hidden task from the partner account.
- **Pass** — One occurrence per date, no regenerated skip, no private title exposure, correct priority order and draft-only tomorrow.

## Phase 3 — Commitment and live progress
- [x] F4–F6, F9, F20, F21, F25, F29. Implement snapshots, counters, statuses, rest, live S3 and S6, date reconciliation and backlog creation.
- [ ] Verify with live accounts after deploying updated rules.
- **Manual** — Run UF9 with both accounts. Simulate midnight, a sleeping tab and different timezones using test clocks.
- **Pass** — Both screens show 3/5 plus one extra. Concurrent commit and edit respect revisions. Rest suppresses missed work. Rollover works even when the owner is absent.

## Phase 4 — Recovery and partner actions
- [x] F8, F16, F18 and remaining F19. Complete S4, contact settings, latest nudge, reactions and WhatsApp actions.
- [ ] Verify updated rules with live accounts and check draft handoff on a WhatsApp device.
- **Manual** — Pull the same item on two devices. Try direct chat and contact picker, including emoji and line breaks. Check the draft before tapping Send.
- **Pass** — One pull succeeds, past totals persist, stale items are labelled, and only the paired partner can react or read shared contact data.

## Phase 5 — Review and settings
- [x] F12–F14, F17, F26. Build S5, private reflections, proof and score, S7 preferences and retryable E3 cleanup.
- [ ] Verify with disposable live test accounts after deploying updated rules.
- **Manual** — Seed a mixed week, inspect Sunday totals and verify private notes and hidden proof links with a second account. Delete a disposable test account.
- **Pass** — Weekly weighting, zero denominators, multiple rest days and streaks follow the PRD. Cleanup succeeds after an interrupted retry.

## Phase 6 — Installation and release
- [x] F15, F28. Implement manifest, icons, service worker, offline queue, conflict review, S8–S10, Firestore indexes and accessibility checks. Repeat security and integration tests across all phases.
- [ ] Verify live installation, offline reconnect and deploy tested rules and indexes.
- **Manual** — Review privacy and terms, recheck product name before public launch, install on a phone, test offline and reconnect, check 360px and 1440px layouts and deploy tested rules and indexes.
- **Pass** — Standalone launch works on a supported device. Stale writes cannot overwrite closed days. Verify sign-out cleanup, keyboard use, measured load time and live partner latency.

## Phase 7 — Two-week pilot
- [ ] Record both partners' usage, friction and missed-day recovery examples. Prioritize fixes and rerun affected acceptance tests.
- **Manual** — Use the app with your friend for 14 days and review the questions in idea.md together.
- **Pass** — Document what improved consistency, what went unused and any release blockers.
