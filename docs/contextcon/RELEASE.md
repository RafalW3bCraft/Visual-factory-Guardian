# Venturo Tech release gates

## December 19, 2026 · 06:50 UTC · **16/25 passed (64%)**

Production audit and hardening cycle. Local production build, disposable PostgreSQL, controlled provider doubles, and signed-out live checks on venturo.cv. The baseline was `7f3c8ae`; the tested revision `2f9bc80` was deployed by the established auto-deploy workflow as `dep-dcj2pte1egvs7398l1c0` (live 2026-12-19 07:07:27 UTC, serving `index-DiTOMr59.js`); the rollback target is `7f3c8ae`. No live accounts, provider calls, email, DNS, funds or production load tests were used. Supervised pilot only. Every row is worth one point. Count only passes, including every blocked, failed, skipped or untested row in the denominator. Keep IDs and criteria stable across cycles. Repeat runs never add points. Production requires all critical gates, even if a future percentage rounds up.

| ID | Requirement | Status | Latest evidence or missing proof |
| --- | --- | --- | --- |
| 01 | Hosted app excludes demo routes, APIs, defaults and media | Pass | Local and live 404 for `/api/v1/scenarios`, `/api/v1/health`, `/demo`, `/scenario`, `/capping.webm` and `/api/v1/analysis/evt-001`; hosted route tests and production asset allowlist. |
| 02 | Real personal overview, empty state and isolation | Pass | Product browser tests and disposable PostgreSQL integration tests; local audit confirmed the empty dashboard and per-account history. |
| 03 | Setup remains usable after a session lookup failure | Pass | Product Playwright: aborted lookup, retry, guest source selection and disconnect; workspace lookup failure now shows a friendly message and Retry. |
| 04 | Role navigation and accessible responsive layouts | Pass | Product Chromium at 320, 390, 768 and 1440 px; menu Escape and focus; axe 0 violations at 390/1440 on account, dashboard, desk (idle and playing) and admin; no horizontal overflow. |
| 05 | Account lifecycle and session expiry | Pass | Disposable PostgreSQL + Chromium: registration, login, password rotation, expiry, other-device sign-out, revocation and cross-tab sign-out. |
| 06 | Administrator controls and authorization | Pass | Local promotion, suspension, login rejection, viewer denial, one pending credit request, approve/decline audit; credit grant leaves role unchanged. |
| 07 | Recording playback, decisions and replay | Pass | `verify_inspection.py` exercised the licensed local file, 10 timed captures, local export, replay at capture time and local label. |
| 08 | Device and HTTPS gateway software handling | Pass | Controlled Chromium device loss, HLS playback, unsafe address rejection, retry and disconnect (`verify_inspection.py`, `verify_alerts.py`). |
| 09 | Calibration, assistant and monitoring controls | Pass | `verify_workspace.py` covered commands, calibration, presets, automatic flags, history and reports; product assistant tests. |
| 10 | Interval scoring and downloadable reports | Pass | Four controlled visibility variants (24 observations), interval scoring, validation download, monitoring summary and shift report. |
| 11 | Notification preferences and provider failure handling | Pass | `verify_alerts.py` with local outbox and provider doubles: verification, opt-in, cooldown, opt-out, voice fallback, consent reset. |
| 12 | Build, type check, lint and regression suite | Pass | TypeScript/Vite, Prettier, Ruff (`backend/api` clean), 45 frontend, 185 Python and 14 product browser tests passed. Two optional legacy live AMD probes fail only because the local `.env` key is unauthorized (401); they skip without `.env`. HLS chunk warning remains. |
| 13 | Repeatable local browser journeys | Pass | December 19: 64/64 completed across all eight flows and eight widths (360–1536 px), two workers, median 8,202 ms, zero failures. Historical 400/400 screening run remains labelled as historical. |
| 14 | Server provider connectivity | Pass | Historical December 17 Render probes confirmed NIM text and image, AssemblyAI voice and Meko datapack access. Provider client code unchanged; not re-run this cycle to avoid spending quota. No delivery or recall inferred. |
| 15 | Free Render revision and live guest browser | Pass | December 19: Render deploy `dep-dcj2pte1egvs7398l1c0` live on tested revision `2f9bc80` (baseline `7f3c8ae`); live `/readyz` 200 and `index-DiTOMr59.js` matches the local build; live signed-out Chromium at 320/390/1363 preserves `next` and `#assistant`; watch/audit assets 200; no console or HTTP errors. Free plan spins down after ~15 minutes idle. |
| 16 | Live protected roles and mobile workflows | Blocked | Need authorized live identities and a mobile browser check, including the complete media journey. No live credentials were used. |
| 17 | Physical device and plant CCTV reliability | Blocked | Critical. Need site camera, gateway, disconnect, reconnect, latency and restart observations. |
| 18 | Labeled plant defect accuracy | Blocked | Critical. Need approved held-out shifts, confirmed faults, acceptance thresholds, misses and false alarms per hour. |
| 19 | Email and audible alert delivery | Blocked | Critical. Resend domain verification and an exclusive sending key remain outstanding. Require authorized delivery and speaker tests. |
| 20 | Storage durability and disaster recovery | Blocked | Critical. Free database (`dpg-dchtkk1sksfps73aes0j0-a`) confirmed available and expires January 16, 2027 at 12:49 UTC. Restore a backup and test rollback and failover before relying on saved data. |
| 21 | Production security and privacy | Blocked | Critical. Require site isolation, MFA, recovery, distributed throttling, retention, dependency and independent security review. |
| 22 | Continuous unattended monitoring | Blocked | Critical. Browser tab must stay active. Need durable capture, retries, deduplication, outage monitoring and off-hours coverage. |
| 23 | Concurrent capacity and sustained performance | Untested | Need bounded staging concurrency, real-time soak and recovery tests. Never load test the free live service. The 64-session local browser run does not prove staging capacity. |
| 24 | Cross-shift memory and decision trace | Pass | Historical December 18, 12:36 UTC: ten distinct ID pairs reconciled to Meko conversations, five per shift; one approved label retrieved on three Shift B decisions. Not repeated. |
| 25 | Submission evidence and eligibility | Blocked | Confirm reuse eligibility, verify updated walkthrough, slides and redacted evidence per SUBMISSION.md. Submit only when the entry is complete and eligible. |

## Next run

Read VERIFICATION.md and compare the deployment branch, Render and the live origin before editing. Keep local, live, doubled-provider and physical observations separate. Remaining external inputs: authorized live identities (16); site camera and plant trials (17–18); verified venturo.cv-only sending key and speaker test (19); database upgrade/restore (20); security review (21); durable collector (22); bounded staging load test (23); submission eligibility (25). Do not repeat the approved Meko memory write, send mail, change DNS, buy resources or load test production.

## Historical scorecards

### December 18, 2026 · 12:36 UTC · 15/25 passed (60%)

Cumulative evidence from the December 17 baseline plus live gate 24. This targeted retest did not requalify every earlier pass.

| ID | Requirement | Status | Latest evidence or missing proof |
| --- | --- | --- | --- |
| 01 | Hosted app excludes demo routes, APIs, defaults and media | Pass | Hosted route tests reject scenario, OpenAPI, sample and demo paths. Production asset inspection and fragment recovery passed. |
| 02 | Real personal overview, empty state and isolation | Pass | Workspace browser saved two observations. PostgreSQL tests exclude legacy samples and other users. |
| 03 | Setup remains usable after a session lookup failure | Pass | Aborted lookup, retry, guest source selection and disconnect in product Playwright suite. |
| 04 | Role navigation and accessible responsive layouts | Pass | Local Chromium at 320, 390, 768 and 1440 px, menu Escape and focus, axe checks at 390 and 1440. Local role journeys. |
| 05 | Account lifecycle and session expiry | Pass | Disposable PostgreSQL registration, login, password rotation, expiry, revocation and cross-tab sign-out. |
| 06 | Administrator controls and authorization | Pass | Local promotion, suspension, login rejection, viewer restrictions and identity guards. |
| 07 | Recording playback, decisions and replay | Pass | verify_inspection.py exercised the licensed local file and timed captures. |
| 08 | Device and HTTPS gateway software handling | Pass | Controlled Chromium device loss, HLS playback, unsafe address rejection, retry and disconnect. |
| 09 | Calibration, assistant and monitoring controls | Pass | verify_workspace.py covered commands, calibration, automatic flags and history. |
| 10 | Interval scoring and downloadable reports | Pass | Four controlled visibility variants, history, summary and decision exports. |
| 11 | Notification preferences and provider failure handling | Pass | verify_alerts.py with local outbox, voice fallback, cooldown, consent reset and opt-out. |
| 12 | Build, type check, lint and regression suite | Pass | TypeScript/Vite, Prettier, Ruff, 45 frontend and 179 Python tests passed. Two optional legacy integrations skipped, outside hosted product. |
| 13 | Repeatable local browser journeys | Pass | 400/400 completed across eight flows, six workers. |
| 14 | Server provider connectivity | Pass | December 17 Render probes confirmed NIM text and image, AssemblyAI voice and Meko datapack access. No delivery or recall inferred. |
| 15 | Free Render revision and live guest browser | Pending | Verify the deployed SHA, readiness, guest setup, failure recovery and navigation. |
| 16 | Live protected roles and mobile workflows | Blocked | Need authorized live identities and a mobile browser check, including the complete media journey. |
| 17 | Physical device and plant CCTV reliability | Blocked | Critical. Need site camera, gateway, disconnect, reconnect, latency and restart observations. |
| 18 | Labeled plant defect accuracy | Blocked | Critical. Need approved held-out shifts, confirmed faults, acceptance thresholds, misses and false alarms per hour. |
| 19 | Email and audible alert delivery | Blocked | Critical. Resend domain verification and an exclusive sending key remain outstanding. Require authorized delivery and speaker tests. |
| 20 | Storage durability and disaster recovery | Blocked | Critical. Free database expiry January 16, 2027 at 12:49 UTC. Restore a backup and test rollback and failover before relying on saved data. |
| 21 | Production security and privacy | Blocked | Critical. Require site isolation, MFA, recovery, distributed throttling, retention, dependency and independent security review. |
| 22 | Continuous unattended monitoring | Blocked | Critical. Browser tab must stay active. Need durable capture, retries, deduplication, outage monitoring and off-hours coverage. |
| 23 | Concurrent capacity and sustained performance | Untested | Need bounded staging concurrency, real-time soak and recovery tests. Never load test the free live service. |
| 24 | Cross-shift memory and decision trace | Pass | December 18, 12:36 UTC. Ten distinct ID pairs reconciled to Meko conversations, five per shift. One approved label retrieved on three Shift B decisions. See VERIFICATION.md. |
| 25 | Submission evidence and eligibility | Blocked | Confirm reuse eligibility, verify updated walkthrough, slides and redacted evidence per SUBMISSION.md. Submit only when the entry is complete and eligible. |

### December 18 next-run note

Read VERIFICATION.md and compare the deployment branch, Render and live origin before editing. Retest every gate and keep local, live, doubled-provider and physical observations separate. Check query and fragment entry points, cross-tab expiry, multi-user admin targeting and flagged-only cooldown. Only the licensed clip is authorized. The single approved outcome has already been saved. Do not repeat it, recreate a sample route, send mail, change DNS or buy resources. Wait for a verified venturo.cv-only sending key for alerts@venturo.cv.
