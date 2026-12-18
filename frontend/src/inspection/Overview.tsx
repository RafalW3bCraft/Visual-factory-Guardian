import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Camera,
  Cctv,
  Film,
  ShieldCheck,
  ClipboardList,
} from "lucide-react";
import Nav from "./Nav";
import { identity, guardSession, request, type Member } from "./work";
type Reading = {
  id: number;
  created: string;
  source: string;
  signal: string;
  delivery: string;
};
const sources = [
  ["file", "Recording", "Choose an MP4, WebM or MOV file", Film],
  ["camera", "Device camera", "Use a built-in or USB camera", Camera],
  ["gateway", "Network CCTV", "Connect a secure HTTPS feed", Cctv],
] as const;
export default function Overview() {
  const [me, setMe] = useState<Member | null>();
  const [rows, setRows] = useState<Reading[]>([]);
  const [error, setError] = useState(false);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    setError(false);
    setRows([]);
    setMe(undefined);
    async function load() {
      try {
        const member = await identity();
        if (!live) return;
        const history = member
          ? await request<Reading[]>("events", undefined, member.id)
          : [];
        if (live) {
          setRows(history);
          setMe(member);
        }
      } catch {
        if (live) setError(true);
      }
    }
    void load();
    const retry = () => refresh((n) => n + 1);
    window.addEventListener("online", retry);
    return () => {
      live = false;
      window.removeEventListener("online", retry);
    };
  }, [revision]);
  useEffect(
    () =>
      guardSession(me ?? null, () => {
        setMe(null);
        setRows([]);
      }),
    [me],
  );
  return (
    <div className="desk overview">
      <Nav member={me} />
      <main>
        <section className="overview-banner">
          <small>VISUAL INSPECTION</small>
          <h1>Start an inspection</h1>
          <p>
            Choose a source to check visibility, track movement and flag changes
            for review.{" "}
            <a href="/inspect#assistant">Open Venturo Assistant ↗</a>
          </p>
          <span>
            <ShieldCheck size={18} /> Video stays on this device unless you
            share a frame.
          </span>
        </section>
        <div className="sources">
          {sources.map(([id, label, detail, Icon]) => (
            <a key={id} aria-label={label} href={"/inspect?source=" + id}>
              <Icon size={26} />
              <ArrowUpRight size={23} />
              <h2>{label}</h2>
              <p>{detail}</p>
            </a>
          ))}
        </div>
        <section className="overview-history">
          <h2>
            <ClipboardList size={22} />
            Recent observations
          </h2>
          {error ? (
            <div role="alert">
              History is unavailable. You can still inspect local recordings.{" "}
              <button onClick={() => refresh((n) => n + 1)}>Retry</button>
            </div>
          ) : me === undefined ? (
            <p role="status">Checking your session…</p>
          ) : !me ? (
            <div>
              <p>
                Sign in to save readings, manage alerts and try NVIDIA with
                daily credits. Request extras from your workspace. No
                subscription.
              </p>
              <a href="/account">Open workspace ↗</a>
            </div>
          ) : (
            <>
              {rows.length ? (
                <>
                  <p>
                    {rows.length} saved ·{" "}
                    {rows.filter((r) => r.signal !== "within threshold").length}{" "}
                    flagged · Up to 100 recent readings
                  </p>
                  {rows.slice(0, 5).map((r) => (
                    <article key={r.id}>
                      <strong>{r.signal}</strong>
                      <span>{sources.find((s) => s[0] === r.source)?.[1]}</span>
                      <time dateTime={r.created}>
                        {new Date(r.created).toLocaleString()}
                      </time>
                      <span>Notification · {r.delivery}</span>
                    </article>
                  ))}
                </>
              ) : (
                <p>
                  No observations yet. Open a source and choose Save observation
                  to record your first reading.
                </p>
              )}
              <a href="/account">Manage history and alerts ↗</a>
            </>
          )}
        </section>
        <p>
          Review flags against the original footage. Lighting and motion alone
          cannot establish a product defect.
        </p>
      </main>
    </div>
  );
}
