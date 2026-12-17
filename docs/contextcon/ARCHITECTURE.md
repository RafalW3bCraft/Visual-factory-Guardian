# Venturo Tech deployment architecture

Status on December 17, 2026 — supervised single-site pilot.

## Runtime and trust boundaries

```mermaid
flowchart TD
  A[Local recording] --> D[Operator browser]
  B[USB or built-in camera] --> D
  C[Private HTTPS gateway] --> D
  D --> E[Local measurements]
  E --> F[Decision log and export]
  E -->|Save or monitor| G[FastAPI workspace]
  D -->|Optional selected JPEG| G
  G --> H[(PostgreSQL)]
  G -->|Operator question or frame| I[NVIDIA NIM]
  G -->|Fixed alert phrase| J[AssemblyAI]
  G -->|Verified recipient| K[Resend]
  G -->|Operator review| L[Meko datapack]
```

The camera remains under browser control. Video playback, local measurement, calibration, replay and report generation work without an AI provider. Conventional RTSP cameras require a site-managed HTTPS HLS bridge or a virtual camera. The server never dials a user-supplied camera URL. Keep a gateway on the plant network and restrict access. A browser tab can stall or be suspended. This architecture cannot provide unattended or continuous safety monitoring.

## Decisions and alert lifecycle

1. Sample at a nominal four frames per second. Compare brightness changes on a 96 × 54 grid. Classify very dark, overexposed or low-detail images before evaluating the movement threshold. The 3D simulation has separate synthetic data.
2. Calibrate on known normal operation or set the threshold manually. Auto-calibration adds four percentage points to the recent 90th percentile of changed pixels, capped at 100. Recheck each camera, shift and lighting condition.
3. A sustained flag requires three consecutive flagged samples. The live tab can request speech, save dashboard observations or share a selected view with NVIDIA. These are independent choices. Notification attempts are spaced by 30 seconds and automatic JPEG requests by at least one minute. Changing the input resets the choices.
4. FastAPI checks the session and role, validates numeric ranges and reconstructs the signal. Measurements originate in the browser and are not tamper-proof. The saved history keeps the most recent 100 observations per user. Personal history is separate from the local decision log. The history export reports dispatch status. Mail accepted means the mail API accepted the request. Inbox arrival is unverified.
5. The optional review endpoint sends bounded evidence to Meko and NVIDIA. A human decision is required to save an outcome. AI replies cannot change permissions, start a camera or act on equipment.

## Credentials and isolation

Render supplies the internal database URL. PostgreSQL is restricted to private traffic. Password verifiers use scrypt with random salts. Only digests of random session identifiers are stored. Cookies are secure, HTTP-only and same-site restricted. Sessions expire after twelve hours and each account keeps up to five. A role change invalidates existing sessions. Changing the configured admin password invalidates previous admin sessions. Registration cannot create administrators.

Browser write operations require JSON and a matching origin. Hosted cloud review uses the authenticated operator endpoint. The original operator-token endpoint is restricted to standalone mode. A few original VFG environment aliases and the VFG1 retrieval format remain for backwards compatibility. The Render web service targets the contextcon/venturo-tech branch. Its original generated hostname remains a compatibility address. Use https://venturo.cv for workspaces.

## Source and session lifecycle

Source presets are scoped to the authenticated account. The schema accepts only a short name, input type, area and threshold. The browser never restores device access or image consent from a preset. The monitoring summary aggregates every comparison in memory for the current input and retains up to 100 recent flagged intervals. It is independent of the 100-row manual decision log and the 100 saved observations per user.

Changing a member password checks the existing password and active session under a database lock, creates a fresh verifier and replaces all sessions. Same-origin browser tabs signal account changes without broadcasting account identifiers. The desk checks signed-in sessions on focus, page restoration and every 30 seconds while timers run. Each protected server request separately validates the session. Browser background throttling may delay local shutdown.

## Before production

- Establish site boundaries and stronger identity assurance, password recovery and multi-factor authentication. Replace in-process throttling with shared quotas and abuse monitoring. Add a retention policy, deletion controls and independent audit retention.
- Move off expiring free storage before January 16, 2027 at 12:49 UTC. Test backup restoration and failover. Establish reliable uptime and an on-site collector with a durable notification queue, retries, deduplication and off-hours coverage before promising continuous monitoring.
- Validate with labelled, authorized plant recordings, actual cameras and known faults. Measure misses, false alerts per hour and end-to-end latency. Exercise camera loss, power failure, delayed messages and provider outages with site personnel. Obtain sign-off for image sharing and retention.
- Run a separate concurrent load test on staging with explicit capacity and cost limits. Run a security review before accepting customer data. For rollback, restore the prior compatible Render deploy and verify the desk, session permissions and database. Do not remove the database to roll back code.
- Complete the independent [submission checklist](SUBMISSION.md). Collect ten real Meko decisions, verify reuse eligibility and record a fresh walkthrough with credentials hidden.
