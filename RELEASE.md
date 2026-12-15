# planlyyy release checklist

Use separate Firebase projects for staging and production. Run these checks in staging first. Keep the current Vercel production deployment available for rollback.

## 1. Set up data storage before merging

- Use the existing Firestore database. No Firebase Storage, paid TTL or billing upgrade is needed for proof photos. Set CRON_SECRET in Vercel Production using a random value generated with openssl rand -hex 32. Keep it server-only. After deployment check the daily /api/cleanup job in Vercel and verify successful runs. It removes up to 2,000 expired photos and 2,000 expired rate counters per run. Monitor quotas and logs during the pilot. The server blocks new views after 48 hours even if cleanup is delayed.
- Deploy rules and indexes before the client and wait for the indexes to finish building.

```sh
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project "$FIREBASE_ADMIN_PROJECT_ID"
```

## 2. Set Vercel variables and integration options

- Keep the seven existing Firebase values from .env.example. Check the project IDs match. Keep Admin credentials server-side. Add NEXT_PUBLIC_SUPPORT_EMAIL with a monitored inbox for feedback and abuse reports. Check Google sign-in, authorized domains and consent screen branding for the actual release domain. Use a stable staging domain.
- App Check is optional for this pilot. Leave APP_CHECK_MODE=off and the Enterprise site key empty if you have no billing account. Do not enable enforcement in Firebase before configuring and testing a compatible provider.
- Enable Web Analytics and Speed Insights in Vercel and set NEXT_PUBLIC_METRICS=on if desired. For optional browser error categories, set NEXT_PUBLIC_SENTRY_DSN to a browser project DSN. Configure provider retention and IP scrubbing. Test consent, withdrawal and redaction on an invite URL. The diagnostics toggle is off initially. No recording of session replays is configured. Use Vercel alerts for server errors.
- Review Privacy and Terms against your actual retention choices, intended ages, processor settings, contact details, ownership and local requirements before public signup. Check the support mailbox and unpair flow. Rebuild after changing public variables.

## 3. Test then promote

Run npm ci, npm run lint, npm run typecheck, npm run build, node scripts/budget.mjs and npm test on Node 24 and Java 21. Integration tests use a demo project with Firestore emulator storage. Google popups and scheduled cleanup need staging verification. GitHub Actions also runs Lighthouse on the public homepage and login. The 150,000 byte Brotli budget covers modern initial script tags on the public information pages. It excludes subsequent lazy requests.

- In separate profiles, open an invite while signed out. Pair, change tabs and confirm one session POST during uninterrupted private navigation. Test private titles, photos and shared scores. Show then hide a photo, undo a tick, unpair, delete a disposable account and verify archived photos are removed. Test with a third unrelated account. Verify no credentials, proof data or invite codes appear in monitoring.
- Use more than 30 tasks with reactions and backlog rows. Check long streaks, rest days, date rollover and concurrent edits. Test offline queue replay and conflicts, sign-out, install, offline fallback and updating a previous PWA after syncing. Check keyboard access, reduced motion and a narrow Android screen.
- Compare cold and repeat visits on slow mobile data. Record time to the first usable task list, reads per session and write latency. API throttling costs an extra Firestore transaction per authenticated request. Check the trade-off in staging. Aim for p75 LCP at most 2.5 seconds, INP at most 200 ms and CLS at most 0.1. Do not treat a bundle budget as measured load time.
- Merge after staging passes. Confirm the Vercel production commit, rerun the two-account checks and monitor errors, reads, spend and support requests. If rollback is needed, restore the previous deployment and review App Check settings. Old clients cannot display new Firestore-backed proofs. Keep daily cleanup enabled.

## 4. Retire old inline photos and run a pilot

Existing inline proofs are not migrated. They will no longer display in this version. Tell existing testers before switching. Use application default credentials for the intended project and set FIREBASE_ADMIN_PROJECT_ID locally. The script reads old collections in pages of 50 and uses read quota. Run the dry run first and check the printed project ID. After review, apply to remove only expired legacy photo fields. It skips recent dates conservatively for timezone differences. Repeat after four full days and until both counts are zero. Do not commit credentials.

```sh
node scripts/legacy-photos.mjs
node scripts/legacy-photos.mjs --apply
```

Start with 5–10 pairs for 14 days. Record outcomes in PILOT_LOG.md. Pause expansion for any privacy leak, lost edits, failed deletion or unresolved sign-in failure. Confirm the 48-hour expiry and daily cleanup, check reads and spending against your budget, and review the feedback before promoting publicly.
