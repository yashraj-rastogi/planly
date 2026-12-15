# Planly

A daily study planner for two friends. Phase 2 includes Google sign-in, invite links, pairing and unpairing. The landing checklist is a temporary sample. Today and Tomorrow support live drafts, private titles, priority ordering and weekday routines. Commitments and completion tracking follow in Phase 3.

## Local preview

Use Node 24 and Java 21 for the emulators. Run `npm ci` then `npm run dev` and open http://localhost:3000. The sample resets on reload. No credentials are needed.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm run build` then `npm test`. Run `npm start` after building. The integration test starts the production build locally on port 3299 and uses Auth and Firestore emulators. Stop any existing emulator first.

## Firebase

For local integration run `npm run emulators` in another terminal. Copy .env.example to .env.local. Set both project IDs to demo-planly, use localhost as the auth domain and dummy strings for the web API key and app ID. Leave admin email and key blank. Restart Next after changes.

For real integration use the Firebase web app values and matching Admin service account in .env.local only. Keep credentials out of chat and Git. Escaped newlines in the private key are supported. Check authorized domains in Firebase Authentication. Rules here do not change your cloud database. Review the target project before deploying rules since they currently permit only own-profile and current-pair reads.

Hosting is deferred. See ROADMAP.md for the roadmap.

## Live verification when credentials are available

1. Confirm that Google sign-in is enabled and localhost is an authorized domain. Add the seven values in .env.local and restart the dev server.
2. Review firestore.rules, then run `npx firebase login` and `npx firebase deploy --only firestore:rules --project YOUR_PROJECT_ID` against your intended development project.
3. Use two browser profiles with different Google accounts. Create an invite in one, open the link signed out in the other and check the code is prefilled. Rotate the first code and verify it fails. Join with the replacement. Check both move to Today.
4. Unpair and confirm both return to Pair. Create another invite and cancel it. Check that the cancelled code is no longer usable.

WhatsApp sharing opens a draft only. A localhost link works on the same computer. For another device, use the six-character code on a reachable installation.

## Check daily planning

Open My plan in two windows with the same account. Add a private High priority task. Verify its title appears in both windows and the other account sees only Private task and the category under My partner. Change visibility and edit the title. Confirm both windows update without refreshing.

On Tomorrow select the matching weekday and create a routine. Reopen the date on both devices and check there is one occurrence. Skip it and reload. End the routine to stop new occurrences. Existing drafts are preserved until skipped separately. Each day follows the profile timezone captured at first sign-in. Commit and check-off controls are scheduled for Phase 3.
