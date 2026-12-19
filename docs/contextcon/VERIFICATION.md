# Venturo Tech release checks · updated December 19, 2026

## December 19 · Production audit and hardening

Baseline: `main`, `origin/main` and `origin/contextcon/venturo-tech` all at `7f3c8ae`. Render service `venturo-tech` (`srv-dchpkemgekts73fksi8g`) reported deploy `dep-dcio95on74is739f7r00` live on `7f3c8ae` (finished 2026-12-18 19:08:34 UTC). The local production build produced the same asset hashes as the live origin (`index-CW6_KCIa.js`, `index-D79-3FUk.css`). The tested revision `2f9bc80` was deployed by the established auto-deploy workflow as `dep-dcj2pte1egvs7398l1c0`, live at 2026-12-19 07:07:27 UTC; the live origin now serves `index-DiTOMr59.js`, matching the local production build. The rollback target is `7f3c8ae` (`dep-dcio95on74is739f7r00`). A documentation-only commit follows; the Dockerfile does not copy `docs/`, so the runtime image remains the tested build. Render PostgreSQL `venturo-tech-db` (`dpg-dchtkk1sksfps73aes0j0-a`) was available on the free plan and expires 2027-01-16 12:49 UTC. No live accounts, provider calls, email, DNS, funds or production load tests were used.

Environment: Debian Linux, no sudo; Node 22.23.5 / npm 9.2.0 (the README asks for Node 24); Python 3.13.5 in an isolated `.venv` (the README asks for 3.12); Ruff 0.17.8; Playwright Python 1.66.1; Playwright Node 1.55; Chromium 1260 and headless shell 1248; FFmpeg n9.0.2 via `imageio-ffmpeg` (system `ffmpeg` absent); PostgreSQL 17.12 in a private loopback cluster on port 55432 (no sudo to start the system cluster); Docker commands were served by Podman 5.4.2; Render CLI absent (Render MCP used instead); `kane-cli` 0.10.20 installed from npm but not authenticated (no credentials), so no Kane run was executed and the limitation is recorded below.

### Defects found and fixed

| ID | Impact | Root cause | Fix | Regression test | Evidence |
| --- | --- | --- | --- | --- | --- |
| D1 | Documented verification scripts failed after the 7f3c8ae account gate: `verify_inspection.py` and `verify_alerts.py` could not open the signed-out desk; `verify_workspace.py` asserted the removed guest desk after logout; `verify_duration.py`, `verify_playthrough.py` and `venturo_journeys.py` also assumed a guest desk. | The scripts were not updated when the hosted pages and service routers became session-gated. | Scripts now register a throwaway account against a disposable loopback database; `verify_workspace.py` asserts the new `/account?next=inspect` redirect after cross-tab logout; `venturo_journeys.py` reuses one per-run cookie state, targets `.dg-log` summaries and uses a 15 s expect timeout. | `scripts/verify_inspection.py`, `scripts/verify_workspace.py`, `scripts/verify_alerts.py`, `scripts/verify_duration.py`, `scripts/verify_playthrough.py`, `scripts/venturo_journeys.py` | All six scripts pass on the rebuilt production build (details below). |
| D2 | A capability question phrased as a question ("How many defective caps were produced yesterday?") answered "I couldn't match that to a desk action" instead of the explicit "defects are unavailable" message. | The `none` guard (which suppresses commands inside questions) ran before the unsupported-capability check in `agent.ts`. | Unsupported-capability check now runs first; question phrasing still returns `none` for non-capability questions ("how do I calibrate?"). | `frontend/src/inspection/agent.test.ts` (added three question-phrased cases) | Frontend unit suite 45/45 passed. |
| D3 | A transient session lookup failure on the workspace showed the raw browser message "Failed to fetch" and offered no recovery control. | `identity()` let the raw `fetch` TypeError escape; the workspace error alert had no Retry. | `identity()` and `request()` now map network/timeout failures to friendly messages; the workspace error alert shows a Retry button when the session lookup failed. | `frontend/tests/product/workflows.spec.ts` "A failed workspace session lookup offers a retry" | 14/14 product browser tests passed. |
| D4 | `python -m ruff check backend/api` failed with 55 findings under Ruff 0.17.8 (legacy modules only; hosted modules were clean). | Ruff's newer default rule set flagged legacy typing/import/logging style; seven real unused imports existed. | Mechanical lint fixes across `analysis_adapter.py`, `app.py`, `payloads.py`, `registry.py`, `schemas.py` (typing modernization, import order, unused imports, `math.isnan/isinf`, logging exception). No hosted behavior changed. | `python -m ruff check backend/api` | Exit 0; 185 Python tests passed (2 legacy live AMD tests excluded, see below). |
| D5 | The legacy `App.test.tsx` first test intermittently timed out at 5 s when the full Vitest suite ran while the host was busy. | Default Vitest test timeout was too short for the large legacy investigation UI under parallel load. | `vitest.config.ts` sets `testTimeout` and `hookTimeout` to 15 s. | `npm test` | 45/45 passed in repeated runs; single-file run 7/7 in 8.7 s. |

### Verification results (December 19, 2026 UTC)

- Frontend build: `npm run build` (TypeScript `tsc -b`, Vite, asset publisher) passed. The lazy `hls.js` chunk still triggers the 500 kB chunk-size warning (597.5 kB, 187 kB gzip). New build hashes: `index-DiTOMr59.js`, `Desk-*.js`, etc.
- Formatting: `npm run format:check` passed.
- Lint: `python -m ruff check backend/api` passed (exit 0).
- Frontend unit tests: 45/45 passed (`npm test`).
- Python tests: 185 passed, 2 deselected (`pytest -q -k 'not live_amd_endpoint'`) with a disposable PostgreSQL 17 database. The two excluded tests are optional legacy live AMD gateway probes; with the local `.env` present they fail with HTTP 401 because that AMD key is unauthorized, and without `.env` they skip. They are outside the hosted product.
- Product browser tests: 14/14 passed (`npx playwright test`) — 4 responsive navigation/accessibility runs, overview failure recovery, sign-in return path and cross-tab logout, failed identity guard, new workspace retry, assistant workflows at 390/1363, NVIDIA suggestion approval/context, reminder, dictation, and viewer Meko access guidance.
- `scripts/verify_inspection.py --report /tmp/venturo-timed-shift.txt`: passed all 6 checks (timed decisions, local export, replay, local label, HLS, disconnect; device loss, two shifts, approval and redaction with offline provider doubles; four visibility probes: normal, darkened, washed out, lost detail). Report: 10 records, 0 Meko conversations, 0 memory writes, 5 escalated, no file paths or operator key.
- `scripts/verify_workspace.py`: passed all 4 checks (registration/sessions/promotion/revocation/login/mobile; private CCTV preset without address persistence; guided setup/calibration/history/flags/report; history deletion/password rotation/cross-tab stop on logout).
- `scripts/verify_alerts.py`: passed all 5 checks (URL rejection/recovery/local voice; verification/opt-in/automatic notification/cooldown/viewer limits; mobile trial/follow-up/credit request/admin approval; operator voice/outage fallback/text/single JPEG/automatic JPEG/consent reset/opt-out; suspension ends access). Provider calls used local doubles; no email was sent.
- `scripts/verify_duration.py`: 60/60 minute-length clips produced "Within Threshold" at start, middle and end (180 readings).
- `scripts/verify_playthrough.py`: 60 min at 16× → 829 comparisons, final position 3600.05 s; 1 min at 1× → 239 comparisons, final position 60.082 s.
- `scripts/venturo_journeys.py`: 64/64 completed across all eight flows and eight widths (360–1536 px) with two workers; median 8202 ms, max 11467 ms, zero failures. The historical 400/400 run on the earlier screening build remains labelled as historical and was not repeated on this 3-core host.
- Accessibility: axe (`wcag2a`, `wcag2aa`, `wcag21aa`) reported 0 violations at 390 and 1440 px on account, dashboard, inspection desk (idle and playing a recording) and administration.
- Responsive: no horizontal overflow at 320, 390, 768 and 1440 px on dashboard, account, inspection desk and administration; live signed-out account page at 320 and 390 px also fits.
- Live origin checks (signed out, fresh Chromium): `/`, `/dashboard`, `/inspect#assistant` and `/admin` redirect to `/account?next=...` preserving the fragment and `source`; `/account` renders the sign-in form; `/readyz` returns `{"ready":true}`; protected APIs return 401; cross-origin POST returns 403; demo/scenario routes and `/capping.webm` return 404; `/assets/contextcon/watch.html` and `audit.html` load (10 audit entries); no console errors or failed requests. Render logs since Dec 18 12:00 UTC contain no error-level entries; the free service spins down after inactivity and cold-starts on the next request.
- Docker image (`podman build -t venturo-tech:audit .`): built with the pinned Node 24 assets stage and Python 3.12 runtime; the container runs as UID 10001. `/readyz`, `/account`, the `/inspect` redirect, `/assets/contextcon/watch.html` and `audit.html` returned 200; demo routes returned 404; protected APIs returned 401. `verify_workspace.py` passed end-to-end against the container on a disposable PostgreSQL database. Idle RSS was 43.3 MB. With an unavailable database the shell stayed ready (200), signed-out pages redirected, and login returned 503 "Account storage is unavailable. Try again shortly." without a stack trace.
- Provider boundaries: automated checks used controlled doubles only. No live NVIDIA, Meko, AssemblyAI or Resend calls were made in this cycle; historical December 17 Render probes remain the only live connectivity evidence and are labelled as such.

### Competitive comparison (first-party pages accessed 2026-12-19)

Sources: [Invisible AI Production Management](https://www.invisible.ai/production/), [How It Works](https://www.invisible.ai/how-it-works/), [Security & Privacy](https://www.invisible.ai/security-privacy/), [FAQ](https://www.invisible.ai/faq/); [Retrocausal Video Traceability & Analytics](https://retrocausal.ai/video-traceability-analytics/), [Worker Privacy](https://retrocausal.ai/privacy/), [Security](https://retrocausal.ai/security/), [Cloud & On-Premise](https://retrocausal.ai/cloud-and-on-premise/); [Instrumental Digital Thread](https://instrumental.com/digital-thread/), [Product](https://instrumental.com/product/), [Security](https://instrumental.com/security/).

- Source setup: Invisible AI requires proprietary 3D edge cameras (RealSense + NVIDIA chip + up to 4 TB SSD, PoE) and states 1–3 labeled examples per process variation; Retrocausal uses an edge Windows client with a cloud portal or on-prem (25+ stations minimum) and solutions engineers; Instrumental uses drop-in stations, three ingestion routes, 3–6 months of model training and specialist installation. Venturo uses a browser with a local recording, device camera or HTTPS HLS gateway; no proprietary hardware, RTSP requires a site gateway.
- Time-linked replay and evidence retrieval: all three link video to production context (cycle/step/serial number) and offer search or comparison; Venturo offers "Replay frame" only for the attached recording and exports local TXT/CSV/JSON/print plus a Meko conversation trace. A cross-shift searchable capture store is deferred (needs retention/tenant design).
- Alert fatigue: Invisible AI advertises configurable role/time alerts; Retrocausal and Instrumental advertise real-time detection. Venturo requires three consecutive flagged samples, 30 s voice/save cooldowns, 60 s image cooldown, 5-minute email cooldown, one incident per quiet interval and separates acknowledgment from resolution (ISA-18.2 guidance).
- Human correction and handoff: the competitors' public pages do not demonstrate an operator correction workflow; Venturo makes local-tab labels and approved Meko memory writes explicit, never lets prior labels downgrade a fresh measurement, and exports a shift report for handoff.
- Privacy/security: Invisible AI offers on-prem storage and one-click face blur; Retrocausal offers face blur/fixed-region pixelation, ISO 27001 policies, SSO and SIEM; Instrumental offers ITAR GovCloud and self-hosting. Venturo keeps video local by default, sends one JPEG only on explicit opt-in, and uses scrypt, hashed sessions and CSP; MFA, retention, shared quotas and independent review remain open gates.
- Marketing claims vs demonstrated behavior: competitor ROI and deployment-time figures are marketing claims; none of the pages showed an interactive demo of correction or handoff. Venturo claims only local visual screening and makes no defect-accuracy or machine-stop claim.
- Hardware/staffing assumptions: all three competitors assume installed cameras/stations and specialist deployment; Venturo assumes an operator browser, existing cameras/gateway and a person to review flags; it cannot run unattended.
- Decisions: implemented D2–D3 (clear unavailable-capability answers, workspace recovery); deferred cross-shift capture search, face redaction, MFA and durable collector (gates 20–22); rejected billing/subscriptions, machine control and new surveillance capabilities.

### Shift-supervisor walkthrough

1. Signed out, `/inspect#assistant` redirects to `/account?next=inspect#assistant`; registration returns directly to the assistant. Empty `/dashboard` shows the three source cards and "No observations yet".
2. In the desk, choose Recording → `capping.webm`, set threshold 5%, play and use "Capture every 2 seconds". Ten decisions appear; five cross the 5% threshold. Expanding one shows timestamp, source, zone, samples, light/detail, threshold, the plain-language reason and the route.
3. "Explain this decision" separates the image check, prior Meko lookup and the operator label. "Replay frame" pauses at the captured time. "Record locally" marks "This tab only"; "Export report" downloads the TXT shift report; "Download summary" downloads the monitoring summary; the assistant exports CSV/JSON and opens Print/Save PDF.
4. The assistant drafts "Connect my CCTV and notify me by voice and email if movement stops for 10 seconds" into a 10 s low-motion rule, states email is unavailable until verified and configured, and requires confirmation before arming.
5. A second shift can retrieve only saved observations or approved Meko labels; the report separates local captures, confirmed conversations and approved writes. Time to first sustained decision was ~18.6 s of media time (about 1 s to the first sample, 2 clicks to open and explain a decision, 1 click to replay).

### Open limitations

- `kane-cli` 0.10.20 was installed but is not authenticated; no Kane run was executed. Local Playwright, Chromium and interactive browser checks were used instead.
- Node 24 and Python 3.12 were not available; verification used Node 22.23.5 and Python 3.13.5. The Docker image uses Node 24 and Python 3.12 as specified.
- System `ffmpeg` was absent; verification used the static FFmpeg binary from `imageio-ffmpeg` (n9.0.2, with libx264 and libvpx).
- The local `.env` AMD key is unauthorized (HTTP 401); the two legacy live AMD tests therefore fail when `.env` is present and skip without it. They are outside the hosted product.
- The free Render service spins down after inactivity (observed in Render logs) and cold-starts on the next request.
- The 400-session browser journey suite could not be completed in this audit window on a 3-core host at load average ~29; a 64-session run covering all eight flows and eight widths completed, and the historical 400/400 run remains labelled as historical.

---


## December 18 · 12:32–12:36 UTC · Cross-shift audit

- Render deployed 68c121e at 12:32:50 UTC. Four new Shift B lookups on venturo.cv returned measured facts, the confirmed lookup state and a bounded suggestion. At 9 and 17 seconds there were no matches. At 11 and 13 seconds, changes of 5.3% and 6.1% retrieved the approved label and still queued human inspection. The browser console captured repeated browser extension metadata errors, with no other error type in the inspected Shift B log.
- Two local exports each held ten captures. scripts/trace_audit.py counted ten distinct decision and conversation pairs, five per shift, with five inspection and five routine routes. Three unconfirmed review attempts were excluded. The 3-second Shift A review and approval share one conversation. No second approval occurred. The other ten captures had no confirmed cloud review.
- Matched all ten pairs by fingerprint to the Venturo Tech Meko portal. Checked shift, time, change, prior labels and route. The portal listed ten conversations and one exact VFG1 memory from Shift A. It also extracts session memories automatically. The app reports MCP timings, while portal decision traces describe provider processing. Do not conflate them. The same clip was replayed twice, with no field accuracy inference.
- The build, type checks, changed Python lint, 45 frontend tests, 11 product browser tests and 179 Python tests passed. Two optional integrations skipped without local credentials. Coverage was 855/974 statements (88%) across six hosted API modules. Local verification scripts passed for inspection, workspace and alerts with isolated storage and provider doubles. The lazy HLS chunk still triggers a build warning.
- Next audit should verify guest recovery on the deployed revision and live mobile workflows. Confirm site-specific label isolation, retention and recovery before real plant use. Keep gate 25 open until eligibility and signed-out access to the presentation and video are verified. Retain only approved, redacted evidence for public use.

## December 18 · 12:26–12:31 UTC · Live handoff and review wording

- Hosted revision a3004e3 returned exact Meko conversation readbacks for five Shift A captures. An administrator approved one expected-activity label for the 3-second scene change on the licensed capping-line clip. Shift B retrieved the label in a distinct conversation at 3 seconds, with 10.2% change against a 5% threshold. It still queued human inspection.
- The older NVIDIA prose incorrectly implied that a previous label established a current outcome and questioned a confirmed lookup. Treat historical prose as unverified. The replacement permits NVIDIA to choose a suggested visual check only. The server supplies the numeric facts and lookup status. Unsupported responses produce an unavailable summary. This change applies to subsequent reviews only.
- Regression checks cover absent, empty and matching lookups, rejection of untrusted model prose and the provider request boundary. Recheck on the live desk with new decisions. Do not repeat the approved memory write. The current datapack shares labels by signal, so a match cannot identify a specific line or prove a defect.

## December 18 · 12:25 UTC · Readback timing

Revision 25ee76f reached conversation_get but the immediate result did not confirm both request and reply. Check only the same agent-owned conversation over a short bounded window. No message, memory or model call is retried by this read loop. Require both exact strings and count the complete wait as a single verification step in the duration report.

## December 18 · 12:22 UTC · Meko transport

On 106d7e6 the service logged successful memory search and a failed conversation_add_message for a different Shift A decision. The earlier search change alone was insufficient. Negotiate the metadata and seed types for message and memory calls. Treat malformed replies as unconfirmed and log only a fixed error category. Require exact conversation readback before an approval. Test the three-second capture on the corrected release before making any further calls.

## December 18 · 12:18 UTC · Administrator cloud review

- Authenticated as administrator on 6d63eea. No member roles changed. The public capping-line recording stayed local. A Shift A measurement at 3 seconds showed 11.3% change against 5%. NVIDIA returned a summary, but Meko was unconfirmed. No outcome was approved and this attempt does not count as a trace.
- The previous parser rejected any skipped source even when it requested memory alone. Use direct memory_search and require a results list. Only exact fixed labels may affect routing. An unavailable lookup passes null to the summary model.
- After adding a conversation turn the service requests conversation_get under the owning agent. It checks the original request and response before reporting confirmation or attempting an approved memory write. The audit script still reads earlier context_search reports. New direct-search reports require the readback step. See [Meko MCP reference](https://docs.mekodata.ai/reference/mcp-server/).
- Retest with a fresh decision. Keep the original recordings and unredacted reports private. Confirm distinct Shift A and Shift B conversations, inspect portal history and only approve a verified label. Do not count offline fixture IDs, repeat reviews or unconfirmed calls.

## December 18 · 11:39–12:00 UTC · Live desk and role guidance

- Hosted revision 724a609 played a public capping-line WebM and an independent HLS test stream. At a 5% change threshold the recording yielded ten timed decisions, four escalations and zero confirmed Meko conversations. The monitoring summary counted 40 flags in 81 comparisons across seven intervals. CSV and JSON matched on six sustained incidents and one acknowledgment. No physical defect label was inferred.
- An authenticated viewer sent a text-only greeting to NVIDIA. The balance moved from four to three daily credits. A follow-up in the same minute left the balance at three but incorrectly suggested a Meko viewer interface. The server continued to restrict cloud review to operators and administrators.
- The desk now handles recognized access questions locally and names the sign-in role. A browser regression covers the actual viewer question, both send paths, zero provider requests and an operator session. The model instructions also describe the hosted access policy. The patch changes no permissions or credentials.
- Local checks passed for the production build, TypeScript, changed-file Prettier and Ruff checks, 45 frontend tests, 11 browser tests and 164 Python tests using disposable PostgreSQL. Two optional legacy tests skipped without .env. The six hosted API modules reached 798/910 statements (88%). HLS bundle size remains a warning.
- Retest Ask NVIDIA and Enter on the deployed revision. Verify the local access label and unchanged balance. Operator trace collection, physical validation and actual notification delivery remain separate checks.

## December 18 · 06:54 UTC · Assistant redesign

- Before changes, the live guest prompt was below the desktop viewport. The conveyor request returned only text. See the [reproduction and operating plan](ASSISTANT.md). Release gates remain at the prior 14/25 baseline until a separate full audit.
- Build, type check, Prettier, Ruff, 45 frontend tests, 10 Playwright tests and 164 Python tests passed locally. Two optional legacy .env tests skipped. Hosted API coverage was 88% (798/910 statements). HLS still has a bundle size warning.
- Real Chromium at 390 and 1363 px used the licensed recording with a repeated frame segment. Confirmed low motion, incident explanation, acknowledgment, report downloads, print rendering and disconnect. The repeated frame demonstrates the ambiguity of a frozen image. No physical factory event is asserted. Navigation and accessibility checks also covered 320, 768 and 1440 px.
- scripts/verify_inspection.py, verify_workspace.py and verify_alerts.py passed. Device input, HLS gateway, provider replies, transcript and email delivery used controlled fixtures or doubles. PostgreSQL was disposable. No outside notifications. Recheck live assistant visibility, a viewer NVIDIA debit, real camera freshness, sender verification, actual microphone output and a labeled line before promotion. Dictation and Gmail require separate deployment configuration.

## December 18 · 06:23 UTC · Daily viewer credits

- [Trial terms and operations](CREDITS.md). TypeScript, Vite, Prettier and Ruff on changed modules passed. The lazy HLS chunk still produces a size warning. 41 frontend tests, five responsive Playwright checks and 160 Python tests passed. Two optional legacy tests skipped without .env. Statement coverage was 87% for the six hosted API modules and 95% for credits.
- Disposable PostgreSQL covered refill, exhaustion, stale follow-ups, approved extra spending order, failed inference, isolation, invalid amounts, the site cap and racing grants and calls. Local Chromium ran scripts/verify_workspace.py and scripts/verify_alerts.py. A mobile viewer asked twice in one minute, requested extras and retained the grant after admin review. Provider calls used doubles.
- Next check the deployed sign-up prompt, then verify one real viewer question with an authorized account and confirm its debit. Retest a grant after a database restore before relying on persistent balances. These results do not change the historical 14/25 release baseline or establish real provider delivery or field accuracy.

## December 17 · 18:06–18:15 UTC · Product build

Use the [fixed 25 release gates and next-run handoff](RELEASE.md). Before the change, GitHub and Render were on b70fe78. The live home and inspection desk still offered a simulation and a sample. Historical results below describe those earlier builds only.

- The release entry now serves inspection, overview, account and administration. Tests read the licensed clip directly from the local checkout. Old cinematic scenarios and their tests stay out of the deployed bundle and product browser suite.
- TypeScript, Vite, Prettier, Ruff and 41 frontend tests passed. The five hosted Python modules reached 85% statement coverage (638 of 750). 156 Python tests passed, two optional legacy .env tests skipped. The lazy HLS chunk still triggers the size warning.
- Chromium completed 400/400 isolated journeys with six workers. Median 1,713.5 ms, nearest-rank p95 2,321 ms. Five additional Playwright tests covered responsive navigation, keyboard focus, accessibility, rejected session lookup, retry, file selection and disconnect.
- Disposable PostgreSQL and local Chromium covered registration, password changes, sign-in, access changes, suspension, a private preset, personal readings, deletion, reports and cross-tab logout. The alert suite uses in-memory provider doubles. Wait for an actual flagged frame before testing cooldown and target only the intended account row.
- Controlled media checks covered replay, HLS, camera loss, guided recovery, four visibility variants and report exports. No physical camera or field accuracy result follows from these checks.
- Render logs on December 17 showed NIM text and blue-image probes, AssemblyAI speech and verified Meko datapack access after earlier unconfirmed responses. These are prior connectivity checks. Resend verification was not started at review time.

## Historical evidence

### Screening release 12a374f

The [400 Chromium journeys](screening-journeys.csv) passed on the local screening build using six workers. Median duration was 1,975.5 ms and nearest-rank p95 was 2,412 ms. These are isolated browser sessions. They do not measure 400 simultaneous connections to Render. All 17 browser checks for the simulation, presentation and accessibility passed. Repeated recordings covering each whole minute from 1 to 60 produced 180 capture-ready readings across startup, midpoint and end checks.

On the deployed inspection desk the original clip at 1–3 seconds produced eight samples and a clear interval at 18%. A row at 30–35 seconds was correctly excluded beyond the end of the clip. The browser started a full report download. One-time server checks returned an AssemblyAI WAV response, an NVIDIA text response and the expected color for a generated blue frame. The voice check did not exercise a physical speaker. The Meko settings were present but the first read-only check could not confirm the datapack identity. Conversation and memory retrieval require separate evidence.

## Previous monitoring build

- [400 local sessions](venturo-journeys.csv) passed on the monitoring build with six Chromium workers, fifty runs per journey. Median elapsed time was 1,821.5 ms and nearest-rank p95 was 2,361 ms. The eight routes and their evidence boundaries are listed below. This run included camera error recovery and built-in voice support. A later text edit clarified voice availability on the account page.
- [Duration matrix](durations.csv) covers every whole minute from 1 through 60 on the workspace build. FFmpeg looped the licensed 20.7-second sample. The player verified duration, sought to the middle and the last four seconds, and produced a capture-ready reading at each point including startup. All 180 readings were within the default threshold. These are seek and playback checks, not continuous hour-long monitoring or defect tests.
- An isolated local PostgreSQL instance exercised permissions, origin checks, session revocation, admin actions, redaction, email verification, alert cooldown, user separation and provider contracts. There were 135 passing Python tests, two skipped legacy integration tests and 38 passing frontend tests. Provider calls in automated tests use doubles. The mobile Chromium journey covered registration, promotion, forced re-login, camera setup guidance, calibration, manual and automatic observation saving, private preset reload, assistant confirmation, report downloads, history deletion, password replacement and cross-tab shutdown on logout.
- Use scripts/verify_duration.py against a local build at 127.0.0.1 port 8127. Use scripts/verify_workspace.py with a disposable local PostgreSQL instance and test-only environment variables for the admin identity. TEST_DATABASE_URL must point to a dedicated test instance for the Python integration suite. Never target production with either account or load tests.

The workspace, assistance and trace audit modules had 89% combined statement coverage on the local PostgreSQL run. All 17 simulation, accessibility and rendering checks passed. The updated NVIDIA models responded to a text question and a synthetic blue-frame probe on Render. This only establishes connectivity. The duration and full simulation suites preceded the speech and camera recovery changes.

## Browser alert and source checks

[verify_alerts.py](../../scripts/verify_alerts.py) starts FastAPI on loopback against a disposable PostgreSQL instance. Set TEST_DATABASE_URL to a new database on 127.0.0.1, build the frontend and run `python scripts/verify_alerts.py` with Playwright Chromium installed. The script creates throwaway records. It intercepts provider calls in the test process. No mail is sent and no real provider keys are needed.

- Chromium played a built-in clip with system speech disabled, then automatically played a scene-change alert after a threshold adjustment. All five clips decoded to non-silent PCM. Physical speakers require a separate listening check.
- The browser rejected direct RTSP and embedded credentials. Editing the feed or using guided camera setup cleared the previous error.
- A viewer verified the registered mailbox through an in-memory test outbox, enabled email, generated a flag, saw the cooldown and later disabled email. The test confirmed no second dispatch.
- The operator exercised simulated AssemblyAI success and failure, NVIDIA text and JPEG prompts, automatic frame sharing, separate notification timers and permission reset after changing sources. Suspension ended the account session and blocked sign-in.
- On the live dashboard, the synthetic thermal-drift scenario returned 171 telemetry records and six events. Selecting evt-004 loaded evidence. Refresh and stop both succeeded. These records are simulated.

## Playback and export evidence

The [playthrough test](../../scripts/verify_playthrough.py) completed the repeated factory sample without seeking in Chromium. Each run ended naturally and produced a downloadable monitoring summary. A separate full FFmpeg decode of one hour produced 43,201 frames with no reported dropped frames.

| Input length | Player speed | Final media position | Frame comparisons |
| --- | ---: | ---: | ---: |
| 1 minute | 1× | 60.082 s | 239 |
| 60 minutes | 16× | 3600.05 s | 729 |

The sampling timer runs on wall time. Accelerated playback skips much of the movement between samples. This check tests player completion and reporting. An hour of real-time field monitoring, a physical CCTV gateway and labeled fault measurements remain unverified.

On the public [desk](https://venturo.cv/inspect) at release 74d57e6, asking how to disconnect kept the sample playing. Asking to set the threshold to 5% left the slider at 18% until confirmation. At 9.7 seconds the player measured a 9% change and queued the decision for a human. Both the monitoring summary and shift report produced browser download events. No records were written to Meko in this exercise.

## Earlier inspection pilot

The inspection desk on commit 966f6ba was tested in isolated Chromium sessions against a local production build served by FastAPI. [Raw results](journeys.csv) include width, outcome and elapsed time. Six workers completed 400 journeys, with 400 passes. Median duration was 1,919 ms and the nearest-rank 95th percentile was 2,456 ms. Each duration covers page creation and scripted interactions, excluding context setup and teardown. Widths ranged from 360 to 1536 CSS pixels.

| Journey | Runs | Evidence boundary |
| --- | ---: | --- |
| Factory sample | 50 | Actual capping footage |
| File selection | 50 | Same licensed video chosen from disk |
| Camera | 50 | Chromium simulated device |
| HTTPS gateway | 50 | Intercepted CORS-enabled WebM response |
| Invalid address | 50 | Rejection and recovery |
| Damaged video | 50 | Rejection and recovery |
| Centre region | 50 | Region change and capture |
| Export | 50 | Report download and content |

No participant study or 400-concurrent-user capacity test was performed. The script checks for unexpected POSTs and browser errors. A separate public Render session completed ten timed decisions at a 5% change threshold, six of which crossed that threshold. Replay exposed a stale end-of-video label. The follow-up fix restores the selected region and shows the paused position after seeking.

## Interpreting the video results

- [Timed local export](timed-shift.txt) uses the 5% change setting on the bundled clip. Six out of ten decisions went to the human queue. These are movement triggers. The recording has no verified defect labels. Different sampling times can give different totals.
- [Controlled visibility probes](visibility.csv) use the first four seconds of the same clip, re-encoded without modification to brightness, darkened, washed out or replaced with a flat gray frame. With the change threshold at 100%, all 24 observations matched the expected visibility state. The six timestamps per condition are correlated samples from a single source. This only checks extreme image-quality failures.
- The two-shift browser test stubs both external providers at the server boundary. It executes actual local rules, API validation, a review, a human label, one simulated memory write and a second shift retrieval. It checks device disconnect, report redaction and replay. It provides no evidence of live service access. No simulated provider output is included in either sample report.

## Additional checks

- A complete pass over 20.7 seconds of real factory footage yielded 82 samples. Ten automated captures every two seconds alternated Shift A and Shift B. All ten were within the 18% change threshold. [Exported shift](sample-shift.txt) shows local measurements only. There are no ground-truth defect annotations or confirmed Meko decisions in this export.
- A separately intercepted HLS playlist and local H.264 segments played in Chromium and allowed capture. An on-site camera and network are still required for acceptance.
- The browser exposed two faults in the simulation client. Calling native fetch as a class method failed, and event analysis omitted the scenario ID. Following the fixes, a local browser started thermal-drift-001, loaded events and telemetry, displayed analysis for evt-001 and stopped the scenario. Each API request returned HTTP 200.
- Production build, TypeScript, 35 frontend tests and 126 Python tests passed. Two optional legacy LLM integration tests were skipped because their environment was absent. The generated visual fixtures were included. A pinned MCP SDK test ran against an in-process HTTP fixture, including initialization, tools and response parsing. The FastAPI test client emitted a deprecation warning about its HTTP dependency.
- All 17 browser tests for the 3D interface passed in the final run. On software graphics the app reduces shadow, reflection and rendering costs. The guided tour now derives its scene from the playback clock so a delayed timer cannot override manual navigation.
- [Capping machine in action](https://commons.wikimedia.org/wiki/File:Capping_machine_in_action.webm) by Work With Sounds / La Fonderie, [original video](https://www.youtube.com/watch?v=Tlp_iqiAa7g), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The bundled derivative is muted, resized to 640 × 360 and encoded as WebM at 12 fps.

## Repeat the desk check

From the repository root in a clean Python 3.12 environment with Node 24, set `TEST_DATABASE_URL` and `DATABASE_URL` to disposable loopback PostgreSQL databases. `verify_inspection.py` and `verify_alerts.py` start their own loopback server and register throwaway accounts; `verify_workspace.py`, `verify_duration.py` and `verify_playthrough.py` expect a local production build served at `127.0.0.1:8127` with `DATABASE_URL` and private `VENTURO_ADMIN_*` values. Disable real provider side effects.

```sh
python -m pip install -r requirements-render.txt ".[dev]" playwright pytest-cov ruff
python -m backend.vision.fixtures
python -m ruff check backend/api
python -m pytest -q
python -m playwright install chromium
(cd frontend && npm ci && npm run build && npm run format:check && npm test)
TEST_DATABASE_URL=postgresql://... python scripts/verify_inspection.py --report /tmp/timed-shift.txt
TEST_DATABASE_URL=postgresql://... python scripts/verify_alerts.py
# With a local server on 127.0.0.1:8127 using a disposable DATABASE_URL:
python scripts/verify_workspace.py
python scripts/verify_duration.py
python scripts/verify_playthrough.py
DATABASE_URL=postgresql://... python scripts/venturo_journeys.py --count 64 --workers 2 --out /tmp/venturo-results.json
# Product navigation and accessibility against the hosted FastAPI app
(cd frontend && npx playwright install chromium && npx playwright test)
```

FFmpeg with libx264 and libvpx is required for `verify_inspection.py`, `verify_duration.py`, `verify_playthrough.py`, the product assistant suite and the 400-session journey run. The 400-session command (`--count 400 --workers 6`) is the historical screening soak; scale `--count` and `--workers` to the host when it is CPU-limited.

## Before a real trial

Use labeled normal and fault intervals from a site-approved camera. Agree on acceptance criteria with the operator before tuning. Reserve separate shifts for evaluation. Measure missed intervals, false alerts per hour, time to first alert and time without usable frames. Include lighting transitions, network loss and restarts. Validate cloud traces and a human correction across shifts before claiming persistent memory. See [release plan](PLAN.md).

## Screening validation exercise

The local Chromium inspection test now compares manually specified windows on four variants of the bundled capping clip. The threshold is 100% to isolate image quality. At 1–3 seconds, the original lighting was clear and each controlled change (darkening, washout and loss of detail) triggered sustained review. In each run a second interval beyond the four-second clip was excluded. The browser rejected overlapping rows and exported a validation report for each variant. No provider requests were needed for scoring.

These four short checks exercise the screening logic and report. They do not estimate fault prevalence, equipment reliability or product-defect accuracy. Repeat using the [field procedure](OPERATIONS.md#compare-screening-with-reviewed-footage) on held-out footage before making site-specific claims.
