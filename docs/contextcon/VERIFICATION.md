# Venturo Tech release checks · December 18, 2026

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

From the repository root in a clean Python 3.12 environment with Node 24, run the following. The script serves its own loopback instance and removes provider and operator variables from its child process.

```sh
python -m pip install -r requirements-render.txt ".[dev]" playwright pytest-cov ruff
python -m backend.vision.fixtures
python -m pytest -q
python -m playwright install chromium
(cd frontend && npm ci && npm run build && npm test)
python scripts/venturo_journeys.py --count 400 --workers 6 --out /tmp/venturo-results.json
# Requires FFmpeg with libx264 and libvpx
python scripts/verify_inspection.py --report /tmp/timed-shift.txt
# Product navigation and accessibility against the hosted FastAPI app
(cd frontend && npx playwright install chromium && npx playwright test)
```

## Before a real trial

Use labeled normal and fault intervals from a site-approved camera. Agree on acceptance criteria with the operator before tuning. Reserve separate shifts for evaluation. Measure missed intervals, false alerts per hour, time to first alert and time without usable frames. Include lighting transitions, network loss and restarts. Validate cloud traces and a human correction across shifts before claiming persistent memory. See [release plan](PLAN.md).

## Screening validation exercise

The local Chromium inspection test now compares manually specified windows on four variants of the bundled capping clip. The threshold is 100% to isolate image quality. At 1–3 seconds, the original lighting was clear and each controlled change (darkening, washout and loss of detail) triggered sustained review. In each run a second interval beyond the four-second clip was excluded. The browser rejected overlapping rows and exported a validation report for each variant. No provider requests were needed for scoring.

These four short checks exercise the screening logic and report. They do not estimate fault prevalence, equipment reliability or product-defect accuracy. Repeat using the [field procedure](OPERATIONS.md#compare-screening-with-reviewed-footage) on held-out footage before making site-specific claims.
