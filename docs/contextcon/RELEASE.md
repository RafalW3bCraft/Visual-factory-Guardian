# Venturo Tech release gates

December 18, 2026 · 12:36 UTC · **15/25 passed (60%)**. Cumulative evidence from the December 17 baseline plus live gate 24. This targeted retest did not requalify every earlier pass. Supervised pilot only. Every row is worth one point. Count only passes, including every blocked, failed, skipped or untested row in the denominator. Keep IDs and criteria stable across cycles. Repeat runs never add points. Production requires all critical gates, even if a future percentage rounds up.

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

## Next run

Read VERIFICATION.md and compare the deployment branch, Render and live origin before editing. Retest every gate and keep local, live, doubled-provider and physical observations separate. Check query and fragment entry points, cross-tab expiry, multi-user admin targeting and flagged-only cooldown. Only the licensed clip is authorized. The single approved outcome has already been saved. Do not repeat it, recreate a sample route, send mail, change DNS or buy resources. Wait for a verified venturo.cv-only sending key for alerts@venturo.cv.
