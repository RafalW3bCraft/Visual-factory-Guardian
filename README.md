# Venturo Tech

[Live site](https://venturo.cv) · [Inspect a video](https://venturo.cv/inspect) · [Recent observations](https://venturo.cv/dashboard)

## Our mission

Help the next shift answer three questions. What changed on the line? What did the camera actually show? Who checked it?

A supervisor can open a recording, select a camera or connect a plant video gateway, isolate an area and mark a change for review. A timestamp links the observation to the recording. A second operator can read the measurements and the human decision together instead of reconstructing the incident from a screenshot.

**Get started.** [Sign in or create an account](https://venturo.cv/account). Open the inspection desk, choose a local recording, download a monitoring summary, capture a decision, replay the frame and export a shift report. Local inspection requires a signed-in account. Cloud keys are optional.

**Scope.** This is a supervised inspection pilot. A lighting change can trigger the same signal as a moved part. Keep the factory's calibrated inspection and safety procedures in place. Venturo Tech never sends commands to machinery.

## ContextCon inspection pilot

[Watch the 65-second walkthrough](https://venturo.cv/assets/contextcon/watch.html) · [Explore ten decision traces](https://venturo.cv/assets/contextcon/audit.html) · [Project scope and provenance](docs/contextcon/SUBMISSION.md)

For Challenge 7, Show Your Work, we replayed a licensed capping-line clip under two shift agents. At three seconds Shift B found an earlier label in Meko, but the 10.2% change exceeded the 5% threshold. The operator still had to review that capture. The report removes private IDs and separates 10 verified cloud conversations from 20 local captures.

[Open the inspection desk](https://venturo.cv/inspect) · [Connect a camera](docs/contextcon/OPERATIONS.md) · [Review test evidence](docs/contextcon/VERIFICATION.md) · [Release gates](docs/contextcon/RELEASE.md) · [Release plan](docs/contextcon/PLAN.md) · [Judge walkthrough](docs/contextcon/SUBMISSION.md)

Select **Recording** and **Browse files** to open a video you are authorized to inspect. Watch light, detail and movement, capture a decision and export a shift report. The desk screens visual changes locally. Defect accuracy and operator safety have yet to be validated. Cloud review requires separate configuration.

**Daily AI credits.** [Register as a viewer](https://venturo.cv/account) to try the NVIDIA assistant. Five credits refill each day at 00:00 UTC. Each successful start opens a minute for questions. [Request additional credits](docs/contextcon/CREDITS.md) for admin review. No paid plans or subscriptions.

**[Open Venturo Assistant](https://venturo.cv/inspect#assistant)** and try “Connect my CCTV and notify me by voice if movement stops for 10 seconds.” Review the watch before confirming it. The sidebar shows evidence and actions for supervised inspection. Read the [assistant guide](docs/contextcon/ASSISTANT.md) for monitoring limits, privacy and exports.

## Choose a workspace

| Area | Who can use it | What to try |
| --- | --- | --- |
| [Inspection desk](https://venturo.cv/inspect) | Signed-in members | Select a video or camera, calibrate a region and export the decision log. |
| [Personal workspace](https://venturo.cv/account) | Registered viewers | Save source presets and readings, monitor changes, manage history, rotate a password and sign out other devices. |
| [Line assistant](https://venturo.cv/inspect) | Local guidance for members, manual NVIDIA trials for viewers, advanced features for operators | Type “set up CCTV” or “set threshold to 25%”. Confirm proposed threshold changes before applying them. Operators can choose whether to share a single frame or request automatic review of sustained flags. |
| [Access management](https://venturo.cv/admin) | Administrator | Review extra credit requests, grant operator access, suspend users and check the access history. |
| [Overview](https://venturo.cv/dashboard) | Signed-in members | Open a source or review your own recent readings and notification status. |

## Architecture and release

React and TypeScript handle playback, region measurement, browser permissions and export. FastAPI enforces identity and routes selected observations to the configured providers. PostgreSQL holds accounts, sessions, access history and per-user measurements. The production build uses one Docker service on Render.

- [Architecture, data flow and release gates](docs/contextcon/ARCHITECTURE.md)
- [Camera, administrator and notification setup](docs/contextcon/OPERATIONS.md)
- [Recorded checks and reproducible tests](docs/contextcon/VERIFICATION.md)
- [Historical local simulation, AMD experiments, dataset notes and team contributions](SIMULATION.md)

## Run locally

Use Node 24, Python 3.12 and a private development database. The desk and assistant require an active database session, including for local recordings. Use a loopback browser origin for local development. Set DATABASE_URL, VENTURO_ADMIN_EMAIL and a randomly generated VENTURO_ADMIN_PASSWORD of at least 24 characters in the server environment before starting the account service. Keep them out of browser bundles and version control.

```sh
python -m pip install -r requirements-render.txt
(cd frontend && npm ci && npm run build)
python -m uvicorn backend.api.hosted:app --host 127.0.0.1 --port 8127 --no-access-log
```

Open [the local desk](http://127.0.0.1:8127/inspect). The data source selector is on the right on desktop and below the video on small screens. Cloud providers are optional. The readiness endpoint checks for the built application shell. Verify each integration separately.

## Access checks

Build the frontend first. Set `TEST_DATABASE_URL` to a disposable PostgreSQL database before running the tests below. Browser tests create temporary viewer accounts in that database.

```sh
python -m pytest tests/integration/test_workspace.py tests/integration/test_inspection.py
(cd frontend && npm test && npm run test:e2e)
```

## License

[MIT](LICENSE) covers the application. The sample video and image credits retain their original terms. See [media attribution](docs/contextcon/VERIFICATION.md) and [asset licenses](frontend/public/licenses).
