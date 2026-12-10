"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { startGlitter } from "@/lib/space/glitter";
import { resumeOnReturn, setPlaybackAudioSession, useWakeLock } from "@/lib/therapy/ios";

// Wave Wheel: a synthesizer learning wheel with tactile (braille) labels.
// Drag or tap the outer ring to pick a waveform, the inner ring to pick a
// modulator; turn the centre knob for pitch; the fader sets the effect depth.
// Tap the knob to hear it. Memory and Guess turn the wheel into games.

type WaveId = "sine" | "triangle" | "square" | "sawtooth" | "noise" | "pulse";
type ModId = "pitch" | "volume" | "echo" | "distortion" | "pan";

// clockwise from the top pointer; braille dots spell each wave's first letter
const WAVES: { id: WaveId; name: string; color: string; braille: number[]; sounds: string }[] = [
  { id: "sine", name: "Sine", color: "#7fd6ff", braille: [2, 3, 4], sounds: "Smooth and pure, like a flute or a whistle" },
  { id: "triangle", name: "Triangle", color: "#7ee08a", braille: [2, 3, 4, 5], sounds: "Soft and hollow, like an ocarina" },
  { id: "square", name: "Square", color: "#ffa06a", braille: [1, 2, 3, 4, 5], sounds: "Chunky and beepy, like an old video game" },
  { id: "sawtooth", name: "Sawtooth", color: "#d58cff", braille: [2, 4, 5, 6], sounds: "Bright and buzzy, like a trumpet or a synth lead" },
  { id: "noise", name: "Noise", color: "#ff7eb6", braille: [1, 3, 4, 5], sounds: "No pitch at all: wind, waves and shhh" },
  { id: "pulse", name: "Pulse", color: "#ffd666", braille: [1, 2, 3, 4], sounds: "Thin and nasal, like a tiny robot singing" },
];
const MODS: { id: ModId; name: string[]; color: string; does: string }[] = [
  { id: "pitch", name: ["Pitch", "LFO"], color: "#5ad2c8", does: "wobbles the pitch up and down (vibrato)" },
  { id: "volume", name: ["Volume", "LFO"], color: "#7ee08a", does: "pulses the volume (tremolo)" },
  { id: "echo", name: ["Delay /", "Echo"], color: "#8d94ff", does: "repeats the sound like a canyon" },
  { id: "distortion", name: ["Distortion"], color: "#ff7eb6", does: "crunches the sound like a guitar amp" },
  { id: "pan", name: ["Auto", "Pan"], color: "#ffd666", does: "swings the sound from ear to ear" },
];
type Mode = "learn" | "memory" | "guess";

const KNOB_MAX = 135; // degrees either way = ±12 semitones

// ---------------- sound ----------------
class WheelSynth {
  ctx: AudioContext | null = null;
  analyser: AnalyserNode | null = null;
  private voice: GainNode | null = null;
  private src: OscillatorNode | AudioBufferSourceNode | null = null;
  private noise: AudioBuffer | null = null;
  private shaper: WaveShaperNode | null = null;
  private trem: GainNode | null = null;
  private pan: StereoPannerNode | null = null;
  private echoSend: GainNode | null = null;
  private vib: GainNode | null = null;
  private tremDepth: GainNode | null = null;
  private panDepth: GainNode | null = null;
  wave: WaveId = "sine";
  mod: ModId = "pitch";
  depth = 0.5;
  knob = 0;
  on = false;

  private ensure() {
    if (this.ctx) return this.ctx;
    setPlaybackAudioSession();
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = (this.ctx = new AC());
    resumeOnReturn(() => this.ctx);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.voice = c.createGain();
    this.voice.gain.value = 0.0001;
    this.shaper = c.createWaveShaper();
    this.trem = c.createGain();
    this.pan = c.createStereoPanner();
    const out = c.createGain();
    out.gain.value = 0.6;
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 2048;
    this.voice.connect(this.shaper).connect(this.trem).connect(this.pan).connect(out);
    // echo
    const delay = c.createDelay(1);
    delay.delayTime.value = 0.28;
    const fb = c.createGain();
    fb.gain.value = 0.5;
    this.echoSend = c.createGain();
    this.echoSend.gain.value = 0;
    this.pan.connect(this.echoSend).connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(out);
    out.connect(this.analyser).connect(c.destination);
    // LFOs
    const lfo = (hz: number, target: AudioParam) => {
      const o = c.createOscillator();
      o.frequency.value = hz;
      const g = c.createGain();
      g.gain.value = 0;
      o.connect(g).connect(target);
      o.start();
      return g;
    };
    this.vib = c.createGain(); // feeds the oscillator's detune (cents)
    const vibOsc = c.createOscillator();
    vibOsc.frequency.value = 5.5;
    vibOsc.connect(this.vib);
    vibOsc.start();
    this.vib.gain.value = 0;
    this.tremDepth = lfo(6, this.trem.gain);
    this.panDepth = lfo(0.6, this.pan.pan);
    this.apply();
    return c;
  }

  private freq() {
    return 261.63 * Math.pow(2, ((this.knob / KNOB_MAX) * 12) / 12);
  }

  private makeSource() {
    const c = this.ctx!;
    try {
      this.src?.stop();
    } catch {}
    let s: OscillatorNode | AudioBufferSourceNode;
    if (this.wave === "noise") {
      const b = c.createBufferSource();
      b.buffer = this.noise;
      b.loop = true;
      s = b;
    } else {
      const o = c.createOscillator();
      if (this.wave === "pulse") {
        const n = 32, re = new Float32Array(n), im = new Float32Array(n);
        for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.15);
        o.setPeriodicWave(c.createPeriodicWave(re, im));
      } else o.type = this.wave;
      o.frequency.value = this.freq();
      this.vib!.connect(o.detune);
      s = o;
    }
    s.connect(this.voice!);
    s.start();
    this.src = s;
  }

  apply() {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime, d = this.depth, m = this.mod;
    this.vib!.gain.setTargetAtTime(m === "pitch" ? d * 80 : 0, t, 0.05);
    this.trem!.gain.setTargetAtTime(m === "volume" ? 1 - d * 0.5 : 1, t, 0.05);
    this.tremDepth!.gain.setTargetAtTime(m === "volume" ? d * 0.5 : 0, t, 0.05);
    this.panDepth!.gain.setTargetAtTime(m === "pan" ? d : 0, t, 0.05);
    this.echoSend!.gain.setTargetAtTime(m === "echo" ? d * 0.8 : 0, t, 0.05);
    if (m === "distortion" && d > 0.02) {
      const k = d * 60, n = 512, curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
      }
      this.shaper!.curve = curve;
    } else this.shaper!.curve = null;
    if (this.src instanceof OscillatorNode) this.src.frequency.setTargetAtTime(this.freq(), t, 0.03);
  }

  private level() {
    return this.wave === "square" || this.wave === "sawtooth" || this.wave === "pulse" ? 0.2 : this.wave === "noise" ? 0.25 : 0.4;
  }

  setWave(w: WaveId) {
    this.wave = w;
    if (this.on) {
      this.makeSource();
      this.voice!.gain.setTargetAtTime(this.level(), this.ctx!.currentTime, 0.02);
    }
  }

  toggle() {
    const c = this.ensure();
    void c.resume();
    this.on = !this.on;
    if (this.on) {
      this.makeSource();
      this.voice!.gain.setTargetAtTime(this.level(), c.currentTime, 0.03);
    } else {
      this.voice!.gain.setTargetAtTime(0.0001, c.currentTime, 0.05);
      const s = this.src;
      this.src = null;
      setTimeout(() => {
        try {
          s?.stop();
        } catch {}
      }, 300);
    }
    return this.on;
  }

  /** A short note of a waveform (games and taps), with the current modulator. */
  blip(w: WaveId, dur = 0.5) {
    const c = this.ensure();
    void c.resume();
    const keep = this.wave;
    this.wave = w;
    this.makeSource();
    const t = c.currentTime;
    const lvl = this.level();
    this.voice!.gain.cancelScheduledValues(t);
    this.voice!.gain.setValueAtTime(0.0001, t);
    this.voice!.gain.exponentialRampToValueAtTime(lvl, t + 0.02);
    this.voice!.gain.setValueAtTime(lvl, t + dur - 0.08);
    this.wave = keep;
    this.voice!.gain.exponentialRampToValueAtTime(this.on ? this.level() : 0.0001, t + dur);
    if (this.on) setTimeout(() => this.on && this.makeSource(), dur * 1000);
  }
}

// ---------------- geometry helpers ----------------
const polar = (r: number, deg: number) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)];
function sector(r0: number, r1: number, a0: number, a1: number) {
  const [x0, y0] = polar(r1, a0), [x1, y1] = polar(r1, a1), [x2, y2] = polar(r0, a1), [x3, y3] = polar(r0, a0);
  return `M${x0} ${y0} A${r1} ${r1} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 0 0 ${x3} ${y3} Z`;
}
function waveIcon(id: WaveId) {
  switch (id) {
    case "sine": return "M-28 0 C-20 -16 -12 -16 -6 0 S6 16 14 0 S24 -14 28 -6";
    case "triangle": return "M-28 6 L-12 -10 L4 6 L20 -10 L28 -2";
    case "square": return "M-28 8 V-8 H-8 V8 H12 V-8 H28";
    case "sawtooth": return "M-28 8 L-6 -8 V8 L16 -8 V8 L28 0";
    case "noise": return "M-28 4 L-22 -10 L-16 8 L-10 -6 L-4 10 L2 -12 L8 6 L14 -8 L20 9 L28 -4";
    case "pulse": return "M-28 8 V-8 H-20 V8 H28";
  }
}
// braille cell: dots 1-3 left column, 4-6 right column
const BRAILLE_POS: Record<number, [number, number]> = { 1: [-4, -7], 2: [-4, 0], 3: [-4, 7], 4: [4, -7], 5: [4, 0], 6: [4, 7] };
const norm = (deg: number, n: number) => ((Math.round(-deg / (360 / n)) % n) + n) % n;

export default function Wheel() {
  const synth = useMemo(() => new WheelSynth(), []);
  const bg = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [outer, setOuter] = useState(0); // ring rotation in degrees
  const [inner, setInner] = useState(0);
  const [knob, setKnob] = useState(0);
  const [depth, setDepth] = useState(50);
  const [on, setOn] = useState(false);
  const [dragging, setDragging] = useState<"outer" | "inner" | "knob" | null>(null);
  const [mode, setMode] = useState<Mode>("learn");
  const [lit, setLit] = useState<WaveId | null>(null);
  const [msg, setMsg] = useState("Tap the knob to hear it, then spin the rings!");
  const [seq, setSeq] = useState<WaveId[]>([]);
  const [pos, setPos] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mystery, setMystery] = useState<WaveId | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);

  useWakeLock(on);
  useEffect(() => (bg.current ? startGlitter(bg.current) : undefined), []);

  const wave = WAVES[norm(outer, 6)];
  const mod = MODS[norm(inner, 5)];
  const hideWave = mode === "guess" && !!mystery;

  useEffect(() => {
    synth.mod = mod.id;
    synth.depth = depth / 100;
    synth.knob = knob;
    synth.apply();
  }, [synth, mod.id, depth, knob]);
  useEffect(() => {
    synth.setWave(wave.id);
  }, [synth, wave.id]);

  // ---- dragging the rings and the knob ----
  const drag = useRef<{ what: "outer" | "inner" | "knob"; startAngle: number; startValue: number; moved: boolean } | null>(null);
  const angleAt = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    return { deg: (Math.atan2(x, -y) * 180) / Math.PI, dist: Math.hypot(x, y) / (r.width / 2) };
  };
  function down(e: React.PointerEvent) {
    const { deg, dist } = angleAt(e);
    // ring radii in viewBox units / 205
    const what = dist < 0.3 ? "knob" : dist < 0.57 ? "inner" : dist < 0.97 ? "outer" : null;
    if (!what) return;
    svg.current!.setPointerCapture(e.pointerId);
    drag.current = { what, startAngle: deg, startValue: what === "outer" ? outer : what === "inner" ? inner : knob, moved: false };
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const { deg } = angleAt(e);
    let delta = deg - d.startAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    if (Math.abs(delta) > 4 && !d.moved) {
      d.moved = true;
      setDragging(d.what);
    }
    if (!d.moved) return;
    if (d.what === "outer") setOuter(d.startValue + delta);
    else if (d.what === "inner") setInner(d.startValue + delta);
    else setKnob(Math.max(-KNOB_MAX, Math.min(KNOB_MAX, d.startValue + delta)));
  }
  function up(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    setDragging(null);
    if (!d) return;
    const { deg } = angleAt(e);
    if (d.what === "outer") {
      if (!d.moved) {
        // a tap on a slice: in learn mode it turns to the pointer; in games it's your answer
        const slice = Math.floor(((((deg - outer + 30) % 360) + 360) % 360) / 60);
        return void pickWave(WAVES[slice].id);
      }
      const snapped = Math.round(outer / 60) * 60;
      setOuter(snapped);
      const w = WAVES[norm(snapped, 6)];
      if (mode === "learn") {
        setMsg(`${w.name}: ${w.sounds}`);
        if (!on) synth.blip(w.id, 0.5);
      }
    } else if (d.what === "inner") {
      let snapped = Math.round(inner / 72) * 72;
      if (!d.moved) {
        const slice = Math.floor(((((deg - inner + 36) % 360) + 360) % 360) / 72);
        snapped = -slice * 72;
        while (snapped - inner > 180) snapped -= 360;
        while (inner - snapped > 180) snapped += 360;
      }
      setInner(snapped);
      const m = MODS[norm(snapped, 5)];
      setMsg(`${m.name.join(" ")} ${m.does}`);
    } else if (!d.moved) {
      const now = synth.toggle();
      setOn(now);
      if (now && !hideWave) setMsg(`${wave.name}: ${wave.sounds}`);
    }
  }

  // ---- learn & games ----
  const flash = (id: WaveId, dur = 0.5) => {
    setLit(id);
    synth.blip(id, dur);
    return new Promise<void>((r) => setTimeout(() => { setLit(null); r(); }, dur * 1000));
  };
  function turnTo(id: WaveId) {
    const i = WAVES.findIndex((w) => w.id === id);
    let target = -i * 60; // the shortest way round
    while (target - outer > 180) target -= 360;
    while (outer - target > 180) target += 360;
    setOuter(target);
  }
  async function pickWave(id: WaveId) {
    const w = WAVES.find((x) => x.id === id)!;
    if (mode === "learn") {
      turnTo(id);
      setMsg(`${w.name}: ${w.sounds}`);
      if (!on) void flash(id, 0.7);
      return;
    }
    if (busy) return;
    if (mode === "memory") {
      if (!seq.length) return startMemory();
      await flash(id, 0.35);
      if (id !== seq[pos]) {
        setMsg(`Oops! You remembered ${seq.length - 1} in a row. Press Start to try again`);
        setBest((b) => Math.max(b, seq.length - 1));
        setSeq([]);
        return;
      }
      if (pos + 1 === seq.length) {
        const next = [...seq, WAVES[Math.floor(Math.random() * 6)].id];
        setScore(seq.length);
        setSeq(next);
        setMsg("Yes! 🎉 One more…");
        await new Promise((r) => setTimeout(r, 700));
        void playSequence(next);
      } else setPos(pos + 1);
      return;
    }
    if (!mystery) return newMystery();
    if (id === mystery) {
      setScore((s) => s + 1);
      setMystery(null);
      turnTo(id);
      setMsg(`Yes! That's ${w.name} 🎉`);
      void flash(id, 0.5);
      setTimeout(newMystery, 1400);
    } else {
      setMsg("Not quite, listen again 👂");
      synth.blip(mystery, 0.9);
    }
  }
  async function playSequence(s: WaveId[]) {
    setBusy(true);
    setMsg("Watch and listen…");
    await new Promise((r) => setTimeout(r, 500));
    for (const id of s) {
      await flash(id, 0.5);
      await new Promise((r) => setTimeout(r, 180));
    }
    setBusy(false);
    setPos(0);
    setMsg("Your turn! Tap the waves in the same order");
  }
  function startMemory() {
    const first = [WAVES[Math.floor(Math.random() * 6)].id];
    setSeq(first);
    setScore(0);
    void playSequence(first);
  }
  function newMystery() {
    const m = WAVES[Math.floor(Math.random() * 6)].id;
    setMystery(m);
    setMsg("Which wave is this? Listen, then tap it");
    synth.blip(m, 0.9);
  }
  function changeMode(m: Mode) {
    if (on) setOn(synth.toggle());
    setMode(m);
    setSeq([]);
    setMystery(null);
    setScore(0);
    setMsg(m === "learn" ? "Tap the knob to hear it, then spin the rings!" : m === "memory" ? "Press Start, then copy the pattern" : "Press Start to hear a mystery wave");
  }

  const R1 = 196, R0 = 120, r1 = 112, r0 = 64;
  const ease = "transform 0.45s cubic-bezier(0.3,1.3,0.5,1)";
  return (
    <div className="ww">
      <canvas ref={bg} className="ww-bg" aria-hidden />
      <header className="ww-top">
        <Link href="/" className="ww-back">‹ Melodrip</Link>
        {mode !== "learn" && <span className="ww-score">⭐ {score}{best ? ` · best ${best}` : ""}</span>}
      </header>
      <h1 className="ww-title">Wave <span className="serif glow-text">Wheel</span></h1>

      <div className="ww-modes" role="tablist">
        {(["learn", "memory", "guess"] as Mode[]).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => changeMode(m)}>
            {m === "learn" ? "📖 Learn" : m === "memory" ? "🧠 Memory" : "❓ Guess"}
          </button>
        ))}
      </div>

      <div className="ww-layout">
        <aside className="ww-info">
          <div className="ww-card"><span>Waveform</span><strong style={{ color: hideWave ? "#fff" : wave.color }}>{hideWave ? "???" : wave.name.toUpperCase()}</strong></div>
          <div className="ww-card"><span>Modulator</span><strong style={{ color: mod.color }}>{mod.name.join(" ").toUpperCase()}</strong></div>
          <div className="ww-card"><span>Effect depth</span><strong>{depth}<small>%</small></strong><i style={{ width: `${depth}%` }} /></div>
          <div className="ww-card"><span>Knob angle</span><strong>{knob >= 0 ? "+" : ""}{Math.round(knob)}°</strong></div>
        </aside>

        <div className="ww-wheel-wrap">
          <svg ref={svg} className="ww-wheel" viewBox="-205 -205 410 410" onPointerDown={down} onPointerMove={move} onPointerUp={up}
            onPointerCancel={() => { drag.current = null; setDragging(null); }} role="application" aria-label="Wave wheel. Drag the rings, turn the knob, tap the knob to play.">
            <defs>
              <radialGradient id="ww-knob" cx="0.4" cy="0.3">
                <stop offset="0" stopColor="#5a4a9a" />
                <stop offset="0.6" stopColor="#24184f" />
                <stop offset="1" stopColor="#120a30" />
              </radialGradient>
            </defs>
            <circle r="202" fill="rgba(10,6,30,0.8)" stroke="rgba(255,200,240,0.25)" strokeWidth="2" />
            {/* outer ring: waveforms */}
            <g style={{ transform: `rotate(${outer}deg)`, transition: dragging === "outer" ? "none" : ease }}>
              {WAVES.map((w, i) => {
                const sel = i === norm(outer, 6) && !hideWave;
                const glow = lit === w.id || (sel && on);
                const [cx, cy] = polar((R0 + R1) / 2, i * 60);
                return (
                  <g key={w.id} className={`ww-seg${glow ? " lit" : ""}`}>
                    <path d={sector(R0, R1, i * 60 - 28.5, i * 60 + 28.5)} fill={w.color} fillOpacity={sel ? 0.85 : 0.26} stroke={sel ? "#fff" : "none"} strokeOpacity="0.6" strokeWidth="2" />
                    <g transform={`translate(${cx} ${cy}) rotate(${-outer})`}>
                      <path d={waveIcon(w.id)} transform="translate(0 -24) scale(0.85)" fill="none" stroke={sel ? "#fff" : w.color} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
                      <text y="4" textAnchor="middle" className="ww-seg-name" fill={sel ? "#fff" : w.color}>{w.name.toUpperCase()}</text>
                      <g transform="translate(0 25)">
                        {w.braille.map((d) => <circle key={d} cx={BRAILLE_POS[d][0]} cy={BRAILLE_POS[d][1]} r="2.8" fill={sel ? "#fff" : w.color} />)}
                      </g>
                    </g>
                  </g>
                );
              })}
            </g>
            {/* inner ring: modulators */}
            <g style={{ transform: `rotate(${inner}deg)`, transition: dragging === "inner" ? "none" : ease }}>
              {MODS.map((m, i) => {
                const sel = i === norm(inner, 5);
                const [cx, cy] = polar((r0 + r1) / 2 + 6, i * 72);
                return (
                  <g key={m.id}>
                    <path d={sector(r0 + 4, r1, i * 72 - 34.5, i * 72 + 34.5)} fill={m.color} fillOpacity={sel ? 0.8 : 0.18} />
                    <g transform={`translate(${cx} ${cy}) rotate(${-inner})`}>
                      {m.name.map((line, k) => (
                        <text key={k} y={(k - (m.name.length - 1) / 2) * 12 + 4} textAnchor="middle" className="ww-mod-name" fill={sel ? "#0b0626" : m.color}>{line.toUpperCase()}</text>
                      ))}
                    </g>
                  </g>
                );
              })}
            </g>
            {/* pointers */}
            <path d="M0 -204 L-9 -190 L9 -190 Z" fill="#7fd6ff" />
            <path d="M0 -114 L-7 -103 L7 -103 Z" fill="#5ad2c8" />
            {/* the knob: drag to turn (pitch), tap to play */}
            <g style={{ transform: `rotate(${knob}deg)` }}>
              <circle r="56" fill="url(#ww-knob)" stroke={on ? "#ff8fd8" : "rgba(255,255,255,0.3)"} strokeWidth="3" className={on ? "ww-knob on" : "ww-knob"} />
              {Array.from({ length: 28 }, (_, k) => {
                const a = -135 + (k * 270) / 27;
                const [x0, y0] = polar(46, a), [x1, y1] = polar(k % 9 === 0 ? 37 : 41, a);
                return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />;
              })}
              <circle cx="0" cy="-30" r="6" fill="#7fd6ff" className="ww-knob-dot" />
            </g>
            <text y="8" textAnchor="middle" className="ww-knob-label">{on ? "■" : "▶"}</text>
          </svg>
        </div>

        <aside className="ww-fader">
          <span className="ww-fader-label">Effect</span>
          <button onClick={() => setDepth((d) => Math.min(100, d + 10))} aria-label="More effect">＋</button>
          <input type="range" min={0} max={100} value={depth} onChange={(e) => setDepth(Number(e.target.value))} aria-label="Effect depth" />
          <button onClick={() => setDepth((d) => Math.max(0, d - 10))} aria-label="Less effect">－</button>
          <span className="ww-fader-value">{depth}</span>
        </aside>
      </div>

      <p className="ww-msg" aria-live="polite">{msg}</p>
      {mode !== "learn" && (
        <button className="ww-start" disabled={busy} onClick={() => (mode === "memory" ? startMemory() : mystery ? synth.blip(mystery, 0.9) : newMystery())}>
          {mode === "memory" ? (seq.length ? "Restart" : "Start") : mystery ? "🔊 Hear it again" : "Start"}
        </button>
      )}
      <footer className="ww-status">
        <span><i style={{ background: wave.color }} />Wave: {hideWave ? "???" : wave.name}</span>
        <span><i style={{ background: mod.color }} />Mod: {mod.name.join(" ")}</span>
        <span><i />Effect: {depth}%</span>
        <span><i style={{ background: "#ff8fd8" }} />Knob: {knob >= 0 ? "+" : ""}{Math.round(knob)}°</span>
      </footer>
      <p className="ww-hint">Drag the outer ring → waveform · Drag the inner ring → modulator · Turn the knob → pitch · Fader → effect depth · Raised dots spell each wave in braille</p>
    </div>
  );
}
