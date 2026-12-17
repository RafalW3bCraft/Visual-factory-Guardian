# Inspection desk pilot

Open [the desk](https://venturo.cv/inspect). Use only media you have permission to inspect. Test with the sample before connecting a line. The [3D dashboard](https://venturo.cv/dashboard) uses simulated events and telemetry.

## Source setup

1. Under **Recording**, play the included sample or choose a browser-supported video file such as WebM. A YouTube watch page cannot provide frames to this player.
2. Under **Camera**, connect and allow video access. Choose the intended built-in, USB or virtual camera, reconnect as needed and verify that the correct station is visible. Disconnect when finished.
3. Under **Network CCTV**, enter the credential-free HTTPS address of a trusted gateway, for example `https://gateway.example.invalid/line.m3u8`. A direct browser-compatible media stream also works. For RTSP, run an HLS bridge inside the site network or select a virtual camera. Keep RTSP credentials at the site. Avoid exposing a camera to the public internet. The operator browser needs network access to the gateway, a trusted certificate and CORS for the desk origin on every playlist and segment. Browser local network permission may be required. URLs with passwords, query strings or fragments are rejected.

## Review a shift

Select the full view or centre region and a change threshold. The desk periodically downsamples to 96 × 54 pixels. Light estimates average brightness. Detail measures horizontal contrast. Change counts pixels whose brightness has moved by at least 24 gray levels since the preceding sample. Poor light and detail take priority over movement. Normal motion or camera vibration can exceed the threshold. Small or stationary defects can be missed.

Select the reviewer, capture decisions, then export before leaving. The latest 100 captures live in the tab. A shift label does not authenticate an individual. Keep using the site's independent inspection procedures. The desk cannot stop a machine or certify a product.

## Optional cloud review

Use the Render service's Environment settings to set secrets. Keep values out of version control, chat and Vite variables. Use a dedicated pilot datapack.

- The hosted application uses operator or admin sessions for cloud review. The shared operator key only applies to standalone deployments without VENTURO_ORIGIN.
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

1. Register at [My workspace](https://venturo.cv/account). Use a unique passphrase between 15 and 128 characters. New accounts start as viewers. Anyone can run local inspection. Saving observations requires a session.
2. The operator responsible for this deployment signs in at [Access management](https://venturo.cv/admin) with the VENTURO_ADMIN_EMAIL identifier and Render-generated VENTURO_ADMIN_PASSWORD. The default identifier is admin@venturo.cv. It does not provision a mailbox. Keep the password inside the deployment secret store. Never share it in a report, chat or commit.
3. Check the member's identity independently. Select Operator and Active, then Apply access. Ask the member to sign in again. To revoke access, choose Suspended. Each change closes the affected sessions and creates a history entry. Only the configured administrator can manage access.
4. From the workspace choose Recording, Device camera or Network CCTV. On mobile, scroll below the player for source controls. Use **Guide me locally** with “set up CCTV”, “connect camera”, “open recording” or “calibrate”. Calibration requires recent playback of known normal activity. Direct device connection still requires explicit user action and browser permission.
5. **Save observation** records numerical readings. Enable monitoring to save sustained flags. The browser must keep playing. Email alerts require RESEND_API_KEY and VENTURO_MAIL_FROM from an authorized sending domain. Verify the registered address using the emailed code, then opt in. The server permits at most one flagged email per account per five minutes and applies a global limit. Turn alerts off in the workspace.
6. **Test voice** uses browser speech by default. For operators, configure ASSEMBLYAI_API_KEY in Render for WAV output. Only fixed alert phrases are synthesized. A failed request falls back to browser speech where available.
7. **Ask NVIDIA** sends the question and current measurements. Only check the JPEG options with site approval. One-frame questions and automatic analysis are separate permissions. The API re-encodes the JPEG and does not save it to the database. Keep sensitive text out of prompts. Review provider processing and retention terms before sharing images.
8. To check a release, inspect Render logs for “Venturo probe”. A unique VENTURO_PROVIDER_CHECK identifier schedules one storage check and one small test per configured model at startup. The probe uses a generated blue frame and fixed prompts, never customer data. Reusing the same ID skips repeat calls. A reply tests connectivity only.

See [architecture and release gates](ARCHITECTURE.md) for remaining constraints.
