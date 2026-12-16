# planlyyy v2 • Product and engineering plan

**Planning only · 16 December 2026**  
Stay consistent with someone who keeps you accountable.

## Release boundary

Keep v1 on main throughout the pilot. This document neither authorizes implementation nor schedules deployment. Once testing is complete and the owner chooses to proceed, create feature/v2-accountability from the then-current main in this repository. Target that branch with small implementation PRs. Use a separate staging Firebase project, test accounts, preview secrets and isolated browser storage. Never point a v2 preview or scheduled cleanup at production. Keep main deployable and bring relevant fixes into v2 regularly. Do not advertise future capabilities on v1.

## 0 • Validate the two assumptions before development

| Question | Experiment during feature freeze | Proposed decision |
|---|---|---|
| Do solo arrivals want to plan now? | Recruit 10 adults without partners. Give them a seven-day planning template and observe use without reminders. | Prioritize Solo if at least five return on three distinct days. Interview dropouts about the first missed day. |
| Will strangers work together? | Collect opt-in introductions privately. Suggest five consenting adult pairs with overlapping check-in windows. Use the existing invite flow. | Advance discovery if at least three pairs remain mutually active in week two and safety issues are resolved. |
| Does a small group help? | Compare two groups of 3–5 with pairs for 14 days using an existing private channel. Ask about pressure and recovery after missed days. | Build Groups if participants choose to continue and mutual activity holds up against Duo. Otherwise defer. |

Start with DSA and placement preparation through college communities. Record actual counts, reasons for declining and day-14 interviews. These tiny pilots guide design decisions and cannot establish market size. Keep introductions voluntary and delete recruitment details after the pilot.

## 1 • Define ownership and permissions first

Decouple daily planning from pair membership. One user has one personal plan and at most one active accountability circle. Solo means no circle. Two active members form a Duo. Three to five form a Group. A pending invitation never blocks planning. Joining multiple discovery categories never creates multiple plans.

| Proposed data | Responsibility and visibility |
|---|---|
| users/{uid} and personal subcollections | Owner-only days, tasks, routines, commitments, backlog, timezone, reflections and proof references. Preserve IDs and revisions. |
| circles/{id} and memberships | Server-managed roster, membership epoch, join and leave times, role, capacity and revision. Only current members see the active roster. |
| Shared progress | Minimal projection of explicitly shared tasks and aggregate counts. Check both users' current membership and sharing interval on every read. Never copy private text into shared records. |
| Discovery listings | Separate alias, optional avatar, short bio, categories, mode, languages, broad timezone, check-in window and expiry. Signed-in eligible users only. |
| Requests and invitations | Sender, recipient, target circle, mode, short message, expiry, status and idempotency key. Participants only. |
| Blocks and reports | Private records with restricted moderator access and documented retention. Blocked users cannot initiate contact or see each other in results. |

Threat-model reads, list queries, retries and deletions before agreeing on final paths. Prefer server-mediated discovery for eligibility, reciprocal blocking and throttling. Keep private pages out of public search. Enforce permissions independently of search directives. Test access through direct database queries as well as the UI.

## 2 • Migrate safely in staging

1. Inventory current users, waiting and active pairs, closed pairs, task titles, original IDs, missed tasks, receipts, photos, nudges and queued offline changes. Document which records are already user-owned.
2. Build synthetic fixtures for re-pairing, same-day duplicates, interrupted deletion, overlapping dates and different timezones. Never re-expose archived partner history. Preserve ambiguous records privately for review.
3. Design a resumable copy with deterministic source-to-target keys, per-user checkpoints, checksums and a dry-run report. Preserve commitment denominators, proof expiry and original visibility. Deletion markers take precedence over backfills.
4. Reconcile daily and weekly counts, task status, scores, streaks and privacy against v1. Re-run twice to prove idempotence. Reconcile writes since the snapshot before changing readers.
5. Rehearse restoration from a tested backup and define how post-cutover writes will be retained. Version offline payloads and receipts. Reject stale membership writes with an option to recover a personal draft. Never replay a queued share into a new circle.
6. Before any future production copy, estimate reads, writes and storage, select a backup method compatible with available billing, obtain explicit release approval and agree on a short write pause or tested change capture. Retire legacy data only after reconciliation and the rollback window.

**Exit gate** — No unexplained record differences, duplicated commitments or unauthorized reads. Demonstrate rollback without losing newly entered tasks.

## 3 • Solo first, then Duo continuity

- After sign-in, open Today immediately. Offer Invite a friend and Find a partner only when those flows are ready. Keep the first task independent of setup.
- Preserve Today, Tomorrow, daily commitments, recurring tasks, extras, scores, rest, rollover, backlog, reflections, weekly review and offline editing. Hide partner controls when alone.
- Allow invites while planning. Show precisely what the other person will see before accepting. Share prospectively by default. Do not expose previous tasks, earlier proof photos or contact details automatically.
- On leave, immediately detach listeners, clear shared caches, revoke photo access and continue in Solo. Preserve personal drafts and history. Never require the other person to confirm departure.

**Acceptance** — A new user can commit a task before inviting anyone. An existing pair retains its history. Solo → Duo → Solo → new Duo does not duplicate a task or leak prior history.

## 4 • Safety, profiles and discovery

Start with an adult-only pilot. Decide eligibility controls, moderation staffing, retention and incident response before enabling discovery. Defer mixed-age discovery, including school exam communities, pending dedicated safeguards and review.

1. Default to unlisted. Preview the exact listing, opt in, pause or delete it. Never publish email, phone, exact location, real name from Google by default, proof photos or daily plans.
2. Begin with DSA & Placements, College & Exam Preparation and Open to Anyone. Add GATE, UPSC, fitness and habits as demand develops. Let members select multiple interests. Suggest a seven-day listing expiry with manual renewal.
3. Filter by Duo or Group and interest first. Add language, timezone and check-in window if inventory supports them. Use paginated reads, hide stale listings and offer Solo or an invite when no matches exist.
4. Allow one pending request per sender and recipient. Propose a 200-character introduction, five sends per day, 72-hour expiry and a cooldown after decline. Block contact details and links in introductions. No open inbox or unsolicited chats.
5. Sender confirms intent when sending. Recipient may accept, decline, block or report. Recheck eligibility, blocks, membership, expiry and capacity atomically at acceptance. Resolve competing acceptances once and expire incompatible requests.
6. Provide reporting, immediate blocking, moderator triage, appeal and deletion flows. Explain what blocking does inside an existing circle. Never require direct confrontation. Keep WhatsApp sharing separately opt-in.

**Acceptance** — Unlisted and blocked accounts disappear from discovery. Expired requests cannot be accepted. Two simultaneous acceptances cannot create two active memberships. A moderator can handle a report without reading unrelated private records.

## 5 • Small groups, subject to validation

- Require existing members to approve expansion of a Duo and each new admission. Show the current roster and sharing terms to the candidate. Reserve no permanent seat for pending invites.
- Enforce the five-person cap transactionally. Test two people accepting the final seat simultaneously. Keep pending approvals tied to the roster version.
- Show personal targets, each member’s progress, supportive reactions and a weekly summary. Keep denominators individual. No rankings, feeds or unrestricted messaging.
- When three become two, continue as Duo. When two become one, return the remaining person to Solo. Handle organiser departure and account deletion without stranding anyone. Revocation must apply immediately to shared history and photo reads.

**Acceptance** — Tests cover 1–5 members, a rejected sixth, concurrent leave and join, former-member denial, changed visibility, dormant accounts and removal of an organiser.

## 6 • Verification and rollout

| Area | Required evidence |
|---|---|
| Correctness | Emulator tests for permissions, transactions, queue replay, deletion, rollover, timezones, scoring and migration. Repeat with slow connections and multiple tabs. |
| Privacy | Test owner, stranger, blocked user, former member, current partner and moderator. No private URLs, bios, request text or identifiers in analytics. |
| Cost and speed | Compare v1 with Solo, Duo and five-person sessions. Measure initial JS, time to usable Today, listener count, reads per session, daily image storage and cleanup backlog. Keep public JS under the existing 150 KB budget. |
| Usability | Mobile keyboard and screen reader checks, invite deep links, update an installed v1 PWA, reconnect after a membership change and review empty states. |
| Operations | Exercise separate switches for Solo migration, discovery, incoming requests and groups. Disable discovery independently of private plans. Confirm abuse response ownership and tested restoration. |

Release first to internal accounts, then consenting existing pairs, then adult discovery testers, then a small group cohort. Observe each cohort for 14 days before widening access. Pause for any privacy breach, lost edit, duplicate membership, unresolved abuse or quota exhaustion. A code revert alone cannot reverse a data migration.

## 7 • Measure outcomes and decide

Measure first task within 24 hours of signup, day-7 Solo return, time to first accepted match, requests accepted per delivered request and day-14 mutual activity. Separate invited friends from discovered partners. Count an active pair when both members commit and update progress on at least three days each in a week. For Groups report the fraction of active members, so one busy member cannot hide dropouts.

Interview users who never pair, decline requests, leave after a missed day or keep working alone. Compare with v1 before expanding. Update the public FAQ, landing pages, screenshots and structured data only after each capability ships.

**Owner decisions before build** — Confirm the pilot findings, initial communities, safety owner, eligibility policy, default sharing window, group admission rule and available Firestore quota. Before launch, approve the migration report, backup rehearsal and staged release separately.
