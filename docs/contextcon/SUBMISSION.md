# Venturo Tech · ContextCon 07

Entry for [Show Your Work](https://www.hackerearth.com/lp/challenges/contextcon). Target deadline January 17, 2027, 11:59 PM Pacific. This supervised pilot extends an earlier open repository. See the provenance section below.

[Inspection desk](https://venturo.cv/inspect) · [Source](https://github.com/RafalW3bCraft/venturo-tech/tree/contextcon/venturo-tech) · [Setup](OPERATIONS.md) · [Evidence](VERIFICATION.md)

## What problem does it solve?

When a production camera flags a change, the next shift needs to know what moved, which rule fired and whether someone checked the footage. Venturo Tech turns that moment into a reviewable decision. An operator can replay a recording at the capture time, see why the item was routed for review, and record the outcome. An approved label can inform another shift's routing through Meko.

## What a judge can try now

1. Open the desk and set the change threshold to 5% to make normal line motion visible in the exercise. Select **Recording** and **Browse files** to open the [licensed test clip](../../frontend/public/capping.webm) from a local checkout. Press **Capture every 2 seconds** promptly. Let the recording finish.
2. In the log, expand a scene change. **Replay frame** seeks to that moment in the current recording. Compare it with the prior frames using the playback controls. The operator decides whether to investigate.
3. Scroll to **Explain this decision**. Follow the measured change, matching context if any, route, and operator label. Where permitted, choose an outcome after examining the clip. **Record locally** keeps the review in this browser tab.
4. Export the report. Check the counts for local decisions, confirmed cloud conversations, and approved memory writes. The public exercise makes no claim of live provider evidence.

## One decision in plain language

In the [timed test](timed-shift.txt), the sample at 18.5 seconds had adequate light and detail. Of the pixels measured, 5.2% changed substantially since the previous sample. The operator's threshold was 5%, so Venturo Tech queued the moment for a human. A moving cap can trigger the rule. Only the operator can decide what the event means. The export marks the review as pending and the Meko lookup as unconfirmed. Timing and flagged counts can vary between playbacks.

## How the components work together

- The browser reads a local file, a device camera or a trusted HTTPS gateway. It samples frames locally, computes measurements, applies ordered quality rules and assigns a decision ID. The default review sends measurements. A separate, explicit operator choice can send JPEG previews to NVIDIA. Camera credentials stay at the gateway.
- Shift A and Shift B use separate agent IDs for cloud review. The review service reconstructs the signal and asks Meko for a small set of outcomes for that signal. A matching prior inspection request can escalate an otherwise routine entry. A matching camera issue can trigger a camera check. New visibility problems and scene changes always require attention.
- The service reconnects to the same Meko session for the same decision, shift and measurements. The conversation includes the evidence, route and any prior labels. Approval requires a successful review and an operator-selected outcome. Only the approval path calls the memory write tool. The service cannot prevent provider-side extraction of facts from saved turns.
- NVIDIA NIM can select a suggested check from four choices. The server supplies the measurements and lookup status. Its output never drives the route. The audit includes provider tool timings and reported token totals when available. No dollar cost estimate is inferred.
- Playback is a local seek while the original recording is still attached. Cloud recovery retries the same decision using a stable session and message seed. A process-local guard rejects repeat approval attempts for an hour. Check the actual datapack after any uncertain write. No durable exactly-once guarantee is made.

## Live evidence on December 18

On the licensed replay, Shift A saw 11.3% change at three seconds against a 5% threshold. The approved outcome was expected activity. Shift B measured 10.2% at the same position, retrieved that earlier label and kept the new event queued for a person. This was a second playback of the same clip. It shows context transfer, with no claim of independent fault validation. The [audit](VERIFICATION.md) reconciled five conversations per shift. Keep raw IDs private. Do not repeat the memory write for a recording.

## Reproduction guide and outstanding submission work

Use an isolated Meko datapack and an authorized operator. Keep tokens and portal credentials out of the recording. Record the following only after completing the [provider setup](OPERATIONS.md).

1. Review a Shift A decision in the cloud and inspect its conversation in the Meko portal. Confirm the signal, search and route. Verify an appropriate outcome, approve it once and check the resulting memory. Never invent a label to obtain a particular result.
2. Capture a comparable signal under Shift B and review it. Check whether retrieval actually returned the earlier label. Show the resulting route. Record a miss as a miss, and verify the datapack and indexing before retrying.
3. Collect at least ten distinct, confirmed decision conversations. For each selected entry use **Review selected decision** and reconcile its ID and tool history against the Meko portal. Repeated requests on one decision count once. Retain the exported report and a redacted portal walkthrough. Keep within usage limits.
4. Record the end-to-end flow in under five minutes, including the live traces and one decision explained in under two minutes. The [hosted walkthrough](https://venturo.cv/assets/contextcon/watch.html) and [redacted audit](https://venturo.cv/assets/contextcon/audit.html) use the two recorded shifts. Verify the public video and repository links in a signed-out browser before submitting.

## Provenance and scope

The original repository at c97c6ec8 contains the simulated production line, AMD-oriented demonstration and analysis stack. The ContextCon work adds the inspection desk, local video and camera processing, review workflow, optional Meko and NVIDIA clients, timed captures, reports, hosting and verification. Keep this distinction in the entry. Confirm with the organizers that reuse of this baseline is allowed. The existing simulation remains separate from the real footage. Source credits and changes to the capping-line clip are in the verification notes.

## Check the report before recording the demo

From the repository root, run the following on local shift exports. Keep this index and the original reports private until reviewed.

```sh
python scripts/trace_audit.py shift-a.txt shift-b.txt > decision-index.md
```

The check counts unique decision and conversation pairs with recorded conversation creation, search and message operations. Repeated IDs, missing steps, local-only captures and the test harness's offline IDs do not count. Fewer than ten returns exit status 1. Review any discrepancies in the provider portal. The check cannot authenticate exported text, verify a memory match or certify eligibility. The included timed-shift example should return zero.
