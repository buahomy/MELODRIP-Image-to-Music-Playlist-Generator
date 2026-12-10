"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ElementDial } from "@/app/ElementDial";
import { useElementActive } from "@/lib/elements/fx";
import type { LayerDef, Sound } from "@/lib/present/library";
import { PresentPlayer } from "@/lib/present/player";
import { bowl, chant, noise, pad, pureTone, waves } from "@/lib/present/synth";
import { useWakeLock } from "@/lib/therapy/ios";
import { startFigure } from "./figure";
import { startSpace } from "./space";

// Meditation space: a figure turns slowly among glittering stars while a
// simplified Roman Space Telescope drifts past. Pick your intentions; each adds
// a layer to the 432 → 528 Hz meditation tones. On a computer, moving the
// mouse turns the figure (the video scrubs); on a phone it plays on its own.

const VIDEO = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260601_110537_3a579fa0-7bbc-4d94-9d25-0e816c7840f5.mp4";
const HEADLINE = "breathe in,\nlet the stars in.";

const INTENTIONS: { id: string; label: string; layer: () => LayerDef }[] = [
  { id: "breath", label: "Breath", layer: () => ({ name: "Breath waves", layer: waves(10), level: 0.55 }) },
  { id: "stillness", label: "Stillness", layer: () => ({ name: "Om", layer: chant(98), level: 0.45 }) },
  { id: "body", label: "Body scan", layer: () => ({ name: "Bowl", layer: bowl(108), level: 0.5 }) },
  { id: "kindness", label: "Loving-kindness", layer: () => ({ name: "Warm chord", layer: pad([130.81, 196, 261.63, 329.63]), level: 0.4 }) },
  { id: "sleep", label: "Sleep", layer: () => ({ name: "Deep hush", layer: noise("brown", { type: "lowpass", freq: 500 }), level: 0.45 }) },
];

function useTypewriter(text: string, speed = 38, startDelay = 600) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let id = 0;
    const t = window.setTimeout(() => {
      id = window.setInterval(() => setN((k) => (k >= text.length ? (clearInterval(id), k) : k + 1)), speed);
    }, startDelay);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, [text, speed, startDelay]);
  return { displayed: text.slice(0, n), done: n >= text.length };
}

export default function Meditate() {
  const player = useMemo(() => new PresentPlayer(), []);
  const space = useRef<HTMLCanvasElement>(null);
  const fig = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const { displayed, done } = useTypewriter(HEADLINE);

  useWakeLock(playing);
  useElementActive("meditate-space", playing);

  useEffect(() => (space.current ? startSpace(space.current) : undefined), []);
  useEffect(() => {
    const v = video.current;
    if (!v || !fig.current) return;
    const stop = startFigure(fig.current, v);
    // computer: the mouse turns the figure; phone: it just plays
    const desktop = matchMedia("(min-width: 1024px) and (pointer: fine)").matches;
    let prevX: number | null = null;
    let target = 0;
    const onMove = (e: MouseEvent) => {
      if (!v.duration) return;
      if (prevX !== null) {
        target = Math.min(v.duration - 0.05, Math.max(0, target + ((e.clientX - prevX) / innerWidth) * 0.8 * v.duration));
        if (!v.seeking) v.currentTime = target;
      }
      prevX = e.clientX;
    };
    const onSeeked = () => {
      if (Math.abs(v.currentTime - target) > 0.04) v.currentTime = target;
    };
    if (desktop) {
      window.addEventListener("mousemove", onMove);
      v.addEventListener("seeked", onSeeked);
    } else {
      v.loop = true;
      void v.play().catch(() => {});
    }
    return () => {
      stop?.();
      window.removeEventListener("mousemove", onMove);
      v.removeEventListener("seeked", onSeeked);
    };
  }, []);
  useEffect(() => () => player.stop(0.4), [player]);

  const sound = (ids: string[]): Sound => ({
    id: "meditate-space", name: "Meditation", emoji: "🧘", blurb: "",
    build: () => [
      { name: "432 Hz", layer: pureTone(432), level: 0.45 },
      { name: "528 Hz", layer: pureTone(528), level: 0.32 },
      ...INTENTIONS.filter((i) => ids.includes(i.id)).map((i) => i.layer()),
    ],
  });

  function toggle(id: string) {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    setChosen(next);
    if (playing) player.play(sound(next)); // live: the mix follows your intentions
  }
  function begin() {
    if (playing) {
      player.stop();
      setPlaying(false);
    } else {
      player.play(sound(chosen));
      setPlaying(true);
    }
  }

  const labels = INTENTIONS.filter((i) => chosen.includes(i.id)).map((i) => i.label);

  return (
    <div className="md">
      <canvas ref={space} className="md-space" aria-hidden />
      <div className="md-figure-wrap" aria-hidden>
        <video ref={video} src={VIDEO} crossOrigin="anonymous" muted playsInline preload="auto" className="md-video" />
        <canvas ref={fig} className="md-figure" />
      </div>

      <header className="md-nav">
        <Link href="/present" className="md-logo">‹ Present <span aria-hidden>✱</span></Link>
        <ElementDial audioId="meditate-space" label="Meditation space" size={30} />
      </header>

      <main className="md-main">
        <h1 className="md-title">
          {displayed}
          {!done && <span className="md-cursor" aria-hidden />}
        </h1>
        <p className="md-desc">
          Pick what you&apos;d like to practise,
          <br /> then settle into 432 and 528 Hz tones among the stars.
        </p>

        <h2 className="md-q">What would you like to practise?</h2>
        <p className="md-hint">Select all that apply</p>
        <div className="md-pills">
          {INTENTIONS.map((i) => {
            const on = chosen.includes(i.id);
            return (
              <button key={i.id} className={`md-pill${on ? " on" : ""}`} aria-pressed={on} onClick={() => toggle(i.id)}>
                {on && <span className="md-check" aria-hidden>✓</span>}
                {i.label}
              </button>
            );
          })}
        </div>

        <div className="md-status">
          {labels.length === 0 && !playing ? (
            <p className="md-empty" key="empty">Tap an intention above, or begin with the tones alone.</p>
          ) : (
            <div className="md-banner" key="banner">
              <span>{playing ? "Meditating with" : "Ready for"}: {labels.length ? labels.join(", ") : "432 → 528 Hz tones"}</span>
            </div>
          )}
          <button className="md-go" onClick={begin}>{playing ? "End session" : "Let's go"} <span aria-hidden>→</span></button>
        </div>
      </main>
    </div>
  );
}
