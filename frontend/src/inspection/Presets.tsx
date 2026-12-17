import { useState, useEffect } from "react";
import { request } from "./work";
import type { Zone, Kind } from "./signals";

export type Settings = {
  source: Exclude<Kind, "sample">;
  zone: Zone;
  threshold: number;
};
type Preset = Settings & { id: number; name: string };
const names = {
  gateway: "Network CCTV",
  camera: "Device camera",
  file: "Recording",
};
export default function Presets({
  uid,
  current,
  apply,
  running,
}: {
  uid: number;
  current: Settings;
  apply: (item: Settings) => void;
  running: boolean;
}) {
  const [items, setItems] = useState<Preset[]>([]),
    [name, setName] = useState(""),
    [message, tell] = useState(""),
    [busy, wait] = useState(false);
  const selected = items.find((item) => item.name === name.trim());
  const load = () =>
    request<Preset[]>("presets", undefined, uid).then(setItems);
  useEffect(() => {
    load().catch((e) => tell(e.message));
  }, [uid]);
  async function store(remove = false) {
    if (
      remove &&
      (!selected || !confirm("Delete this preset from your account?"))
    )
      return;
    wait(true);
    tell("");
    try {
      await request(
        remove ? "presets/" + selected!.id + "/remove" : "presets",
        remove ? {} : { ...current, name: name.trim() },
        uid,
      );
      await load();
      if (remove) setName("");
      tell(remove ? "Preset deleted." : "Preset saved.");
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="vt-presets">
      <small>MY SOURCE PRESETS · {items.length}/12</small>
      <p>
        Remember the input type, area and threshold. Reconnect the device or
        enter its address each time.
      </p>
      {items.length > 0 && (
        <label>
          Saved presets
          <select
            value={selected?.id ?? ""}
            onChange={(e) => {
              setName(
                items.find((item) => item.id === Number(e.target.value))
                  ?.name ?? "",
              );
              tell("");
            }}
          >
            <option value="">New preset</option>
            {items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {names[p.source]} · {p.threshold}%
              </option>
            ))}
          </select>
        </label>
      )}
      {selected && (
        <>
          <p>
            {names[selected.source]} ·{" "}
            {selected.zone === "full" ? "Full frame" : "Centre 50%"} ·{" "}
            {selected.threshold}%
            {running ? " · Disconnect before applying." : ""}
          </p>
          <div className="vt-controls">
            <button
              disabled={running || busy}
              onClick={() => {
                apply(selected);
                tell("Settings applied. Connect your source when ready.");
              }}
            >
              Apply preset
            </button>
            <button disabled={busy} onClick={() => store(true)}>
              Delete preset
            </button>
          </div>
        </>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          store();
        }}
      >
        <label>
          Preset name
          <input
            required
            maxLength={32}
            pattern="[A-Za-z0-9][A-Za-z0-9 _\-]{0,31}"
            title="Use letters, numbers, spaces, underscores or hyphens"
            placeholder="Line 2 · use a non-sensitive label"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              tell("");
            }}
          />
        </label>
        <button disabled={busy || !name.trim()}>
          {selected ? "Update preset" : "Save preset"}
        </button>
      </form>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
