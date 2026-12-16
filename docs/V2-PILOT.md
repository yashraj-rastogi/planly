# Phase 8 pilot

Keep main on v1. A branch alone does not isolate Firebase. Never give this preview production credentials or access to production users. No Storage bucket is needed.

## Local checks

Use Node 24 and Java 21 with an empty emulator and no real credentials. From a clean checkout run these commands in Bash. Stop any existing emulator before running the suites.

```bash
npm ci
export NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-planlyyy FIREBASE_ADMIN_PROJECT_ID=demo-planlyyy
export NEXT_PUBLIC_FIREBASE_API_KEY=demo NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=localhost NEXT_PUBLIC_FIREBASE_APP_ID=demo
export NEXT_PUBLIC_PLANLY_V2=off V2_DISCOVERY=off
npm run lint && npm run typecheck && npm run build && npm test
export NEXT_PUBLIC_PLANLY_V2=on V2_DISCOVERY=on V2_GROUPS=on
npm run build && node scripts/budget.mjs && node scripts/check-search.mjs && npm run test:pilot
```

For manual testing run npm run emulators and npm run dev in separate shells with the same pilot exports. Use different browser profiles for test accounts. The migration suite seeds the accounts used by the legacy read denial checks, so run the pilot command in order.

## Private staging

1. Set up a separate Firebase project ending in -staging. Enable Firestore and Google sign-in, authorize the protected preview hostname and publish this branch's Firestore rules only to that project. Use synthetic accounts.
2. Scope the web and Admin settings in .env.example to this branch's preview. Both project IDs and V2_STAGING_PROJECT must match. Use dedicated staging credentials, support email and CRON_SECRET. Keep analytics off. Set NEXT_PUBLIC_PLANLY_V2=on and rebuild. Keep V2_DISCOVERY=off initially. Set V2_GROUPS=off for Duo-only onboarding.
3. Verify real sign-in, a Solo task, private title, proof, offline retry, rollover, week and backlog on mobile. Pair by code. Check both views after leave, block, rejoin and deletion. Confirm no earlier Solo data appears. Enable groups and verify unanimous consent, simultaneous requests and the five-person cap.
4. Assign the planlyModerator boolean custom claim to a trusted staging reviewer and refresh their token. Test report handling. Discovery uses self-declared adulthood. Review age safeguards and moderation coverage before enabling V2_DISCOVERY=on even for an invited cohort. Check opt-out, expired listings, blocked profiles and filter pagination.
5. Run authenticated GET /api/cleanup with the staging bearer secret daily using a trusted scheduler or manually during testing. Check expired records and Firestore usage. Measure read costs with five active members and mobile latency before expanding access.

## Rehearsal and rollback

Use a separate, frozen, sanitized v1 staging copy with a tested restore point and no pilot traffic. Run locally with staging-only Application Default Credentials and matching FIREBASE_ADMIN_PROJECT_ID and V2_STAGING_PROJECT. Unset emulator variables and VERCEL_ENV.

```bash
node scripts/import-v2.mjs
# Only after a clean preflight and backup verification
node scripts/import-v2.mjs --apply
```

Stop on ambiguous ownership, legacy proof issues or inconsistent records. Compare owner counts, task IDs, private titles, commitments, dates, scores and active rosters against the backup. Repeat with unchanged input to check retries. Archived records are retained separately and have no browsing UI. This importer is for small frozen datasets. It reads the inventory into memory.

If checks fail, stop preview access, turn off discovery, and restore staging from the snapshot or discard the isolated copy. A flag change alone cannot reverse data changes. Keep production unchanged until a separate rollout decision, migration review and restore rehearsal.
