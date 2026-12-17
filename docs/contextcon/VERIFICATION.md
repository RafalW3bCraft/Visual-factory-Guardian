# Pilot evidence · 17 December 2026

The inspection desk on commit 403988b was tested in isolated Chromium sessions against a local production build served by FastAPI. [Raw results](journeys.csv) include width, outcome and elapsed time. Six workers completed 400 journeys, with 400 passes. Median duration was 1,602 ms and the nearest-rank 95th percentile was 1,795 ms. Each duration covers page creation and scripted interactions, excluding context setup and teardown. Widths ranged from 360 to 1536 CSS pixels.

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

No participant study or 400-concurrent-user capacity test was performed. The script checks for unexpected POSTs and browser errors. The public Render desk was smoke-tested separately with playback and two captures.

## Additional checks

- A complete pass over 20.7 seconds of real factory footage yielded 82 samples. Ten automated captures every two seconds alternated Shift A and Shift B. All ten were within the 18% change threshold. [Exported shift](sample-shift.txt) shows local measurements only. There are no ground-truth defect annotations or confirmed Meko decisions in this export.
- A separately intercepted HLS playlist and local H.264 segments played in Chromium and allowed capture. An on-site camera and network are still required for acceptance.
- The browser exposed two faults in the simulation client. Calling native fetch as a class method failed, and event analysis omitted the scenario ID. Following the fixes, a local browser started thermal-drift-001, loaded events and telemetry, displayed analysis for evt-001 and stopped the scenario. Each API request returned HTTP 200.
- Production build, TypeScript, 34 frontend tests and 121 Python tests passed. Three Python tests were skipped for absent generated fixtures and live provider credentials. The older 3D Playwright suite had animation timing and navigation failures. A full green rerun remains outstanding. These checks are separate from the 400 desk journeys.
- [Capping machine in action](https://commons.wikimedia.org/wiki/File:Capping_machine_in_action.webm) by Work With Sounds / La Fonderie, [original video](https://www.youtube.com/watch?v=Tlp_iqiAa7g), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The bundled derivative is muted, resized to 640 × 360 and encoded as WebM at 12 fps.

## Repeat the desk check

From the repository root in a clean Python 3.12 environment with Node 24, run the following. The script serves its own loopback instance and removes provider and operator variables from its child process.

```sh
python -m pip install -r requirements-render.txt playwright
python -m playwright install chromium
(cd frontend && npm ci && npm run build && npm test)
python scripts/guardian_journeys.py --count 400 --workers 6 --out /tmp/guardian-results.json
```

## Before a real trial

Use labeled normal and fault intervals from a site-approved camera. Agree on acceptance criteria with the operator before tuning. Reserve separate shifts for evaluation. Measure missed intervals, false alerts per hour, time to first alert and time without usable frames. Include lighting transitions, network loss and restarts. Validate cloud traces and a human correction across shifts before claiming persistent memory. See [release plan](PLAN.md).
