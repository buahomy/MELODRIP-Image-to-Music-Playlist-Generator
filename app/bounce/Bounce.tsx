"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ElementDial } from "@/app/ElementDial";
import { useElementActive } from "@/lib/elements/fx";
import { resumeOnReturn, setPlaybackAudioSession, useWakeLock } from "@/lib/therapy/ios";
import { at, ellipse, leg, nextAngle, SHAPES, type Leg, type Shape } from "./physics";

// Bounce: glowing balls fan out from one focus of an ellipse, bounce off the
// glowing wall and all meet at the other focus at the same instant. Each time
// they meet they double. Every bounce plays a note (pitch follows where it hit
// the wall), and each ball can leave a line of light. Tap to launch toward your
// finger.

const SOUNDS = {
  marimba: { label: "Marimba", wave: "sine" as OscillatorType, decay: 0.5, partial: 4, oct: 1 },
  kalimba: { label: "Kalimba", wave: "sine" as OscillatorType, decay: 0.9, partial: 5.4, oct: 2 },
  musicbox: { label: "Music box", wave: "triangle" as OscillatorType, decay: 1.4, partial: 3, oct: 4 },
  glass: { label: "Glass bells", wave: "sine" as OscillatorType, decay: 2.2, partial: 2.76, oct: 2 },
};
type SoundId = keyof typeof SOUNDS;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // major pentatonic, two octaves
const LINES = { kept: "Every line stays", fade: "Lines fade", off: "No lines" } as const;
type LineMode = keyof typeof LINES;
const MAX_BALLS = 2048;

type Ball = { th: number; L: Leg; px: number; py: number; hue: number; hit: boolean };

export default function Bounce() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [shape, setShape] = useState<Shape>("oval");
  const [sound, setSound] = useState<SoundId>("marimba");
  const [lines, setLines] = useState<LineMode>("kept");
  const [speed, setSpeed] = useState(1);
  const [count, setCount] = useState(1);
  const [running, setRunning] = useState(false);
  const opts = useRef({ shape, sound, lines, speed });
  opts.current = { shape, sound, lines, speed };
  const api = useRef<{ launch: (aim?: number) => void; clearTrails: () => void } | null>(null);

  useWakeLock(running);
  useElementActive("bounce", running);

  useEffect(() => {
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const trail = document.createElement("canvas");
    const wall = document.createElement("canvas"); // the glowing wall, drawn once per layout
    const tctx = trail.getContext("2d")!;
    let w = 0, h = 0, dpr = 1, scale = 1, cx = 0, cy = 0;
    let E = ellipse(1, SHAPES.oval.ratio);
    let balls: Ball[] = [];
    let s = 0; // distance along the current leg
    let from: 0 | 1 = 0;
    let fan = { aim: 0, spread: 1.4 };
    let flash = 0;
    let frame = 0;
    let last = performance.now();

    // ---- audio ----
    let ac: AudioContext | null = null;
    let out: GainNode | null = null;
    const audio = () => {
      if (ac) return ac;
      setPlaybackAudioSession();
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ac = new AC();
      resumeOnReturn(() => ac);
      out = ac.createGain();
      out.gain.value = 0.5;
      const comp = ac.createDynamicsCompressor();
      out.connect(comp).connect(ac.destination);
      return ac;
    };
    const note = (step: number, vel: number, pan: number) => {
      if (!ac || !out) return;
      const p = SOUNDS[opts.current.sound];
      const f = 220 * p.oct * Math.pow(2, SCALE[step % SCALE.length] / 12);
      const t = ac.currentTime + 0.005;
      const g = ac.createGain();
      const pn = ac.createStereoPanner();
      pn.pan.value = pan;
      g.connect(pn).connect(out);
      for (const [mul, lvl] of [[1, 1], [p.partial, 0.18]]) {
        const o = ac.createOscillator();
        o.type = mul === 1 ? p.wave : "sine";
        o.frequency.value = f * mul;
        const og = ac.createGain();
        og.gain.value = lvl;
        o.connect(og).connect(g);
        o.start(t);
        o.stop(t + p.decay + 0.1);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25 * vel, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.decay);
    };

    // ---- geometry ----
    const layout = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = trail.width = wall.width = Math.round(w * dpr);
      cv.height = trail.height = wall.height = Math.round(h * dpr);
      cx = w / 2;
      cy = h * 0.47;
      const ratio = SHAPES[opts.current.shape].ratio;
      // the long axis runs up the screen on a phone, across on a computer
      const portrait = h > w;
      scale = portrait ? Math.min(h * 0.3, (w * 0.44) / ratio) : Math.min(w * 0.36, (h * 0.33) / ratio);
      E = ellipse(1, ratio);
      rot = portrait ? Math.PI / 2 : 0;
      const wc = wall.getContext("2d")!;
      wc.setTransform(dpr, 0, 0, dpr, 0, 0);
      wc.translate(cx, cy);
      wc.rotate(rot);
      wc.strokeStyle = "#ff46be";
      wc.shadowColor = "#ff46be";
      for (const [lw, blur] of [[10, 30], [3, 14]]) {
        wc.lineWidth = lw;
        wc.shadowBlur = blur;
        wc.globalAlpha = lw > 5 ? 0.25 : 1;
        wc.beginPath();
        wc.ellipse(0, 0, E.a * scale, E.b * scale, 0, 0, Math.PI * 2);
        wc.stroke();
      }
    };
    let rot = 0;
    const toScreen = (x: number, y: number): [number, number] => {
      const c = Math.cos(rot), sn = Math.sin(rot);
      return [cx + (x * c - y * sn) * scale, cy + (x * sn + y * c) * scale];
    };

    const angles = (n: number) => Array.from({ length: n }, (_, i) => fan.aim - fan.spread / 2 + (fan.spread * (i + 0.5)) / n);
    const make = (th: number, idx: number, n: number): Ball => {
      const L = leg(E, from, th);
      return { th, L, px: L.fx, py: L.fy, hue: (idx / Math.max(1, n)) * 300, hit: false };
    };
    const launch = (aim?: number) => {
      audio();
      void ac!.resume();
      layout();
      from = 0;
      s = 0;
      fan = { aim: aim ?? (E.c > 0 ? 0 : Math.random() * Math.PI * 2), spread: E.c > 0 ? 1.4 : 1.0 };
      balls = [make(fan.aim, 0, 1)];
      setCount(1);
      setRunning(true);
      clearTrails();
    };
    const clearTrails = () => tctx.clearRect(0, 0, trail.width, trail.height);
    api.current = { launch, clearTrails };

    const observer = new ResizeObserver(() => {
      layout();
      clearTrails();
    });
    observer.observe(cv);
    layout();

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.25, (now - last) / 1000); // keep real-time speed even on a slow frame
      last = now;
      const legLen = 2 * E.a;
      const o = opts.current;

      if (balls.length) {
        s += dt * 0.55 * o.speed;
        // trails
        if (o.lines !== "off") {
          tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          if (o.lines === "fade") {
            tctx.globalCompositeOperation = "destination-out";
            tctx.fillStyle = "rgba(0,0,0,0.04)";
            tctx.fillRect(0, 0, w, h);
          }
          tctx.globalCompositeOperation = "lighter";
          tctx.lineWidth = 1;
          tctx.globalAlpha = Math.max(0.05, 0.6 / Math.sqrt(balls.length));
        }
        let notes = 0;
        for (const b of balls) {
          const [x, y] = at(b.L, Math.min(s, legLen));
          if (o.lines !== "off") {
            const [ax, ay] = toScreen(b.px, b.py);
            const [bx, by] = toScreen(x, y);
            tctx.strokeStyle = `hsl(${b.hue} 100% 62%)`;
            tctx.beginPath();
            tctx.moveTo(ax, ay);
            tctx.lineTo(bx, by);
            tctx.stroke();
          }
          b.px = x;
          b.py = y;
          if (!b.hit && s >= b.L.d1) {
            b.hit = true;
            if (notes < 3 && Math.random() < 6 / balls.length + 0.02) {
              notes++;
              const ang = Math.atan2(b.L.hy / E.b, b.L.hx / E.a);
              note(Math.floor(((ang + Math.PI) / (Math.PI * 2)) * SCALE.length), Math.min(1, 0.4 + 2 / Math.sqrt(balls.length)), Math.max(-1, Math.min(1, b.L.hx)));
            }
          }
        }
        tctx.globalAlpha = 1;
        if (s >= legLen) {
          // everyone meets at the focus: double up, and set off on the next leg
          from = (from === 0 ? 1 : 0) as 0 | 1;
          s -= legLen;
          flash = 1;
          const dirs = balls.map((b) => nextAngle(b.L));
          let next = dirs;
          if (balls.length < MAX_BALLS) {
            // add a ball between each neighbour (in direction), so the fan fills in
            const sorted = [...dirs].sort((p, q) => p - q);
            next = [];
            sorted.forEach((d, i) => {
              next.push(d);
              const nb = sorted[i + 1];
              next.push(nb !== undefined ? (d + nb) / 2 : d + (sorted.length > 1 ? (d - sorted[i - 1]) / 2 : 0.35));
            });
          }
          balls = next.map((th, i) => make(th, i, next.length));
          setCount(balls.length);
          note(0, 0.9, 0);
          note(4, 0.6, 0);
        }
      }

      // draw
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#090a10";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(trail, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(wall, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // foci
      flash = Math.max(0, flash - dt * 2.5);
      for (const [fx, fy] of E.c > 0 ? E.foci : [[0, 0] as [number, number]]) {
        const [x, y] = toScreen(fx, fy);
        ctx.fillStyle = `rgba(255, 214, 102, ${0.35 + flash * 0.65})`;
        ctx.beginPath();
        ctx.arc(x, y, 4 + flash * 10, 0, Math.PI * 2);
        ctx.fill();
      }
      // balls
      ctx.globalCompositeOperation = "lighter";
      const r = balls.length > 256 ? 1.8 : balls.length > 32 ? 3 : 6;
      for (const b of balls) {
        const [x, y] = toScreen(b.px, b.py);
        if (balls.length <= 64) {
          // a soft halo while there are few balls
          ctx.fillStyle = `hsla(${b.hue} 100% 65% / 0.25)`;
          ctx.beginPath();
          ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = `hsl(${b.hue} 100% 75%)`;
        ctx.beginPath();
        ctx.arc(x, y, r / 2 + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    };
    frame = requestAnimationFrame(draw);

    const onTap = (e: PointerEvent) => {
      const rect = cv.getBoundingClientRect();
      const x = e.clientX - rect.left - cx, y = e.clientY - rect.top - cy;
      // aim from the first focus toward the finger, in ellipse coordinates
      const c = Math.cos(-rot), sn = Math.sin(-rot);
      const ex = (x * c - y * sn) / scale, ey = (x * sn + y * c) / scale;
      const [fx, fy] = E.foci[0];
      launch(Math.atan2(ey - fy, ex - fx));
    };
    cv.addEventListener("pointerdown", onTap);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      cv.removeEventListener("pointerdown", onTap);
      void ac?.close();
    };
  }, []);

  // changing the shape or lines restarts cleanly
  useEffect(() => {
    if (running) api.current?.launch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape]);
  useEffect(() => {
    api.current?.clearTrails();
  }, [lines]);

  function surprise() {
    const shapes = Object.keys(SHAPES) as Shape[];
    const sounds = Object.keys(SOUNDS) as SoundId[];
    setShape(shapes[Math.floor(Math.random() * shapes.length)]);
    setSound(sounds[Math.floor(Math.random() * sounds.length)]);
    setLines((["kept", "fade"] as LineMode[])[Math.floor(Math.random() * 2)]);
    setTimeout(() => api.current?.launch(), 30);
  }

  return (
    <div className="bo">
      <canvas ref={canvas} className="bo-canvas" aria-label="Bouncing balls inside an ellipse. Tap to launch." />
      <header className="bo-top">
        <Link href="/" className="bo-back">‹ Melodrip</Link>
        <ElementDial audioId="bounce" label="Bounce" size={30} />
      </header>
      <div className="bo-title" aria-live="polite">
        <h1>Do they all meet at one point?</h1>
        <p>{count.toLocaleString()} {count === 1 ? "ball" : "balls"}</p>
      </div>
      {!running && (
        <button className="bo-start" onClick={() => api.current?.launch()}>Tap anywhere to launch ✦</button>
      )}
      <div className="bo-panel">
        <div className="bo-row" role="group" aria-label="Shape">
          {(Object.keys(SHAPES) as Shape[]).map((k) => (
            <button key={k} aria-pressed={shape === k} onClick={() => setShape(k)}>{SHAPES[k].label}</button>
          ))}
        </div>
        <div className="bo-row" role="group" aria-label="Sound">
          {(Object.keys(SOUNDS) as SoundId[]).map((k) => (
            <button key={k} aria-pressed={sound === k} onClick={() => setSound(k)}>{SOUNDS[k].label}</button>
          ))}
        </div>
        <div className="bo-row">
          <select value={lines} onChange={(e) => setLines(e.target.value as LineMode)} aria-label="Lines">
            {(Object.keys(LINES) as LineMode[]).map((k) => <option key={k} value={k}>{LINES[k]}</option>)}
          </select>
          <label className="bo-speed">
            Speed
            <input type="range" min={0.3} max={2.5} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
          </label>
          <button className="bo-surprise" onClick={surprise}>Surprise me</button>
        </div>
      </div>
    </div>
  );
}
