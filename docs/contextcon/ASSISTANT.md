# Venturo Assistant · operating plan

## Starting point and acceptance criteria

On December 18, 2026 the public desk on 2426f59 placed the guest prompt at y=1271 in a 1363×936 browser. A request to connect CCTV and watch a conveyor for ten seconds of low movement left Recording selected and returned advice. Success means an operator can see the assistant and video together on desktop, open it from a fixed navigation strip on mobile, review a proposed rule, see evidence and respond. A provider suggestion alone must never be presented as an executed action.

We used [ISA alarm management guidance](https://www.isa.org/standard/isa-18-2) to prioritize actionable signals, reduce repetition and separate acknowledgment from resolution. The [NVIDIA video alert workflow](https://docs.nvidia.com/vss/dev/vision-agent/agent-workflows/real-time-alerts) informed the separation of event detection and explanation. These are design references. This implementation has no industrial alarm certification or autonomous machinery control.

## Try this in the inspection desk

Use [Venturo Assistant](https://venturo.cv/inspect#assistant). Choose Chat, Incidents or Alerts. On phones use the sticky Video, Assistant, Setup and Log links. Enter or Run locally runs supported commands without cloud calls for interpretation. Ask NVIDIA is a separate opt-in action with role checks and [viewer credits](CREDITS.md).

| Type in Chat | Expected result |
| --- | --- |
| hi or help | Local greeting or action examples |
| How do I review an inspection in Meko with my current viewer role? | Both Run locally and Ask NVIDIA show local guidance based on the current session. This question sends no image or model request and spends no credit. Viewers need an administrator to grant operator access and must then sign in again. |
| Connect my CCTV and notify me by voice and email if movement stops for 10 seconds | Opens setup, drafts a rule and shows unavailable channels. Start the approved stream and confirm the proposed rule. |
| Open recording or connect camera | Selects the right source. Use the picker or grant device access yourself. |
| A credential-free HTTPS playback address | Fills the local gateway field. Check it and press Connect CCTV. Pages such as YouTube watch links cannot supply video pixels. |
| Calibrate or set threshold to 5% | Proposes a change. Confirm only after reviewing a normal interval. The threshold governs general scene changes. |
| Watch for low motion for 10 seconds | Offers a separate low-motion check. Confirm while playing. Set a duration of 2–300 whole seconds. Omitted duration defaults to 10. |
| Remind me every 30 minutes to check the conveyor | Offers a recurring reminder for this tab. Use “in” for a single reminder. The range is 1–480 minutes. Setting a new reminder replaces the old one. |
| Explain this incident or show incidents | Displays the latest signal or opens a list with timestamps, area, evidence and acknowledgment. |
| Capture decision or export shift report | Saves a local decision or exports the tab’s decision log as TXT. |
| Generate summary, export CSV, export JSON or export PDF | Downloads the monitoring TXT, downloads the current incident list or opens Print for Save as PDF. The print view also includes decisions across sources in this tab. |
| Stop monitoring | Asks before disconnecting. Stop watch ends only the quiet-period rule. |

Keep the tab active. Browser throttling, pausing, closing the page, switching inputs and losing playback can prevent checks or reminders. Export before changing sources. An in-memory chat holds 40 messages. Clear chat clears conversation context and a pending draft. Disconnect resets controls and reminders. The last run remains exportable until another source opens. An acknowledgment records a local review action and does not fix an underlying problem.

## How to interpret evidence

- Samples are taken about four times per second from a 96×54 full or central view. A brightness difference of at least 24 gray levels counts as a changed pixel. Three consecutive samples of the same abnormal type create one sidebar incident until the condition clears or changes. The existing summary counts even short intervals. These counts have different meanings.
- The quiet-period check requires three consecutive usable observations at or above 1% change before looking for change below 1%. The media clock must advance without a gap over one second. Poor lighting, low detail, pause, a seek or a settings reset interrupts timing. A prolonged quiet interval produces one event until movement returns. Review up to 100 recent incidents per run.
- A repeated image with an advancing clock can trigger a low-motion notice. Verify feed freshness and scheduled pauses with an independent source. Never classify an actual stop, missing cap, personnel event or equipment failure solely from this signal. Existing labeled scoring applies to the general visual screening signal. Evaluate quiet-period alerts separately.
- Test voice in Alerts. Standard voice uses built-in clips and can use AssemblyAI for configured operators. Low-motion sound and reminders use a device voice or chime. Verify audibility on site. A verified and opted-in address and a configured sender are prerequisites to emailing a flagged observation. A provider acceptance does not prove delivery.
- The assistant sends a manual NVIDIA question, available readings, up to three previous manual NVIDIA exchanges and at most one expressly selected JPEG. Automatic operator review has separate consent and no conversation history. Prior images, stream addresses and local transcript are excluded. Only allowlisted proposals appear for confirmation. A model cannot enter a camera address, contact another recipient, start equipment, grant access or approve credits. No automatic Meko write occurs through chat.

## Deployment and safety checks

1. Keep VENTURO_DICTATION unset by default. After authorizing provider usage, set it to 1 with ASSEMBLYAI_API_KEY for operators. The microphone is permitted only on /inspect when enabled. Dictation asks before capture and reviews a draft before submission. It uses a short-lived [AssemblyAI streaming token](https://www.assemblyai.com/docs/coding-agent-prompts), 16 kHz mono PCM and a 20-second client timeout. Verify [session termination and usage](https://www.assemblyai.com/docs/faq/how-does-universal-streaming-session-based-pricing-work) with a real microphone before enabling it for a pilot.
2. Leave mail disabled until authorized. For Resend require an exclusively venturo.cv sending-only key and alerts@venturo.cv. For optional [Gmail HTTPS delivery](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send), set VENTURO_MAIL_PROVIDER=gmail and supply server-only GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN and VENTURO_MAIL_FROM for an approved sender. Only a refresh response declaring exactly gmail.send is accepted. There is no automatic fallback on uncertain delivery. Use provider doubles for tests.
3. Before unattended operation, implement a site-managed collector with an isolated read-only camera path, encrypted bounded buffer, watchdog, clock and sequence checks, restart tests and deduplicated replay. Require site identity, retention decisions, restore evidence and recovery from camera, network and storage failures. Never forward plant credentials to the public site.
4. Before changing the product claim, freeze the rule for one station, independently label events and exclusions, separate tuning shifts from test shifts, and report missed stops, false alerts per running hour, detection delay and usable coverage. Defect, sensor, acoustic and multi-camera models each require separate authorized data and field sign-off. Do not lift release gates from a software test.
