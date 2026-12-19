import { Credits, CreditQueue } from "./Credits";
import Nav from "./Nav";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  Camera,
  Cctv,
  Film,
  ArrowUpRight,
  Download,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import {
  announceSession,
  guardSession,
  download,
  identity,
  request,
  type Member,
} from "./work";

type Session = { created: string; expires: string; current_session: boolean };
type Observation = {
  id: number;
  created: string;
  detail: string;
  delivery: string;
  source: string;
  signal: string;
};
type User = Member & { enabled: boolean };
type Audit = { created: string; actor: number; target: number; action: string };
const date = (s: string) => new Date(s).toLocaleString();
const isAdmin = location.pathname === "/admin";
// Only restore known app destinations. Never navigate to an arbitrary URL.
function destination(role: Member["role"]) {
  const params = new URLSearchParams(location.search);
  const next = params.get("next");
  if (next === "dashboard") return "/dashboard";
  if (next === "admin") return role === "admin" ? "/admin" : "/account";
  if (next !== "inspect") return null;
  const source = params.get("source");
  const query =
    source && ["file", "camera", "gateway"].includes(source)
      ? "?source=" + source
      : "";
  return (
    "/inspect" + query + (location.hash === "#assistant" ? "#assistant" : "")
  );
}

export default function Account() {
  const [user, setUser] = useState<Member | null>(),
    [creating, create] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, say] = useState(""),
    [error, fail] = useState(""),
    [code, setCode] = useState("");
  const [sessions, setSessions] = useState<Session[]>([]),
    [events, setEvents] = useState<Observation[]>([]),
    [users, setUsers] = useState<User[]>([]),
    [audit, setAudit] = useState<Audit[]>([]);
  const revision = useRef(0);
  async function reload() {
    const rev = ++revision.current;
    const me = await identity();
    if (rev !== revision.current) return;
    if (!me) {
      setUser(null);
      setEvents([]);
      setSessions([]);
      setUsers([]);
      setAudit([]);
      return;
    }
    const target = !isAdmin && destination(me.role);
    if (target) {
      location.replace(target);
      return;
    }
    if (isAdmin && me.role === "admin") {
      const [members, changes] = await Promise.all([
        request<User[]>("users", undefined, me.id),
        request<Audit[]>("audit", undefined, me.id),
      ]);
      if (rev !== revision.current) return;
      setUsers(members);
      setAudit(changes);
    } else {
      const [active, history] = await Promise.all([
        request<Session[]>("sessions", undefined, me.id),
        request<Observation[]>("events", undefined, me.id),
      ]);
      if (rev !== revision.current) return;
      setSessions(active);
      setEvents(history);
    }
    setUser(me);
  }
  useEffect(() => {
    document.title =
      (isAdmin ? "Administration" : "Workspace") + " · Venturo Tech";
    const check = () =>
      reload().catch((e) => {
        setUser(null);
        fail(e.message || "Workspace unavailable. Reconnect and reload.");
      });
    check();
    window.addEventListener("pageshow", check);
    return () => {
      revision.current++;
      window.removeEventListener("pageshow", check);
    };
  }, []);
  useEffect(() => {
    if (user === undefined) return;
    return guardSession(user, () => setUser(null));
  }, [user]);
  async function act(path: string, body: unknown = {}, message = "") {
    revision.current++;
    setBusy(true);
    fail("");
    say("");
    try {
      await request(path, body, user?.id);
      if (["login", "register", "logout", "password"].includes(path))
        announceSession();
      if (path === "logout") {
        location.replace("/account");
        return;
      }
      await reload();
      say(message);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function retry() {
    fail("");
    reload().catch((e) => {
      setUser(null);
      fail(e.message || "Workspace unavailable. Reconnect and reload.");
    });
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    act(creating ? "register" : "login", Object.fromEntries(data.entries()));
  }
  const summary = events
    .map(
      (v) =>
        date(v.created) +
        " · " +
        v.source +
        "\n" +
        v.detail +
        "\nNotification: " +
        v.delivery,
    )
    .join("\n\n");
  return (
    <div className="desk workspace">
      <Nav member={user}>
        {user && (
          <button disabled={busy} onClick={() => act("logout")}>
            <LogOut size={16} /> Sign out
          </button>
        )}
      </Nav>
      <main>
        {error && (
          <p className="vt-msg" role="alert">
            {error}{" "}
            {user === null && (
              <button type="button" onClick={retry} disabled={busy}>
                Retry
              </button>
            )}
          </p>
        )}
        {notice && (
          <p className="vt-msg" role="status">
            {notice}
          </p>
        )}
        {user === undefined ? (
          <p>Checking session…</p>
        ) : !user ? (
          <div className="vt-auth">
            <div className="vt-photo">
              <small>VENTURO TECH / FIELD OPERATIONS</small>
              <h1>
                Pick up where the
                <br />
                last shift left off.
              </h1>
              <p>
                Get daily NVIDIA trial credits, save observations and request
                extra time. No card or subscription.
              </p>
            </div>
            <form onSubmit={submit}>
              <small>{isAdmin ? "ADMINISTRATION" : "PERSONAL WORKSPACE"}</small>
              <h2>{creating ? "Create an account" : "Sign in"}</h2>
              <label>
                Email address
                <input
                  required
                  autoComplete="username"
                  name="email"
                  type="email"
                  maxLength={254}
                />
              </label>
              <label>
                Password
                <input
                  required
                  minLength={15}
                  maxLength={128}
                  name="password"
                  type="password"
                  autoComplete={creating ? "new-password" : "current-password"}
                />
              </label>
              <p>Use 15 to 128 characters. Sessions expire after 12 hours.</p>
              <button className="dg-primary" disabled={busy}>
                {busy ? "Please wait…" : creating ? "Register" : "Sign in"}{" "}
                <ArrowUpRight size={18} />
              </button>
              {!isAdmin && (
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => {
                    create(!creating);
                    fail("");
                  }}
                >
                  {creating ? "Use an existing account" : "Create account"}
                </button>
              )}
              <p>
                Sign in or create an account to use the inspection desk and
                assistant.
              </p>
            </form>
          </div>
        ) : (
          <>
            <div className="dg-title">
              <div>
                <small>
                  {user.role.toUpperCase()} / {user.email}
                </small>
                <h1>{isAdmin ? "Access management" : "My workspace"}</h1>
              </div>
              <span>
                <ShieldCheck size={18} />
                Signed in
              </span>
            </div>
            {isAdmin ? (
              user.role !== "admin" ? (
                <p>
                  Administrator access required.{" "}
                  <a href="/account">Return to your workspace</a>
                </p>
              ) : (
                <>
                  <CreditQueue user={user} onDecision={reload} />
                  <section className="dg-audit">
                    <h2>Team members</h2>
                    <p>
                      Viewers can try NVIDIA with credits and save measurements.
                      Operators can also request cloud analysis and voice. Every
                      access change ends that member’s sessions.
                    </p>
                    {!users.length && <p>No registered members yet.</p>}
                    {users.map((m) => (
                      <div className="vt-row" key={m.id}>
                        <div>
                          <strong>{m.email}</strong>
                          <p>
                            #{m.id} · {m.verified ? "Verified" : "Unverified"} ·{" "}
                            {m.enabled ? "Active" : "Suspended"}
                          </p>
                        </div>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const f = new FormData(e.currentTarget);
                            act(
                              "users/" + m.id,
                              {
                                role: f.get("role"),
                                enabled: f.get("enabled") === "yes",
                              },
                              "Updated access for " + m.email,
                            );
                          }}
                        >
                          <select
                            aria-label={"Role for " + m.email}
                            name="role"
                            defaultValue={m.role}
                          >
                            <option value="operator">Operator</option>
                            <option value="viewer">Viewer</option>
                          </select>
                          <select
                            aria-label={"Status for " + m.email}
                            name="enabled"
                            defaultValue={m.enabled ? "yes" : "no"}
                          >
                            <option value="yes">Active</option>
                            <option value="no">Suspended</option>
                          </select>
                          <button disabled={busy}>Apply access</button>
                        </form>
                      </div>
                    ))}
                  </section>
                  <section className="dg-audit">
                    <h2>Access history</h2>
                    {audit.length ? (
                      audit.map((a, i) => (
                        <p key={i}>
                          {date(a.created)} · Admin #{a.actor} · member #
                          {a.target} · {a.action}
                        </p>
                      ))
                    ) : (
                      <p>No changes yet.</p>
                    )}
                  </section>
                </>
              )
            ) : (
              <>
                <div className="vt-sources">
                  {(
                    [
                      ["file", "Recording", "Open a video file", Film],
                      [
                        "camera",
                        "Device camera",
                        "Connect a USB or built-in camera",
                        Camera,
                      ],
                      [
                        "gateway",
                        "Network CCTV",
                        "Set up an HTTPS gateway",
                        Cctv,
                      ],
                    ] as const
                  ).map(([id, title, text, Icon]) => (
                    <a key={id} href={"/inspect?source=" + id}>
                      <Icon size={25} />
                      <ArrowUpRight size={22} />
                      <h2>{title}</h2>
                      <p>{text}</p>
                    </a>
                  ))}
                </div>
                {user.role === "viewer" && (
                  <Credits key={user.id} user={user} />
                )}
                <div className="vt-layout">
                  <section className="dg-audit">
                    <small>PERSONAL HISTORY / LAST 100</small>
                    <h2>Observations</h2>
                    {events.length ? (
                      <>
                        <p>
                          {events.length} saved ·{" "}
                          {
                            events.filter(
                              (e) => e.signal !== "within threshold",
                            ).length
                          }{" "}
                          flagged for review
                        </p>
                        <button
                          onClick={() =>
                            download(
                              "Venturo Tech | Inspection history\nLocal signals require human review.\n\n" +
                                summary,
                              "venturo-history.txt",
                            )
                          }
                        >
                          <Download size={16} />
                          Download history
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                "Permanently delete your saved observations? Download your history first if you need a copy.",
                              )
                            )
                              act(
                                "events/clear",
                                {},
                                "Saved observations deleted.",
                              );
                          }}
                        >
                          Clear history
                        </button>
                        {events.map((e) => (
                          <article key={e.id}>
                            <small>
                              {date(e.created)} · {e.source}
                            </small>
                            <p>{e.detail}</p>
                            <strong>Notification · {e.delivery}</strong>
                          </article>
                        ))}
                      </>
                    ) : (
                      <>
                        <p>
                          Open a source and select Save observation in the
                          inspection desk. Your last 100 readings appear here.
                          Images and camera addresses stay out of this history.
                        </p>
                        <a href="/inspect">Open inspection desk</a>
                      </>
                    )}
                  </section>
                  <div>
                    <section className="dg-audit">
                      <h2>Email alerts</h2>
                      {!user.mail ? (
                        <p>
                          Email delivery needs a verified sender. Dashboard
                          alerts are available.
                        </p>
                      ) : user.verified ? (
                        <>
                          <p>
                            {user.email} ·{" "}
                            {user.alerts ? "Alerts enabled" : "Alerts off"}. At
                            most one message every five minutes for flagged
                            observations you save or monitor.
                          </p>
                          <button
                            disabled={busy}
                            onClick={() =>
                              act("preferences", { alerts: !user.alerts })
                            }
                          >
                            {user.alerts ? "Disable email" : "Enable email"}
                          </button>
                        </>
                      ) : (
                        <>
                          <p>Verify {user.email} before enabling alerts.</p>
                          <button
                            disabled={busy}
                            onClick={() =>
                              act(
                                "verify-request",
                                {},
                                "Check your inbox for a verification code.",
                              )
                            }
                          >
                            Send verification code
                          </button>
                          <label>
                            Verification code
                            <input
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              value={code}
                              maxLength={8}
                              onChange={(e) => setCode(e.target.value)}
                            />
                          </label>
                          <button
                            disabled={busy || code.length !== 8}
                            onClick={() => act("verify", { code })}
                          >
                            Verify email
                          </button>
                        </>
                      )}
                    </section>
                    <section className="dg-audit">
                      <h2>Sessions</h2>
                      {sessions.map((s) => (
                        <p key={s.created}>
                          {s.current_session ? "This session" : "Other session"}{" "}
                          · expires {date(s.expires)}
                        </p>
                      ))}
                      <button
                        disabled={busy || sessions.length < 2}
                        onClick={() => act("end-others")}
                      >
                        Sign out other sessions
                      </button>
                    </section>
                    {user.role !== "admin" && (
                      <section className="dg-audit">
                        <h2>Change password</h2>
                        <p>
                          Use 15 to 128 characters. All other sessions will end.
                        </p>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const form = e.currentTarget;
                            const data = new FormData(form);
                            if (
                              data.get("replacement") !== data.get("confirm")
                            ) {
                              fail("The new passwords must match.");
                              return;
                            }
                            act(
                              "password",
                              {
                                current: data.get("current"),
                                replacement: data.get("replacement"),
                              },
                              "Password changed. Other sessions ended.",
                            );
                            form.reset();
                          }}
                        >
                          <label>
                            Current password
                            <input
                              type="password"
                              autoComplete="current-password"
                              name="current"
                              required
                              minLength={15}
                              maxLength={128}
                            />
                          </label>
                          <label>
                            New password
                            <input
                              type="password"
                              autoComplete="new-password"
                              name="replacement"
                              required
                              minLength={15}
                              maxLength={128}
                            />
                          </label>
                          <label>
                            Repeat password
                            <input
                              type="password"
                              autoComplete="new-password"
                              name="confirm"
                              required
                              minLength={15}
                              maxLength={128}
                            />
                          </label>
                          <button disabled={busy}>Update password</button>
                        </form>
                      </section>
                    )}
                    <section className="dg-audit">
                      <h2>Connected services</h2>
                      <p>
                        NVIDIA NIM · {user.nim ? "Key configured" : "Offline"}
                        <br />
                        AssemblyAI ·{" "}
                        {user.voice
                          ? "Key configured"
                          : "Built-in speech available"}
                      </p>
                      {user.role === "viewer" && (
                        <p>
                          Ask an administrator for operator access to use cloud
                          AI.
                        </p>
                      )}
                    </section>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
