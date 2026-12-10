// Space Lab audio: plays one space sound with big, simple effects a kid can
// switch on and off: slow, fast, echo, underwater, robot, backwards.

import { resumeOnReturn, setPlaybackAudioSession } from "@/lib/therapy/ios";
import { loadSpace } from "./sounds";

export type Fx = "slow" | "fast" | "echo" | "underwater" | "robot" | "backwards";

export class SpaceEngine {
  ctx: AudioContext | null = null;
  analyser: AnalyserNode | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private robotGain: GainNode | null = null;
  private robotOsc: OscillatorNode | null = null;
  private echoSend: GainNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  fx = new Set<Fx>();
  current: string | null = null;
  buffer: AudioBuffer | null = null;
  startedAt = 0;
  volume = 0.85;
  onEnd: (() => void) | null = null;

  ensure() {
    if (this.ctx) return this.ctx;
    setPlaybackAudioSession();
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = (this.ctx = new AC());
    resumeOnReturn(() => this.ctx);
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 1024;
    this.filter = c.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 20000;
    // robot: amplitude ring modulation
    this.robotGain = c.createGain();
    this.robotOsc = c.createOscillator();
    this.robotOsc.frequency.value = 38;
    const depth = c.createGain();
    depth.gain.value = 0;
    this.robotOsc.connect(depth).connect(this.robotGain.gain);
    this.robotOsc.start();
    (this.robotGain as GainNode & { depth?: GainNode }).depth = depth;
    // echo
    const delay = c.createDelay(1);
    delay.delayTime.value = 0.32;
    const fb = c.createGain();
    fb.gain.value = 0.45;
    this.echoSend = c.createGain();
    this.echoSend.gain.value = 0;
    this.filter.connect(this.robotGain).connect(this.master);
    this.robotGain.connect(this.echoSend).connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(this.master);
    this.master.connect(this.analyser).connect(c.destination);
    return c;
  }

  async play(id: string) {
    const c = this.ensure();
    void c.resume();
    this.stopSource();
    this.current = id;
    const buf = await loadSpace(c, id);
    if (this.current !== id) return;
    this.buffer = buf;
    this.start();
  }

  private start() {
    const c = this.ctx!;
    if (!this.buffer) return;
    let buf = this.buffer;
    if (this.fx.has("backwards")) {
      const rev = c.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
      for (let ch = 0; ch < buf.numberOfChannels; ch++) rev.getChannelData(ch).set(Float32Array.from(buf.getChannelData(ch)).reverse());
      buf = rev;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = this.rate();
    src.connect(this.filter!);
    src.onended = () => {
      if (this.src === src) {
        this.src = null;
        this.onEnd?.();
      }
    };
    src.start();
    this.startedAt = c.currentTime;
    this.src = src;
  }

  private stopSource() {
    const s = this.src;
    this.src = null;
    try {
      s?.stop();
    } catch {}
  }

  stop() {
    this.stopSource();
    this.current = null;
  }

  get playing() {
    return this.src !== null;
  }

  rate() {
    return (this.fx.has("slow") ? 0.6 : 1) * (this.fx.has("fast") ? 1.6 : 1) * this.boost;
  }
  boost = 1;
  setBoost(b: number) {
    this.boost = b;
    if (this.src && this.ctx) this.src.playbackRate.setTargetAtTime(this.rate(), this.ctx.currentTime, 0.08);
  }

  toggle(f: Fx) {
    if (this.fx.has(f)) this.fx.delete(f);
    else {
      this.fx.add(f);
      if (f === "slow") this.fx.delete("fast");
      if (f === "fast") this.fx.delete("slow");
    }
    this.apply(f === "backwards");
    return this.fx.has(f);
  }

  private apply(restart: boolean) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.filter!.frequency.setTargetAtTime(this.fx.has("underwater") ? 500 : 20000, t, 0.05);
    (this.robotGain as GainNode & { depth?: GainNode }).depth!.gain.setTargetAtTime(this.fx.has("robot") ? 1 : 0, t, 0.05);
    this.robotGain!.gain.setTargetAtTime(this.fx.has("robot") ? 0 : 1, t, 0.05);
    this.echoSend!.gain.setTargetAtTime(this.fx.has("echo") ? 0.6 : 0, t, 0.05);
    if (this.src) this.src.playbackRate.setTargetAtTime(this.rate(), t, 0.05);
    if (restart && this.src) {
      this.stopSource();
      this.start();
    }
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /** How far through the sound we are, 0..1 (follows speed changes approximately). */
  progress() {
    if (!this.src || !this.buffer || !this.ctx) return 0;
    const dur = this.buffer.duration;
    return Math.min(1, ((this.ctx.currentTime - this.startedAt) * this.rate()) / dur);
  }

  dispose() {
    this.stop();
    this.robotOsc?.stop();
    void this.ctx?.close();
  }
}
