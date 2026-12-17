# Venturo Tech

[Live site](https://venturo.cv) · [Inspect a video](https://venturo.cv/inspect) · [Explore the simulation](https://venturo.cv/dashboard)

## Our mission

Help the next shift answer three questions. What changed on the line? What did the camera actually show? Who checked it?

A supervisor can open a recording, select a camera or connect a plant video gateway, isolate an area and mark a change for review. A timestamp links the observation to the recording. A second operator can read the measurements and the human decision together instead of reconstructing the incident from a screenshot.

**Start in one minute.** Open the inspection desk, play the capping line, download a monitoring summary, capture a decision, replay the frame and export a shift report. No account or cloud key is required for this exercise.

**Scope.** This is a supervised inspection pilot. A lighting change can trigger the same signal as a moved part. Keep the factory's calibrated inspection and safety procedures in place. Venturo Tech never sends commands to machinery.

## ContextCon inspection pilot

[Open the inspection desk](https://venturo.cv/inspect) · [Connect a camera](docs/contextcon/OPERATIONS.md) · [Review test evidence](docs/contextcon/VERIFICATION.md) · [Release plan](docs/contextcon/PLAN.md) · [Judge walkthrough](docs/contextcon/SUBMISSION.md)

Start with **Play factory sample**. Watch light, detail and movement, capture a decision and export a shift report. The desk screens visual changes locally. Defect accuracy and operator safety have yet to be validated. Cloud review requires separate configuration.

## Choose a workspace

| Area | Who can use it | What to try |
| --- | --- | --- |
| [Inspection desk](https://venturo.cv/inspect) | Anyone | Run the factory sample, select a video or camera, calibrate a region and export the decision log. |
| [Personal workspace](https://venturo.cv/account) | Registered viewers | Save source presets and readings, monitor changes, manage history, rotate a password and sign out other devices. |
| [Line assistant](https://venturo.cv/inspect) | Local guidance for everyone, cloud features for operators | Type “set up CCTV” or “set threshold to 25%”. Confirm proposed threshold changes before applying them. Operators can choose whether to share a single frame or request automatic review of sustained flags. |
| [Access management](https://venturo.cv/admin) | Administrator | Grant operator access, suspend users and check the access history. |
| [3D investigation](https://venturo.cv/dashboard) | Anyone | Explore a simulated cell, event timeline and sensor evidence separately from the camera. |

## Architecture and release

React and TypeScript handle playback, region measurement, browser permissions and export. FastAPI enforces identity and routes selected observations to the configured providers. PostgreSQL holds accounts, sessions, access history and per-user measurements. The production build uses one Docker service on Render.

- [Architecture, data flow and release gates](docs/contextcon/ARCHITECTURE.md)
- [Camera, administrator and notification setup](docs/contextcon/OPERATIONS.md)
- [Recorded checks and reproducible tests](docs/contextcon/VERIFICATION.md)
- [Original simulation, AMD experiments, dataset notes and team contributions](SIMULATION.md)

## Run locally

Use Node 24, Python 3.12 and a private development database. Without a database the public desk and the simulation still work. Use a loopback browser origin for local development. Set DATABASE_URL, VENTURO_ADMIN_EMAIL and a randomly generated VENTURO_ADMIN_PASSWORD of at least 24 characters in the server environment before starting the account service. Keep them out of browser bundles and version control.

```sh
python -m pip install -r requirements-render.txt
(cd frontend && npm ci && npm run build)
VFG_VISION_BACKEND=synthetic python -m uvicorn backend.api.hosted:app --host 127.0.0.1 --port 8127 --no-access-log
```

Open [the local desk](http://127.0.0.1:8127/inspect). The data source selector is on the right on desktop and below the video on small screens. Cloud providers are optional. A green readiness endpoint covers the app and simulation only. Verify each integration separately.

## License

[MIT](LICENSE) covers the application. The sample video and image credits retain their original terms. See [media attribution](docs/contextcon/VERIFICATION.md) and [asset licenses](frontend/public/licenses).
