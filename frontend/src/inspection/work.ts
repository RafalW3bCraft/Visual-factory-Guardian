export type Member = {
  id: number;
  email: string;
  role: "admin" | "viewer" | "operator";
  alerts: boolean;
  verified: boolean;
  nim: boolean;
  mail: boolean;
  voice: boolean;
  dictation?: boolean;
};
export async function request<T = unknown>(
  path: string,
  body?: unknown,
  subject?: number,
): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api/work/" + path, {
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(subject ? { "X-Venturo-User": String(subject) } : {}),
      },
      ...(body !== undefined
        ? {
            method: "POST",
            body: JSON.stringify(body),
          }
        : {}),
      signal: AbortSignal.timeout(38000),
    });
  } catch (e) {
    throw Error(
      e instanceof DOMException && e.name === "TimeoutError"
        ? "The workspace did not respond. Try again shortly."
        : "Workspace unavailable. Check your connection and try again.",
    );
  }
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).detail ||
        "Workspace unavailable. Try again shortly.",
    );
  return r.json();
}
export async function identity(): Promise<Member | null> {
  let r: Response;
  try {
    r = await fetch("/api/work/session", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw Error("Workspace unavailable. Check your connection and try again.");
  }
  if (r.status === 401) return null;
  if (!r.ok) throw Error("Workspace unavailable. Try again shortly.");
  return r.json();
}
export function download(text: string, name: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.download = name;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// No identity or session token is broadcast. A change invalidates the old view.
// One channel instance per document prevents this tab from responding to its own change.
const channel = window.BroadcastChannel
  ? new BroadcastChannel("venturo-session")
  : null;
export function announceSession() {
  channel?.postMessage("changed");
}
export function guardSession(member: Member | null, close: () => void) {
  let active = true;
  function expire() {
    if (!active) return;
    active = false;
    close();
    location.replace(location.pathname + location.search);
  }
  async function check() {
    if (!member) return;
    try {
      const me = await identity();
      if (me?.id !== member.id || me.role !== member.role) expire();
    } catch {
      // A network interruption cannot authorize continued monitoring.
      expire();
    }
  }
  channel?.addEventListener("message", expire);
  const timer = member ? window.setInterval(check, 30000) : undefined;
  window.addEventListener("focus", check);
  window.addEventListener("pageshow", check);
  return () => {
    active = false;
    channel?.removeEventListener("message", expire);
    window.clearInterval(timer);
    window.removeEventListener("focus", check);
    window.removeEventListener("pageshow", check);
  };
}
