import { useRef, useState, useEffect } from "react";
import { Mic, Square } from "lucide-react";
import processor from "./pcm.js?worker&url";
import { request } from "./work";
export function Dictate({
  id,
  fill,
}: {
  id: number;
  fill: (value: string) => void;
}) {
  const cancel = useRef<null | (() => void)>(null);
  const [state, set] = useState(""),
    [active, toggle] = useState(false);
  useEffect(() => {
    const stop = () => cancel.current?.();
    window.addEventListener("pagehide", stop);
    return () => {
      stop();
      window.removeEventListener("pagehide", stop);
    };
  }, []);
  async function begin() {
    if (cancel.current) {
      cancel.current();
      return;
    }
    if (
      !confirm(
        "Share up to 20 seconds of microphone audio with AssemblyAI for transcription? Review the draft before sending.",
      )
    )
      return;
    let mic: MediaStream | undefined,
      ctx: AudioContext | undefined,
      socket: WebSocket | undefined,
      finished = false;
    let transcript = "";
    const end = (message = "") => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cancel.current = null;
      mic?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
      if (socket?.readyState === 1)
        socket.send(JSON.stringify({ type: "Terminate" }));
      socket?.close();
      toggle(false);
      set(
        message ||
          (transcript
            ? "Check the transcript before sending."
            : "No speech received. Type or retry."),
      );
    };
    const timer = setTimeout(() => end(), 20000);
    cancel.current = () => end();
    toggle(true);
    set("Connecting microphone…");
    try {
      ctx = new AudioContext({ sampleRate: 16000 });
      await ctx.resume();
      if (finished) return;
      mic = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1 },
        video: false,
      });
      if (finished) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      await ctx.audioWorklet.addModule(processor);
      if (finished) return;
      const node = new AudioWorkletNode(ctx, "venturo-pcm");
      const source = ctx.createMediaStreamSource(mic);
      const { token } = await request<{ token: string }>("dictation", {}, id);
      if (finished) return;
      const ws = (socket = new WebSocket(
        "wss://streaming.assemblyai.com/v3/ws?sample_rate=16000&speech_model=u3-rt-pro&token=" +
          encodeURIComponent(token),
      ));
      node.port.onmessage = (e) => {
        if (!finished && ws.readyState === 1) ws.send(e.data);
      };
      ws.onmessage = (e) => {
        if (finished) return;
        try {
          const data = JSON.parse(e.data);
          if (data.type === "Begin") {
            source.connect(node);
            node.connect(ctx!.destination);
            set("Listening · stop when finished");
          }
          if (
            data.type === "Turn" &&
            typeof data.transcript === "string" &&
            data.transcript.trim()
          ) {
            transcript = data.transcript.slice(0, 600);
            fill(transcript);
            if (data.end_of_turn) end();
          }
        } catch {
          end("Could not read speech. Type instead.");
        }
      };
      ws.onerror = () => end("Speech input unavailable. Type instead.");
      ws.onclose = () => end();
    } catch {
      end("Voice unavailable. Check microphone access or type instead.");
    }
  }
  return (
    <>
      <button type="button" onClick={begin} aria-pressed={active}>
        {active ? <Square size={14} /> : <Mic size={14} />}
        {active ? "Stop dictation" : "Dictate with AssemblyAI"}
      </button>
      {state && <p role="status">{state}</p>}
    </>
  );
}
