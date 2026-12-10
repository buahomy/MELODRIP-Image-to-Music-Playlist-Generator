"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ElementDial } from "@/app/ElementDial";
import { useElementActive } from "@/lib/elements/fx";
import { SpaceEngine, type Fx } from "@/lib/space/engine";
import { startGlitter } from "@/lib/space/glitter";
import { SPACE_CREDIT, SPACE_SOUNDS } from "@/lib/space/sounds";
import { useWakeLock } from "@/lib/therapy/ios";
import { Coaster } from "./Coaster";

// Space Lab: a big, friendly sound "plug-in" with real NASA space sounds.
// Pick a sound with a big button, switch effects on and off, watch the orb
// dance. The Star Coaster tab turns a sound into a ride.

const FX: { id: Fx; emoji: string; label: string }[] = [
  { id: "slow", emoji: "🐢", label: "Slow" },
  { id: "fast", emoji: "🐇", label: "Fast" },
  { id: "echo", emoji: "🏔️", label: "Echo" },
  { id: "underwater", emoji: "🫧", label: "Underwater" },
  { id: "robot", emoji: "🤖", label: "Robot" },
  { id: "backwards", emoji: "⏪", label: "Backwards" },
];

export default function Lab() {
  const engine = useMemo(() => new SpaceEngine(), []);
  const bg = useRef<HTMLCanvasElement>(null);
  const orb = useRef<HTMLCanvasElement>(null);
  const [tab, setTab] = useState<"lab" | "coaster">("lab");
  const [sel, setSel] = useState(SPACE_SOUNDS[0].id);
  const [playing, setPlaying] = useState(false);
  const [fx, setFx] = useState<Fx[]>([]);
  const [vol, setVol] = useState(0.85);

  useWakeLock(playing);
  useElementActive("space-lab", playing);
  useEffect(() => (bg.current ? startGlitter(bg.current) : undefined), []);
  useEffect(() => () => engine.dispose(), [engine]);
  useEffect(() => {
    const id = window.setInterval(() => setPlaying(engine.playing), 250);
    return () => clearInterval(id);
  }, [engine]);

  // the orb dances with the sound
  useEffect(() => {
    if (tab !== "lab") return;
    const cv = orb.current!;
    const ctx = cv.getContext("2d")!;
    let frame = 0;
    const data = new Uint8Array(512);
    const draw = (t: number) => {
      frame = requestAnimationFrame(draw);
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const s = cv.clientWidth;
      if (cv.width !== Math.round(s * dpr)) {
        cv.width = cv.height = Math.round(s * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s, s);
      const sound = SPACE_SOUNDS.find((x) => x.id === sel)!;
      let level = 0;
      if (engine.analyser && engine.playing) {
        engine.analyser.getByteTimeDomainData(data);
        for (const v of data) level += Math.abs(v - 128);
        level = level / data.length / 40;
      }
      const R = s * 0.28 * (1 + level * 0.6);
      const g = ctx.createRadialGradient(s * 0.42, s * 0.4, R * 0.1, s / 2, s / 2, R * 1.7);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.25, sound.color);
      g.addColorStop(0.7, "rgba(120, 60, 220, 0.5)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, R * 1.7, 0, 6.283);
      ctx.fill();
      // a ring of the live waveform
      if (engine.playing) {
        ctx.strokeStyle = "rgba(255, 230, 250, 0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 128; i++) {
          const a = (i / 128) * 6.283 + t * 0.0004;
          const v = (data[(i * 4) % data.length] - 128) / 128;
          const r = R * 1.15 + v * s * 0.12;
          const x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      ctx.font = `${s * 0.16}px system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sound.emoji, s / 2, s / 2);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [engine, sel, tab]);

  function pick(id: string) {
    setSel(id);
    void engine.play(id);
    setPlaying(true);
  }
  function togglePlay() {
    if (engine.playing) engine.stop();
    else void engine.play(sel);
    setPlaying(!engine.playing);
  }
  function toggleFx(f: Fx) {
    engine.toggle(f);
    setFx([...engine.fx]);
  }
  function changeVol(d: number) {
    const v = Math.max(0.1, Math.min(1, Math.round((vol + d) * 10) / 10));
    setVol(v);
    engine.setVolume(v);
  }

  const sound = SPACE_SOUNDS.find((x) => x.id === sel)!;
  return (
    <div className="lb">
      <canvas ref={bg} className="lb-bg" aria-hidden />
      <header className="lb-top">
        <Link href="/" className="lb-back">‹ Melodrip</Link>
        <ElementDial audioId="space-lab" label="Space Lab" size={32} />
      </header>
      <h1 className="lb-title">
        Space <span className="serif glow-text">Lab</span>
      </h1>
      <p className="lb-sub">Real sounds from space, made from NASA telescope pictures. Press a big button!</p>

      <div className="lb-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "lab"} onClick={() => setTab("lab")}>🎛️ Sound Lab</button>
        <button role="tab" aria-selected={tab === "coaster"} onClick={() => { engine.stop(); setTab("coaster"); }}>🎢 Star Coaster</button>
      </div>

      {tab === "lab" ? (
        <>
          <div className="lb-stage">
            <canvas ref={orb} className="lb-orb" aria-hidden />
            <div className="lb-now">
              <strong>{sound.name}</strong>
              <span>{sound.kid}</span>
            </div>
            <div className="lb-transport">
              <button className="lb-round" onClick={() => changeVol(-0.1)} aria-label="Quieter">🔉</button>
              <button className="lb-play" onClick={togglePlay} aria-label={playing ? "Stop" : "Play"}>{playing ? "■" : "▶"}</button>
              <button className="lb-round" onClick={() => changeVol(0.1)} aria-label="Louder">🔊</button>
            </div>
          </div>

          <h2 className="lb-h">Magic buttons</h2>
          <div className="lb-fx">
            {FX.map((f) => (
              <button key={f.id} className={`lb-fxbtn${fx.includes(f.id) ? " on" : ""}`} aria-pressed={fx.includes(f.id)} onClick={() => toggleFx(f.id)}>
                <span aria-hidden>{f.emoji}</span>{f.label}
              </button>
            ))}
          </div>

          <h2 className="lb-h">Space sounds</h2>
          <div className="lb-presets">
            {SPACE_SOUNDS.map((s) => (
              <button key={s.id} className={`lb-preset${s.id === sel ? " on" : ""}`} style={{ "--sc": s.color } as React.CSSProperties} onClick={() => pick(s.id)}>
                <span className="lb-preset-emoji" aria-hidden>{s.emoji}</span>
                <span className="lb-preset-name">{s.name}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <Coaster engine={engine} soundId={sel} onPick={setSel} />
      )}

      <p className="lb-credit">{SPACE_CREDIT}</p>
    </div>
  );
}
