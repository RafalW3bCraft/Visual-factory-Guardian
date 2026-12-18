# Daily AI credits

Venturo Tech offers a free, supervised viewer trial. No paid tiers, checkout, subscription or card. Credits represent access time and have no cash value.

## Try the assistant

1. [Register or sign in](https://venturo.cv/account) as a viewer. New and existing viewers receive five daily credits by default. The workspace shows daily and extra balances and the next refill.
2. [Open the inspection desk](https://venturo.cv/inspect#assistant). Enter runs local guidance for free. Type a question and explicitly choose **Ask NVIDIA · use 1 credit** to send the question and any current measurements. Optionally include one authorized JPEG. Never include passwords, sensitive text or recognizable people.
3. A successful server reply spends one credit and starts 60 seconds of wall-clock access, even if you switch tabs. During the countdown, send follow-ups using **Ask NVIDIA · active minute**. Follow-ups never extend the minute or automatically open a new one. A provider failure does not debit a credit. Refresh if the browser disconnected before displaying the reply.
4. Unused daily credits expire at 00:00 UTC. Approved extras carry over and are spent only after daily credits. For example, after five separate minutes and a grant of ten, one more successful minute leaves nine extra. At the next refill, the viewer has five daily and nine extra.
5. Choose **Request extra credits** in the desk or workspace. Ask for 1–60 whole credits once per UTC day. Only one request can be pending. Use **Refresh credits** to check progress. The workspace shows the ten most recent requests. Decisions appear in the app without sending email.
6. [Administrators](https://venturo.cv/admin) should verify the requester's identity, especially for unverified addresses. Review the queue and confirm approval of the exact amount or decline. The decision is final and audited. A grant does not change anyone's role.

Local recording playback, camera and gateway inspection, calibration, local guidance and reports continue at zero credits. The trial covers manual NVIDIA text and single-frame questions. Existing operator and admin privileges and rate limits remain separate. Automatic image analysis, operator decision review and cloud voice stay restricted. No credit buys plant access or an accuracy guarantee.

## Operations

- PostgreSQL initializes the two tables on workspace setup. No daily job is required. The server uses database time and the UTC date when a question is reserved. Daily spending derives from successful starts, while grants and extra spending are cumulative. Account locks prevent double spending. A request in progress blocks overlapping calls for up to 60 seconds. Stale completions cannot open a minute.
- The ledger holds account IDs, timestamps, call status, credit source, amounts and decision metadata. It stores no prompts, replies or frames. Questions go to the configured NVIDIA endpoint. Clearing observation history leaves the ledger intact. Back up and restore both vt_trial_calls and vt_credit_requests with users and audit records. Deleting ledger rows can recreate spent credits.
- VENTURO_DAILY_CREDITS defaults to 5 (0–60). Changes apply to the current day immediately. Zero stops daily grants but allows approved extras. VENTURO_TRIAL_CALLS_PER_DAY defaults to 120 (0–5000) across the deployment. Set it to zero to pause viewer inference, including extras. Invalid integer settings fail closed. Existing NVIDIA configuration is required.
- Shared capacity can limit access even when a balance remains. Rate limits allow three attempts per viewer per minute and 30 per service process per hour. The database counts all reserved trial calls, including follow-ups and failures, towards the site cap. These limits do not guarantee free provider usage or cover separate operator activity.
- Before wider rollout, review provider usage, rejected calls, queue age and duplicate registrations. A viewer ID is not proof of unique identity. Keep grants small, verify ownership before grants and add stronger signup protection before raising caps. Resolve the free database expiry and verify restoration before relying on persistent balances.
- Retest with tests/integration/test_workspace.py and scripts/verify_alerts.py on disposable PostgreSQL. Separately verify the public sign-up prompt and, with an authorized live viewer, a successful NVIDIA reply and deduction. Keep local test doubles separate from deployed provider evidence.
