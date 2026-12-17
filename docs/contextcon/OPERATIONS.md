# Inspection desk pilot

Open [the desk](https://visual-factory-guardian.onrender.com/inspect). Use only media you have permission to inspect. Test with the sample before connecting a line. The [3D dashboard](https://visual-factory-guardian.onrender.com/dashboard) uses simulated events and telemetry.

## Source setup

1. Under **Recording**, play the included sample or choose a browser-supported video file such as WebM. A YouTube watch page cannot provide frames to this player.
2. Under **Camera**, connect and allow video access. Choose the intended built-in, USB or virtual camera, reconnect as needed and verify that the correct station is visible. Disconnect when finished.
3. Under **Network CCTV**, enter the credential-free HTTPS address of a trusted gateway, for example `https://gateway.example.invalid/line.m3u8`. A direct browser-compatible media stream also works. For RTSP, run an HLS bridge inside the site network or select a virtual camera. Keep RTSP credentials at the site. Avoid exposing a camera to the public internet. The operator browser needs network access to the gateway, a trusted certificate and CORS for the desk origin on every playlist and segment. Browser local network permission may be required. URLs with passwords, query strings or fragments are rejected.

## Review a shift

Select the full view or centre region and a change threshold. The desk periodically downsamples to 96 × 54 pixels. Light estimates average brightness. Detail measures horizontal contrast. Change counts pixels whose brightness has moved by at least 24 gray levels since the preceding sample. Poor light and detail take priority over movement. Normal motion or camera vibration can exceed the threshold. Small or stationary defects can be missed.

Select the reviewer, capture decisions, then export before leaving. The latest 100 captures live in the tab. A shift label does not authenticate an individual. Keep using the site's independent inspection procedures. The desk cannot stop a machine or certify a product.

## Optional cloud review

Use the Render service's Environment settings to set secrets. Keep values out of version control, chat and Vite variables. Use a dedicated pilot datapack.

- The blueprint generates VFG_OPERATOR_TOKEN. Enter this value only in the desk's Operator key field for authorized cloud review.
- Set MEKO_API_KEY and MEKO_DATAPACK_ID together for retrieval and approved memory.
- Set NVIDIA_API_KEY for optional text summaries. NVIDIA_MODEL overrides the configured model. Confirm endpoint access and usage limits before testing.
- After deployment check /readyz and /api/v1/providers. Provider flags reflect configuration only. A real successful call is required to verify access.

Capture a case and choose **Review latest decision** to send bounded measurements and categories. No image, filename or camera URL is included in the review payload. Meko can store the interaction. Select an outcome and choose **Approve and save to Meko** only after verifying it. If a write times out check the datapack before retrying. Confirm recall from the second shift and record the conversation identifiers. A returned label alone cannot establish that two events have the same cause.

For a new release run the checks in [Verification](VERIFICATION.md), review the Git diff, and verify the deployed commit on Render. If a release fails, use Render's prior working deploy and confirm readiness and playback before resuming. Do not put a real production line behind the shared pilot token. See [release gates](PLAN.md).
