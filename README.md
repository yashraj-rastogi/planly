# Planly

A daily study planner for two friends. Phase 0 includes the public preview, a temporary interactive checklist, Firebase setup and deny-all Firestore rules. Sign-in and pairing are planned for Phase 1.

## Local preview

Use Node 24 and Java 21 for the emulators. Run `npm ci` then `npm run dev` and open http://localhost:3000. The sample resets on reload. No credentials are needed.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Run `npm start` after building. The rules test starts its own Firestore emulator. Stop any existing emulator first.

## Firebase

For local integration run `npm run emulators` in another terminal. Copy .env.example to .env.local. Set both project IDs to demo-planly, use localhost as the auth domain and dummy strings for the web API key and app ID. Leave admin email and key blank. Restart Next after changes.

For real integration use the Firebase web app values and matching Admin service account in .env.local only. Keep credentials out of chat and Git. Escaped newlines in the private key are supported. Check authorized domains in Firebase Authentication. Rules here do not change your cloud database. Review the target project before deploying rules since they deny all client access.

Hosting is deferred. See ROADMAP.md for the roadmap.
