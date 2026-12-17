import { useState } from "react";
import type { Run } from "./session";
import { evaluateIntervals, template } from "./validation";
import { download } from "./work";

export default function FieldCheck({ run }: { run: Run }) {
  const [open, toggle] = useState(false);
  const [raw, edit] = useState("");
  const [error, warn] = useState("");
  const [snapshot, save] = useState<{
    total: number;
    result: ReturnType<typeof evaluateIntervals>;
  }>();
  function compare() {
    try {
      save({ total: run.total, result: evaluateIntervals(raw, run.points) });
      warn("");
    } catch (e) {
      save(undefined);
      warn(e instanceof Error ? e.message : "Check the labels.");
    }
  }
  const result = snapshot?.result;
  function report() {
    if (!snapshot || !result) return;
    download(
      [
        "Venturo Tech | Screening validation",
        run.source +
          " · opened " +
          run.started +
          " · snapshot after " +
          snapshot.total +
          " comparisons",
        "Each row is one interval in media seconds, end excluded. A positive means three consecutive flagged samples were active within it, before cooldowns. An ongoing signal can span intervals.",
        "This measures agreement with supplied labels. It cannot establish product defects, root cause or notification delivery.",
        result.summary,
        ...result.scores.map(([k, v]) => k + " · " + v),
        "N/A means no applicable intervals. Unscored rows are excluded.",
        "",
        ...result.rows,
      ].join("\n"),
      "venturo-validation.txt",
    );
  }
  return (
    <div className="vt-monitor vt-check">
      <small>LOCAL VALIDATION</small>
      <h2>Check screening against labels</h2>
      <p>
        Compare sustained signals with events marked by a reviewer. Labels stay
        in this tab.
      </p>
      <button aria-expanded={open} onClick={() => toggle(!open)}>
        {open ? "Hide validation" : "Compare labeled intervals"}
      </button>
      {open &&
        (run.invalid ? (
          <p role="alert">{run.invalid}</p>
        ) : (
          <>
            <p>
              Play the source once at normal speed. Paste CSV rows in time
              order, using media seconds. Mark each interval as event or normal.
              Use one setting throughout each interval.
            </p>
            <label>
              Interval labels (CSV)
              <textarea
                rows={5}
                value={raw}
                maxLength={64000}
                placeholder={template}
                spellCheck={false}
                onChange={(e) => {
                  edit(e.target.value);
                  save(undefined);
                  warn("");
                }}
              />
            </label>
            <div className="vt-controls">
              <button className="dg-primary" onClick={compare}>
                Score intervals
              </button>
              <button onClick={() => download(template, "venturo-labels.csv")}>
                Download example CSV
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
            {result && snapshot && (
              <>
                <p role="status" className="vt-reading">
                  {result.summary}
                </p>
                <dl>
                  {result.scores.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <p>
                  Snapshot after {snapshot.total} comparisons. Score again after
                  playback advances. N/A means no applicable intervals.
                </p>
                <ul>
                  {result.rows.slice(0, 5).map((row) => (
                    <li key={row}>{row}</li>
                  ))}
                </ul>
                <button onClick={report}>Download full validation</button>
              </>
            )}
            <p>
              Each interval counts once. Three consecutive flags must be active
              at a sampled point in the interval, before alert cooldowns. An
              ongoing signal can span intervals. Partial coverage, interruptions
              and gaps over half a second leave intervals unscored. Verify
              defects separately.
            </p>
          </>
        ))}
    </div>
  );
}
