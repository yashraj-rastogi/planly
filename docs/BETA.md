# Phase 9 beta protocol

Use a protected branch preview with staging credentials. Keep main and its Firebase project separate. See [pilot setup](V2-PILOT.md). A successful build alone does not authorize a public launch.

## Before invitations

- In a clean checkout with Node 24 and Java 21, install with `npm ci` and run `npm run check:beta`. Stop other Firebase emulators first. The check builds v1 and v2 sequentially, runs both suites, measures initial JavaScript and leaves a local demo build.
- Confirm the deployed commit matches the PR head. Verify real Google sign-in and sign-out on Android Chrome and iOS Safari. Verify a synthetic task appears only in staging. Check that the preview stays excluded from indexing.
- Try at 320 and 375 CSS pixels, with large text, keyboard navigation and a slow network. Test invite copying with clipboard permission denied, tab changes, offline recovery and stale requests. Compare Circle reads during five minutes on Circle and five minutes on Feedback. Record device, branch SHA and timing without account identifiers.
- Use separate test accounts for private codes and Discover. Test declines, unanimous admission, capacity, block, leave, private titles, proof access, moderation and deletion. Confirm non-moderators cannot load results. Verify the support contact, daily cleanup, moderation owner and quota headroom before enabling discovery. Limit this pilot to invited adults.
- If another user's private data appears, stop testing, restrict preview access and investigate immediately. Disable discovery and revoke affected test sessions. Follow the restore procedure in V2-PILOT.md. Do not migrate live users.

## Invited test

Invite 10–20 adults who agree to test. Include people starting alone, friends using a code and people looking for a partner. Participation in measurement is optional. Never require a positive review or a study enrollment for access.

1. On day 0 open Circle → Feedback. Read the disclosure and choose whether to join the activity study. Create a task, commit the day and update progress. Note how long onboarding takes and where you hesitate.
2. Try one invitation or Discover request if interested. On day 2 ask what made it easy or difficult to get a response. Leave some participants in Solo by choice.
3. On day 7 return to the app and open a fresh session. Submit the separate optional check-in. Ask what changed in the tester's routine and what they would miss if the app disappeared.
4. After eight complete days per participant, a moderator opens Circle → Feedback → Load study results and Load current totals. Record aggregate counts and denominators. On day 14 interview both returning and absent volunteers. Ask whether both partners kept checking in and why. No automated day-14 metric is implied.

## Interpretation

- Enrollment starts the clock. A new task in the first 24 hours counts, including automatic routine creation. This does not measure signup conversion. Day 7 means a session initialization between 168 and 192 hours after enrollment. A continuously open tab may not trigger one. Solo means unpaired at enrollment.
- Conversion is completed unanimous acceptances divided by successful sends from enrolled senders, by channel. Pending, declined, expired and withdrawn requests stay in the denominator. Wait at least 72 hours after the final send before comparing channels. A request need not have been opened.
- Median first-match time covers matched Solo starters only, including recipients. Check-ins show the latest answer per account. Study withdrawal clears counters and enrollment, rejoining starts fresh. Deletion clears both datasets. The moderator reports have a 200-account cap per dataset.
- Compare counts with interview notes. Small, voluntary samples cannot establish causality. Report empty cohorts as insufficient data. Review activation, return, match delays, abandonment reasons and safety incidents before deciding whether to revise, repeat or expand.

## Release decision

Record the commit, date, tester counts, devices, failed checks, unresolved defects and owner decision. Hold for any privacy failure, data loss, authentication blocker, missing restore rehearsal or unstaffed moderation. Production still requires a separate reviewed change to the staging guard, rollout plan and explicit approval.
