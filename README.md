# planlyyy

A daily study planner for two friends. Features include Google sign-in, invite links, pairing and unpairing. The landing checklist is a temporary sample. Today and Tomorrow support live drafts, private titles, priority ordering and weekday routines. Today supports one commitment, live completion tracking, rest days and automatic backlog creation.

## Local preview

Use Node 24 and Java 21 for the emulators. Run `npm ci` then `npm run dev` and open http://localhost:3000. The sample resets on reload. No credentials are needed.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm run build` then `npm test`. Run `npm start` after building. The integration test starts the production build locally on port 3299 and uses Auth and Firestore emulators. Stop any existing emulator first.

## Firebase

For local integration run `npm run emulators` in another terminal. Copy .env.example to .env.local. Set both project IDs to demo-planlyyy, use localhost as the auth domain and dummy strings for the web API key and app ID. Leave admin email and key blank. Restart Next after changes.

For real integration use the Firebase web app values and matching Admin service account in .env.local only. Keep credentials out of chat and Git. Escaped newlines in the private key are supported. Check authorized domains in Firebase Authentication. Rules here do not change your cloud database. Review the target project before deploying rules since they currently permit only own-profile and current-pair reads.

For Vercel and Firebase rollout, follow [RELEASE.md](RELEASE.md) before merging. See ROADMAP.md for the roadmap.

## Live verification when credentials are available

1. Confirm that Google sign-in is enabled and localhost is an authorized domain. Add the seven values in .env.local and restart the dev server.
2. Review firestore.rules, then run `npx firebase login` and `npx firebase deploy --only firestore:rules --project YOUR_PROJECT_ID` against your intended development project.
3. Use two browser profiles with different Google accounts. Create an invite in one, open the link signed out in the other and check the code is prefilled. Rotate the first code and verify it fails. Join with the replacement. Check both move to Today.
4. Unpair and confirm both return to Pair. Create another invite and cancel it. Check that the cancelled code is no longer usable.

WhatsApp sharing opens a draft only. A localhost link works on the same computer. For another device, use the six-character code on a reachable installation.

## Check daily planning

Open My plan in two windows with the same account. Add a private High priority task. Verify its title appears in both windows and the other account sees only Private task and the category under My partner. Change visibility and edit the title. Confirm both windows update without refreshing.

On Tomorrow select the matching weekday and create a routine. Reopen the date on both devices and check there is one occurrence. Skip it and reload. End the routine to stop new occurrences. Existing drafts are preserved until skipped separately. Each day follows the profile timezone captured at first sign-in. Commit and check-off controls are scheduled for Phase 3.

## Check commitments and rollover

1. With two Google accounts in separate browser profiles, open Today and My partner. Add five tasks. Confirm rest, check that drafts pause for both people, then undo rest.
2. Mark one task done and commit. Check two more, drop the two unfinished originals and complete one extra. Both accounts should see 3 of 5 committed (60%) plus one extra. Reload to confirm. Open the original wording from the owner's account only.
3. Edit one title and replace a different goal. A replacement drops its original and creates an extra. Tomorrow stays draft-only.
4. Leave unfinished work overnight. A partner can see missed work on the past date even before the owner returns. Opening Today as the owner finalizes past days and creates backlog records once. Rested days and dropped goals do not enter the backlog.

The emulator suite covers concurrent updates, private snapshots and repeated rollover. Calendar tests cover different timezones, daylight saving transitions and suspended clocks. Use a test project to verify live Google accounts. Review and deploy the updated Firestore rules before live testing. Backlog recovery and partner actions are available after pairing.

## Check recovery and partner actions

- In Backlog, open the same missed task on two devices. Pull it into Today from each device. Only one new occurrence should appear. Check that yesterday’s score and private title are unchanged. Items over seven days old show “Still relevant?”. Drop closes just the backlog entry.
- In Partner, select a reaction, choose a different one, then tap it again to remove it. The owner sees updates without refreshing.
- In Settings, save a test WhatsApp number with the country code and digits only. The current partner can read it. Clear the number to return to the contact picker.
- Send a planlyyy nudge containing emoji and a line break. Verify the latest message in Today and Partner. Open the WhatsApp draft and inspect the text and destination without sending. WhatsApp sends only after you choose Send there.
- Unpair in Settings. The prior contact, reactions and nudge must become inaccessible. Deploy the updated Firestore rules before testing with real accounts.

## Verify Week and account settings

- In Week, check Monday through Sunday for each person. A 1/1 day and a 1/3 day should show 2/4 (50%). Extras are separate. Today is provisional. Future dates and days before pairing are excluded. The first rest day each week pauses a streak. Another resets it.
- Open an incomplete date, save a reflection and check that only the owner sees it. Change or clear the reflection from Today or Week. Select a partner date to inspect that day.
- On a completed task, save a proof photo and a score. Hide the title. In the other profile, verify that the score remains but the photo disappears. Change default title visibility in Settings and add a new task.
- Use only disposable test accounts to check deletion. Confirm that the other person returns to Pair with their own records intact. The server removes the caller’s private data, active and archived task history, then their Firebase Auth account. If a cleanup request is interrupted, sign back in to retry. The emulator suite seeds a pending deletion to exercise recovery.
