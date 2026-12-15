# planlyyy release checklist

Use separate Firebase projects and buckets for staging and production. Run these checks in staging first. Keep the current Vercel production deployment available for rollback.

## 1. Set up data storage before merging

- Check the existing Firestore location. In Vercel, choose a Functions region near that database. Create a dedicated private Google Cloud Storage bucket nearby. Use uniform bucket access, prevent public access and keep versioning off. Review soft delete retention and any backup policies before promising deletion dates. Set billing alerts for Firebase, Google Cloud and Vercel.
- Grant the existing server service account Storage Object Admin on this dedicated bucket only. No browser access or public download URLs are needed. Set PROOF_BUCKET to the bare bucket name in Vercel. Missing permissions can block uploads and account deletion.
- For a new dedicated bucket, apply the lifecycle rule below. This replaces existing lifecycle rules. If you already have rules, combine them first. Verify an expired test object disappears. The API cuts access off at 48 hours while physical removal is asynchronous. Replacing or removing a proof immediately removes its reference. Orphan objects expire through the same rule.
- Deploy Firestore rules and indexes before the new client. Wait for indexes to finish building. Enable a TTL policy on rateLimits.expiresAt in Firestore. Limit counters expire logically each minute. TTL handles eventual record deletion.

```sh
gcloud storage buckets update "gs://$PROOF_BUCKET" --lifecycle-file=scripts/lifecycle.json
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project "$FIREBASE_ADMIN_PROJECT_ID"
```

## 2. Set Vercel variables and integration options

- Keep the seven existing Firebase values from .env.example. Check the project IDs match. Keep Admin credentials server-side. Add NEXT_PUBLIC_SUPPORT_EMAIL with a monitored inbox for feedback and abuse reports. Check Google sign-in, authorized domains and consent screen branding for the actual release domain. Use a stable staging domain.
- Register the Firebase web app with App Check using reCAPTCHA Enterprise. Add allowed domains, set NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY and APP_CHECK_MODE=monitor and redeploy. Review invalid requests in function logs and Firebase metrics on desktop, Android and installed iOS. After legitimate clients pass and older tabs have updated, set APP_CHECK_MODE=enforce for server routes and turn on Firestore enforcement separately in Firebase. Roll back both settings if legitimate traffic fails.
- Enable Web Analytics and Speed Insights in Vercel and set NEXT_PUBLIC_METRICS=on if desired. For optional browser error categories, set NEXT_PUBLIC_SENTRY_DSN to a browser project DSN. Configure provider retention and IP scrubbing. Test consent, withdrawal and redaction on an invite URL. The diagnostics toggle is off initially. No recording of session replays is configured. Use Vercel alerts for server errors.
- Review Privacy and Terms against your actual retention choices, intended ages, processor settings, contact details, ownership and local requirements before public signup. Check the support mailbox and unpair flow. Rebuild after changing public variables.

## 3. Test then promote

Run npm ci, npm run lint, npm run typecheck, npm run build, node scripts/budget.mjs and npm test on Node 24 and Java 21. Integration tests use a demo project with an emulator-only photo store. Real bucket permissions, Google popups and App Check need staging verification. GitHub Actions also runs Lighthouse on the public homepage and login. The 150,000 byte Brotli budget covers modern initial script tags on the public information pages. It excludes subsequent lazy requests.

- In separate profiles, open an invite while signed out. Pair, change tabs and confirm one session POST during uninterrupted private navigation. Test private titles, photos and shared scores. Show then hide a photo, undo a tick, unpair, delete a disposable account and verify archived photos are removed. Test with a third unrelated account. Verify no credentials, proof data or invite codes appear in monitoring.
- Use more than 30 tasks with reactions and backlog rows. Check long streaks, rest days, date rollover and concurrent edits. Test offline queue replay and conflicts, sign-out, install, offline fallback and updating a previous PWA after syncing. Check keyboard access, reduced motion and a narrow Android screen.
- Compare cold and repeat visits on slow mobile data. Record time to the first usable task list, reads per session and write latency. API throttling costs an extra Firestore transaction per authenticated request. Check the trade-off in staging. Aim for p75 LCP at most 2.5 seconds, INP at most 200 ms and CLS at most 0.1. Do not treat a bundle budget as measured load time.
- Merge after staging passes. Confirm the Vercel production commit, rerun the two-account checks and monitor errors, reads, spend and support requests. If rollback is needed, restore the previous deployment and review App Check settings. Old clients cannot display new bucket-backed proofs. Keep lifecycle deletion enabled.

## 4. Retire old inline photos and run a pilot

Existing inline proofs are not copied to the bucket. They will no longer display in this version. Tell existing testers before switching. Use application default credentials for the intended project and set FIREBASE_ADMIN_PROJECT_ID locally. The script reads old collections in pages of 50 and incurs billed reads. Run the dry run first and check the printed project ID. After review, apply to remove only expired legacy photo fields. It skips recent dates conservatively for timezone differences. Repeat after four full days and until both counts are zero. Do not commit credentials.

```sh
node scripts/legacy-photos.mjs
node scripts/legacy-photos.mjs --apply
```

Start with 5–10 pairs for 14 days. Record outcomes in PILOT_LOG.md. Pause expansion for any privacy leak, lost edits, failed deletion or unresolved sign-in failure. Confirm the 48-hour expiry and lifecycle cleanup, check reads and spending against your budget, and review the feedback before promoting publicly.
