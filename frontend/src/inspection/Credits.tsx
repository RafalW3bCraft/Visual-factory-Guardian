import { useEffect, useState, useRef, useCallback } from "react";
import { request, type Member } from "./work";
type Entry = {
  id: number;
  amount: number;
  state: "pending" | "approved" | "declined";
  created: string;
};
type Balance = {
  allowance: number;
  daily: number;
  extra: number;
  reset: string;
  reset_in: number;
  seconds: number;
  history: Entry[];
  can_request: boolean;
};
type Review = Entry & {
  email: string;
  verified: boolean;
  enabled: boolean;
  role: string;
};
type Props = {
  user: Member;
  send?: (spend: boolean) => Promise<void>;
  pending?: boolean;
};
export function Credits({ user, send, pending }: Props) {
  const [data, set] = useState<Balance>(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [amount, edit] = useState("10"),
    [seconds, tick] = useState(0);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const token = ++generation.current;
    try {
      const v = await request<Balance>("credits", undefined, user.id);
      if (token !== generation.current) return;
      set(v);
      tick(Math.ceil(v.seconds));
      fail("");
    } catch {
      if (token === generation.current) {
        set(undefined);
        fail("Could not refresh credits. Local inspection is still available.");
      }
    }
  }, [user.id]);
  useEffect(() => {
    void load();
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      generation.current++;
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);
  useEffect(() => {
    if (!data) return;
    const reset = window.setTimeout(
      () => void load(),
      Math.ceil(data.reset_in * 1000) + 100,
    );
    if (data.seconds <= 0) return () => clearTimeout(reset);
    const end = performance.now() + data.seconds * 1000;
    const timer = window.setInterval(() => {
      const remaining = Math.ceil((end - performance.now()) / 1000);
      tick(Math.max(0, remaining));
      if (remaining <= 0) {
        clearInterval(timer);
        void load();
      }
    }, 1000);
    return () => {
      clearTimeout(reset);
      clearInterval(timer);
    };
  }, [data, load]);
  async function submit() {
    lock(true);
    try {
      await request("credits/requests", { amount: Number(amount) }, user.id);
      await load();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const active = seconds > 0;
  const available = !!data && (active || data.daily + data.extra > 0);
  return (
    <section className="vt-credit" aria-label="AI trial credits">
      <div className="credit-line">
        <strong>AI trial credits</strong>
        <button
          className="credit-refresh"
          onClick={() => void load()}
          disabled={busy || pending}
        >
          Refresh credits
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Checking your balance…</p>}
      {data && (
        <>
          <div className="credit-totals">
            <div>
              <b>
                {data.daily} / {data.allowance}
              </b>{" "}
              daily
            </div>
            <div>
              <b>{data.extra}</b> extra
            </div>
            {active && (
              <div>
                <b>{seconds}s</b> left
              </div>
            )}
          </div>
          <details open={send ? undefined : true}>
            <summary>How credits work</summary>{" "}
            <p>
              One credit opens 60 seconds after your first successful NVIDIA
              reply. Up to three requests per minute. Follow-ups during the
              countdown use no extra credit. Local tools are free.
            </p>
            <p>
              Daily credits refill at 00:00 UTC (
              {new Date(data.reset).toLocaleString()}). Unused daily credits
              expire. Approved extras carry over and are used last.
            </p>
          </details>{" "}
          {!available && (
            <p role="status">
              No credits left. Request more below or wait for the refill.
            </p>
          )}
          {!user.nim ? (
            <p>NVIDIA is unavailable. Your balance is unchanged.</p>
          ) : send ? (
            <button
              className="dg-primary"
              disabled={pending || busy || !available}
              onClick={async () => {
                lock(true);
                try {
                  await send(!active);
                  await load();
                } finally {
                  lock(false);
                }
              }}
            >
              {pending
                ? "Reviewing…"
                : active
                  ? "Ask NVIDIA · active minute"
                  : "Ask NVIDIA · use 1 credit"}
            </button>
          ) : (
            <a href="/inspect#assistant">Open AI assistant ↗</a>
          )}
          {data.history.length > 0 && (
            <p role="status">
              Latest request · {data.history[0].amount} credits ·{" "}
              {data.history[0].state}
            </p>
          )}
          {data.can_request ? (
            <details>
              <summary>Request extra credits</summary>
              <p>
                One request per UTC day. An admin reviews each request. There is
                no payment or subscription.
              </p>
              <div className="credit-line">
                <label>
                  Credits requested (1–60)
                  <input
                    type="number"
                    min={1}
                    max={60}
                    step={1}
                    required
                    value={amount}
                    onChange={(e) => edit(e.target.value)}
                  />
                </label>
                <button
                  disabled={
                    busy ||
                    pending ||
                    !Number.isInteger(Number(amount)) ||
                    Number(amount) < 1 ||
                    Number(amount) > 60
                  }
                  onClick={submit}
                >
                  Send request
                </button>
              </div>
            </details>
          ) : (
            <p>
              {data.history[0]?.state === "pending"
                ? "Awaiting admin review. Refresh to check the result."
                : "You can request more after the daily refill."}
            </p>
          )}
          {!send && data.history.length > 1 && (
            <details>
              <summary>Recent requests</summary>
              {data.history.map((r) => (
                <p key={r.id}>
                  {new Date(r.created).toLocaleDateString()} · {r.amount}{" "}
                  credits · {r.state}
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  );
}
export function CreditQueue({
  user,
  onDecision,
}: {
  user: Member;
  onDecision: () => Promise<void>;
}) {
  const [rows, set] = useState<Review[]>(),
    [message, say] = useState(""),
    [busy, lock] = useState(false);
  const refresh = useCallback(async () => {
    try {
      set(await request<Review[]>("credits/requests", undefined, user.id));
    } catch {
      say("Credit requests unavailable. Refresh to try again.");
    }
  }, [user.id]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  async function decide(r: Review, state: "approved" | "declined") {
    if (
      !window.confirm(
        (state === "approved" ? "Approve " : "Decline ") +
          r.amount +
          " credits for " +
          r.email +
          "?",
      )
    )
      return;
    lock(true);
    try {
      await request("credits/requests/" + r.id, { state }, user.id);
      say("Request #" + r.id + " " + state + ".");
      await refresh();
      await onDecision().catch(() =>
        say("Decision recorded. Reload for the latest audit history."),
      );
    } catch (e) {
      say((e as Error).message);
      await refresh();
    } finally {
      lock(false);
    }
  }
  return (
    <section className="vt-credit">
      <div className="credit-line">
        <h2>Credit requests</h2>
        <button
          disabled={busy}
          onClick={() => {
            say("");
            void refresh();
          }}
        >
          Refresh requests
        </button>
      </div>
      <p>
        Approve extra NVIDIA minutes without changing roles. Confirm who owns an
        unverified address first.
      </p>
      {message && <p role="status">{message}</p>}
      {rows?.length === 0 && <p>No pending credit requests.</p>}
      {rows?.map((r) => (
        <div key={r.id} className="credit-line credit-item">
          <div>
            <strong>
              {r.email} · {r.amount} credits
            </strong>
            <p>
              #{r.id} · {new Date(r.created).toLocaleString()} ·{" "}
              {r.verified ? "Verified" : "Unverified"} ·{" "}
              {r.enabled ? r.role : "Suspended"}
            </p>
          </div>
          <div className="vt-controls">
            <button
              className="dg-primary"
              disabled={busy || !r.enabled || r.role !== "viewer"}
              onClick={() => void decide(r, "approved")}
            >
              Approve
            </button>
            <button disabled={busy} onClick={() => void decide(r, "declined")}>
              Decline
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
