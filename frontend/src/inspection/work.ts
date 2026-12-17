export type Member = {
  id: number;
  email: string;
  role: "admin" | "viewer" | "operator";
  alerts: boolean;
  verified: boolean;
  nim: boolean;
  mail: boolean;
  voice: boolean;
};
export async function request<T = unknown>(
  path: string,
  body?: unknown,
  subject?: number,
): Promise<T> {
  const r = await fetch("/api/work/" + path, {
    ...(body !== undefined
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(subject ? { "X-Venturo-User": String(subject) } : {}),
          },
          body: JSON.stringify(body),
        }
      : {}),
    signal: AbortSignal.timeout(38000),
  });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).detail ||
        "Workspace unavailable. Try again shortly.",
    );
  return r.json();
}
export async function identity(): Promise<Member | null> {
  const r = await fetch("/api/work/me", { cache: "no-store" });
  if (r.status === 401) return null;
  if (!r.ok)
    throw Error("Workspace unavailable. Local inspection is available.");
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
