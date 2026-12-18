# Inspection desk pilot

[Venturo Assistant · operator workflow, monitoring limits and deployment checks](ASSISTANT.md)

[Sign in or register](https://venturo.cv/account) before opening [the desk](https://venturo.cv/inspect). Use only media you have permission to inspect. Check a known recording before connecting a line. The [overview](https://venturo.cv/dashboard) shows your saved observations after sign-in. If history is unavailable, retry after reconnecting.

## Source setup

1. Under **Recording**, use **Browse files** to choose a browser-supported video file such as WebM. A YouTube watch page cannot provide frames to this player.
2. Under **Camera**, connect and allow video access. Choose the intended built-in, USB or virtual camera, reconnect as needed and verify that the correct station is visible. Disconnect when finished.
3. Under **Network CCTV**, enter the credential-free HTTPS address of a trusted gateway, for example `https://gateway.example.invalid/line.m3u8`. A direct browser-compatible media stream also works. For RTSP, run an HLS bridge inside the site network or select a virtual camera. Keep RTSP credentials at the site. Avoid exposing a camera to the public internet. The operator browser needs network access to the gateway, a trusted certificate and CORS for the desk origin on every playlist and segment. Browser local network permission may be required. URLs with passwords, query strings or fragments are rejected.

## Review a shift

Select the full view or centre region and a change threshold. The desk periodically downsamples to 96 × 54 pixels. Light estimates average brightness. Detail measures horizontal contrast. Change counts pixels whose brightness has moved by at least 24 gray levels since the preceding sample. Poor light and detail take priority over movement. Normal motion or camera vibration can exceed the threshold. Small or stationary defects can be missed.

Select the reviewer, capture decisions, then export before leaving. The latest 100 captures live in the tab. A shift label does not authenticate an individual. Keep using the site's independent inspection procedures. The desk cannot stop a machine or certify a product.

## Optional cloud review

Use the Render service's Environment settings to set secrets. Keep values out of version control, chat and Vite variables. Use a dedicated pilot datapack.

- The hosted application uses operator or admin sessions for full cloud review. Viewers have a separate [daily NVIDIA trial](CREDITS.md). The shared operator key only applies to standalone deployments without VENTURO_ORIGIN.
- Set MEKO_API_KEY and MEKO_DATAPACK_ID together for retrieval and approved memory.
- Set NVIDIA_API_KEY for summaries and frame review. The existing NVIDA_API_KEY spelling is accepted as a fallback. NVIDIA_MODEL and NVIDIA_VISION_MODEL override the text and image models. Confirm endpoint access and usage limits before testing.
- After deployment check /readyz and /api/v1/providers. Provider flags reflect configuration only. A real successful call is required to verify access.

Capture a case and choose **Review selected decision** to send bounded measurements and categories. No image, filename or camera URL is included in the review payload. Meko can store the interaction. Select an outcome and choose **Approve and save to Meko** only after verifying it. If a write times out check the datapack before retrying. Confirm recall from the second shift and record the conversation identifiers. A returned label alone cannot establish that two events have the same cause.

For a new release run the checks in [Verification](VERIFICATION.md), review the Git diff, and verify the deployed commit on Render. If a release fails, use Render's prior working deploy and confirm readiness and playback before resuming. Do not put a real production line behind the shared pilot token. See [release gates](PLAN.md).

## Timed capture and replay

Start a recording, select the reviewer and click **Capture every 2 seconds**. Each run takes up to ten entries, stopping when the recording ends or the 100-entry log is full. The run uses media time. Playback speed and seeking affect the interval. Stop timed capture before reviewing. Changing input ends the run.

Expand a log entry and choose **Select for review**. The latest entry starts selected. **Replay frame** pauses a recording at the selected media time. It is available only while that specific recording remains attached. For live feeds the report retains measurements only. A stopped or disconnected device requires reconnection. A stalled stream times out after 10 seconds without fresh samples after startup, with a longer grace period to start or rebuffer.

**Record locally** records a human label without calling a provider. **Review selected decision** is a separate operator action that sends the selected decision ID, shift, measurements and signal category for configured cloud processing. Meko may automatically extract facts from conversations. An explicit memory write requires **Approve and save to Meko**. The pilot limits review traffic to 15 calls per minute per process. A review expires after an hour or a restart. Review again before approval if needed. Verify uncertain writes in Meko before any retry.

## Personal workspace and administration

1. Register at [My workspace](https://venturo.cv/account). Use a unique passphrase between 15 and 128 characters. New accounts start as viewers with five daily AI credits. Use the workspace for balances and requests and Access management for approvals. Anyone can run local inspection. Saving observations requires a session.
2. The operator responsible for this deployment signs in at [Access management](https://venturo.cv/admin) with the VENTURO_ADMIN_EMAIL identifier and Render-generated VENTURO_ADMIN_PASSWORD. The default identifier is admin@venturo.cv. It does not provision a mailbox. Keep the password inside the deployment secret store. Never share it in a report, chat or commit.
3. Check the member's identity independently. Select Operator and Active, then Apply access. Ask the member to sign in again. To revoke access, choose Suspended. Each change closes the affected sessions and creates a history entry. Only the configured administrator can manage access.
4. From the workspace choose Recording, Device camera or Network CCTV. On mobile use Setup and Assistant in the sticky navigation. Use **Run locally** with “set up CCTV”, “connect camera”, “open recording” or “calibrate”. Calibration requires recent playback of known normal activity. Direct device connection still requires explicit user action and browser permission.
5. In **Alerts**, **Save observation** records numerical readings. Enable monitoring to save sustained flags. The browser must keep playing. The default Resend email route requires RESEND_API_KEY and VENTURO_MAIL_FROM from an authorized sending domain. Verify the registered address using the emailed code, then opt in. The server permits at most one flagged email per account per five minutes and applies a global limit. Turn alerts off in the workspace.
6. Choose **Test voice** while playing a source. Check that you can hear the phrase before enabling **Voice alerts**. The desk includes five fixed English clips for light, exposure, detail, movement and routine readings. They work without a browser speech engine. With ASSEMBLYAI_API_KEY configured, operators get AssemblyAI first and the built-in clips on failure. If playback is blocked, allow sound for this site and test again. A playback status cannot verify speaker output. Turning voice off cancels pending audio.
7. **Ask NVIDIA** sends the question, current measurements and up to three previous NVIDIA exchanges in this chat. Only check the JPEG options with site approval. One-frame questions and automatic analysis are separate permissions. The API re-encodes the JPEG and does not save it to the database. Keep sensitive text out of prompts. Review provider processing and retention terms before sharing images.
8. To check a release, inspect Render logs for “Venturo probe”. A unique VENTURO_PROVIDER_CHECK identifier schedules one storage check and one small test per configured model at startup. The probe uses a generated blue frame and fixed prompts, never customer data. Reusing the same ID skips repeat calls. A reply tests connectivity only.

See [architecture and release gates](ARCHITECTURE.md) for remaining constraints.

## Save a setup and review longer recordings

1. Sign in and open the inspection desk. Choose the source type, area and change threshold. In **My source presets**, enter a short non-sensitive name such as Line 2. Choose **Save preset**. The server stores up to twelve presets per account. Reusing an exact name updates it.
2. Disconnect before switching. Choose a saved preset and select **Apply preset**. Connect the device or paste the trusted HTTPS feed again. Presets cannot open a camera, restore image sharing, store a credential or save a video link.
3. In **Ask for setup help**, try “set threshold to 25%”, “calibrate” or “disconnect”. Review the proposed action and select **Confirm change** or **Cancel**. The direct buttons and slider act immediately.
4. Use **Download summary** to review all sampled playback since opening this input. The file counts flagged comparisons and gives timestamps for the most recent 100 review intervals. A new type of flag, changed settings or interrupted sampling can start another interval. Skips, seeks and repeated playback affect the counts. An interval is a review cue. It does not measure the number of defective items.
5. Use **Export report** for captured decisions, operator labels and cloud activity. Use **Download history** in your workspace for saved observations and email status. Download before selecting **Clear history**. Clearing saved observations cannot recall emails or delete external provider records.
6. Change your password from your workspace to replace your session and end other sessions. Sign out before leaving a shared workstation. Account changes can close other desk tabs and discard unsaved reports. If the desk cannot confirm a signed-in session during a check, it stops monitoring and reloads.

## Local recording test

On an authorized workstation, use the inspection desk to open a recording directly. Confirm the correct camera angle, set the inspection area, calibrate on normal activity and play a known event. Check the timestamps in the summary against the original video. Test poor light and loss of video separately. Record missed events, false alerts and time to notification. Never introduce a real hazard for testing. Keep proprietary recordings and reports out of the repository.

## Compare screening with reviewed footage

1. Have an independent reviewer mark non-overlapping intervals before seeing the desk output. Use the media clock in seconds. Label a period needing inspection as `event` and reviewed routine footage as `normal`. Leave uncertain footage unlabeled. Keep calibration clips separate from evaluation clips.
2. Set the threshold and inspection area, open a fresh recording and play once at normal speed. Keep the tab active. Before replaying, select **Compare labeled intervals** under the line assistant. Paste up to 1,000 rows with the header below, then **Score intervals** and **Download full validation**. This format example supplies no ground truth for the bundled recording.

```csv
start_s,end_s,label
1,4,normal
5,8,event
```

3. Each interval includes its start and excludes its end. A positive means that a sustained signal was active at any sampled point, before notification cooldowns. A single ongoing signal may span several rows. Use consistent window lengths for comparisons. Precision measures the share of positive windows labeled event. Recall measures the share of labeled events flagged. The false alarm rate is the share of normal windows flagged. A missing denominator displays N/A.
4. Inspect exclusions alongside misses. A window needs three comparisons, readings within 0.4 seconds of both edges, gaps no greater than 0.5 seconds, and continuous settings and playback. A backwards jump invalidates the run. Scoring stops after 20,000 comparisons. Re-score after more playback. Opening another source clears the comparison history.
5. This check measures movement and visibility alerts. Establish product-specific acceptance criteria with the responsible site team, compare to independent quality records and examine misses by fault type, shift and camera. Verify notification delivery, speakers and operator response separately.

With VENTURO_PROVIDER_CHECK enabled, the service also runs a one-time Meko datapack check when its two settings are available. The log entry “Venturo probe: Meko datapack verified” requires a matching ID from datapack_describe or an exact Venturo Tech datapack_search when the description omits its ID. Meko requires a conversation ID. The check creates or reopens one dedicated connection-test conversation using a stable session ID. It sends no inspection data, messages or memories. Exclude the empty connection check from submission evidence.
