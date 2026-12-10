"use client";

import { useEffect, useRef, useState } from "react";
import type { SpaceEngine } from "@/lib/space/engine";
import { envelope, SPACE_SOUNDS } from "@/lib/space/sounds";

// Star Coaster: the track is the shape of the sound. Loud parts are tall hills,
// quiet parts are valleys, and your cart rides along exactly as the sound plays.
// Tap Jump (or the screen) to hop up and grab stars; hold Boost to go faster
// (the sound speeds up too).

const POINTS = 360;
const SPACING = 46; // px of track per envelope point

type Star = { x: number; up: number; got: boolean; hue: number };

export function Coaster({ engine, soundId, onPick }: { engine: SpaceEngine; soundId: string; onPick: (id: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [riding, setRiding] = useState(false);
  const [done, setDone] = useState(false);
  const jumpRef = useRef<() => void>(() => {});
  const scoreRef = useRef(0);

  useEffect(() => {
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    let w = 0, h = 0, dpr = 1, frame = 0;
    let env: Float32Array | null = null;
    let stars: Star[] = [];
    let airY = 0, vy = 0, airborne = false;
    const sparks: { x: number; y: number; life: number; hue: number }[] = [];
    let last = performance.now();
    const sound = SPACE_SOUNDS.find((s) => s.id === soundId)!;

    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    resize();

    const trackY = (x: number) => {
      if (!env) return h * 0.7;
      const f = x / SPACING;
      const i = Math.max(0, Math.min(POINTS - 2, Math.floor(f)));
      const t = f - i;
      const e = env[i] * (1 - t) + env[i + 1] * t;
      return h * 0.78 - e * h * 0.42 - Math.sin(x * 0.006) * h * 0.04;
    };

    const chime = (n: number) => {
      const c = engine.ctx;
      if (!c) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.value = [784, 880, 988, 1175, 1319][n % 5];
      g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.5);
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + 0.55);
    };

    jumpRef.current = () => {
      if (!airborne) {
        airborne = true;
        vy = -h * 1.35;
        airY = 0;
      }
    };

    const setup = () => {
      if (!engine.buffer) return;
      env = envelope(engine.buffer, POINTS);
      stars = [];
      for (let x = 500; x < POINTS * SPACING - 200; x += 260 + Math.random() * 220) {
        stars.push({ x, up: Math.random() < 0.35 ? 18 : 70 + Math.random() * 80, got: false, hue: [300, 200, 45, 270][Math.floor(Math.random() * 4)] });
      }
      scoreRef.current = 0;
      setScore(0);
    };
    let prepared = false;

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (engine.playing && engine.current === soundId && !prepared) {
        setup();
        prepared = true;
      }
      const prog = engine.current === soundId ? engine.progress() : 0;
      const cartX = prog * POINTS * SPACING;
      const camX = cartX - w * 0.3;
      // physics for the hop
      if (airborne) {
        vy += h * 3.2 * dt;
        airY += vy * dt;
        if (airY >= 0) {
          airY = 0;
          airborne = false;
        }
      }
      const cartY = trackY(cartX) + airY;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!env) {
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.font = "600 16px system-ui";
        ctx.textAlign = "center";
        ctx.fillText("Pick a space sound, then press Ride!", w / 2, h / 2);
        return;
      }
      // the track: a glowing rail with supports
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(190, 160, 255, 0.25)";
      for (let x = Math.floor(camX / 60) * 60; x < camX + w + 60; x += 60) {
        const y = trackY(x);
        ctx.beginPath();
        ctx.moveTo(x - camX, y + 6);
        ctx.lineTo(x - camX, h);
        ctx.stroke();
      }
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, "#8d94ff");
      grad.addColorStop(0.5, sound.color);
      grad.addColorStop(1, "#ff8fd8");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 5;
      ctx.shadowColor = sound.color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      for (let sx = 0; sx <= w; sx += 6) {
        const y = trackY(camX + sx);
        if (sx === 0) ctx.moveTo(sx, y);
        else ctx.lineTo(sx, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // stars
      for (const st of stars) {
        if (st.got || st.x < camX - 40 || st.x > camX + w + 40) continue;
        const sx = st.x - camX, sy = trackY(st.x) - st.up;
        const tw = 1 + 0.2 * Math.sin(now * 0.008 + st.x);
        ctx.fillStyle = `hsl(${st.hue} 100% 75%)`;
        ctx.shadowColor = `hsl(${st.hue} 100% 70%)`;
        ctx.shadowBlur = 14;
        ctx.font = `${26 * tw}px system-ui`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("⭐", sx, sy);
        ctx.shadowBlur = 0;
        if (Math.hypot(st.x - cartX, sy - (cartY - 16)) < 34) {
          st.got = true;
          scoreRef.current += 1;
          setScore(scoreRef.current);
          chime(scoreRef.current);
          sparks.push({ x: sx, y: sy, life: 1, hue: st.hue });
        }
      }
      // sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= dt * 2;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = sp.life;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * 6.283, d = 6 + (1 - sp.life) * 40;
          ctx.fillStyle = `hsl(${sp.hue + k * 15} 100% 75%)`;
          ctx.fillRect(sp.x + Math.cos(a) * d - 2, sp.y + Math.sin(a) * d - 2, 4, 4);
        }
        ctx.globalAlpha = 1;
      }
      // the cart, tilted with the track
      const slope = Math.atan2(trackY(cartX + 6) - trackY(cartX - 6), 12);
      ctx.save();
      ctx.translate(cartX - camX, cartY);
      ctx.rotate(airborne ? slope * 0.4 : slope);
      ctx.shadowColor = "#ff8fd8";
      ctx.shadowBlur = 20;
      ctx.fillStyle = "#ff8fd8";
      ctx.beginPath();
      ctx.roundRect(-22, -26, 44, 20, 8);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(-12, -4, 5, 0, 6.283);
      ctx.arc(12, -4, 5, 0, 6.283);
      ctx.fill();
      ctx.font = "22px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("🧑‍🚀", 0, -36);
      ctx.restore();
    };
    frame = requestAnimationFrame(draw);

    const prevEnd = engine.onEnd;
    engine.onEnd = () => {
      prepared = false;
      setRiding(false);
      setDone(true);
      setBest((b) => Math.max(b, scoreRef.current));
    };
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      engine.onEnd = prevEnd;
    };
  }, [engine, soundId]);

  function ride() {
    setDone(false);
    setRiding(true);
    void engine.play(soundId);
  }

  const sound = SPACE_SOUNDS.find((s) => s.id === soundId)!;
  return (
    <div className="co">
      <div className="co-score">
        <span>⭐ {score}</span>
        {best > 0 && <span className="co-best">Best {best}</span>}
      </div>
      <canvas ref={canvas} className="co-canvas" onPointerDown={() => jumpRef.current()} aria-label="Star Coaster track. Tap to jump." />
      {done && <p className="co-done">Ride over! You caught {score} {score === 1 ? "star" : "stars"} 🎉</p>}
      <div className="co-controls">
        {riding ? (
          <>
            <button className="co-big co-jump" onPointerDown={() => jumpRef.current()}>⬆️<span>Jump</span></button>
            <button className="co-big co-boost" onPointerDown={() => engine.setBoost(1.5)} onPointerUp={() => engine.setBoost(1)}
              onPointerLeave={() => engine.setBoost(1)}>🚀<span>Boost</span></button>
          </>
        ) : (
          <button className="co-big co-ride" onClick={ride}>🎢<span>Ride {sound.name}!</span></button>
        )}
      </div>
      <p className="co-pick-label">Pick a track</p>
      <div className="co-picks">
        {SPACE_SOUNDS.map((s) => (
          <button key={s.id} className={`co-pick${s.id === soundId ? " on" : ""}`} style={{ "--sc": s.color } as React.CSSProperties}
            onClick={() => { engine.stop(); setRiding(false); setDone(false); onPick(s.id); }}>
            <span aria-hidden>{s.emoji}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
