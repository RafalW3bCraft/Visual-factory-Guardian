// 100 ms packets of mono PCM16 for a user-started dictation session.
class Pcm extends AudioWorkletProcessor {
  buffer = new Int16Array(1600);
  index = 0;
  process(inputs) {
    for (const sample of inputs[0]?.[0] ?? []) {
      this.buffer[this.index++] = Math.max(-1, Math.min(1, sample)) * 32767;
      if (this.index === this.buffer.length) {
        this.port.postMessage(this.buffer.buffer);
        this.index = 0;
      }
    }
    return true;
  }
}
registerProcessor("venturo-pcm", Pcm);
