"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ElementDial } from "@/app/ElementDial";
import { useElementActive } from "@/lib/elements/fx";
import type { LayerDef, Sound } from "@/lib/present/library";
import { PresentPlayer } from "@/lib/present/player";
import { bells, birds, lapping, noise, pad, stream, train, wind } from "@/lib/present/synth";
import { useWakeLock } from "@/lib/therapy/ios";

// Train Window: you sit by a carriage window while four landscapes roll past.
// Each scene has its own soundscape (always over the rumble and clack of the
// rails) and its own colours: Deep Woods turns the text dark to sit on the
// bright forest. The window frame gently bobs like a moving carriage.

const CDN = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/";
const WINDOW_PNG = "https://soft-zoom-63098134.figma.site/_assets/v11/0b4a435b2df2747593c43d7a1c9b4578f7d8d90c.png";
const L = (name: string, layer: LayerDef["layer"], level: number): LayerDef => ({ name, layer, level });

type Scene = {
  label: string; video: string; dark?: boolean; accent: string;
  badge: string; title: [string, string]; sub: string; notes: string[]; layers: () => LayerDef[];
};

const SCENES: Scene[] = [
  {
    label: "Golden Hour", video: "hf_20260702_081127_0992a171-d3c6-4978-8213-0ec5df8b6d63.mp4", accent: "#ffd08a",
    badge: "Now passing lavender fields at dusk", title: ["Let the day", "slide past the window"],
    sub: "Lavender to the horizon, a new moon rising and birds heading home.",
    notes: ["Rails", "Warm breeze", "Evening birds", "Golden chord"],
    layers: () => [L("Rails", train, 0.55), L("Warm breeze", wind(520), 0.35), L("Evening birds", birds, 0.3), L("Golden chord", pad([196, 293.66, 392, 493.88], 1000), 0.3)],
  },
  {
    label: "Still Water", video: "hf_20260702_092026_dd05b805-ea0f-40b2-8c52-332b88502592.mp4", accent: "#a9d8ff",
    badge: "Now gliding past a mountain lake", title: ["Clarity in a still", "and patient world"],
    sub: "The peaks glow in the water and a few bells ring out across the lake.",
    notes: ["Rails", "Lapping water", "Lake bells", "Cool air"],
    layers: () => [L("Rails", train, 0.5), L("Lapping water", lapping, 0.6), L("Lake bells", bells([392, 440, 523.25, 587.33, 659.25], 0.16, 6), 0.3), L("Cool air", wind(700), 0.2)],
  },
  {
    label: "Deep Woods", video: "hf_20260702_081042_df7202bf-bd80-4b2b-bbc6-1f09ba2870e9.mp4", dark: true, accent: "#182C41",
    badge: "Now winding through snowy pines", title: ["Snow settles on", "the sleeping woods"],
    sub: "Mist over a frozen lake, cold wind in the pines and ice ringing softly.",
    notes: ["Rails", "Pine wind", "Ice chimes", "Snow hush"],
    layers: () => [L("Rails", train, 0.5), L("Pine wind", wind(380), 0.45), L("Ice chimes", bells([1046.5, 1174.66, 1318.51, 1567.98], 0.1, 5), 0.2), L("Snow hush", noise("pink", { type: "lowpass", freq: 900 }), 0.2)],
  },
  {
    label: "Quiet Dawn", video: "hf_20260702_080959_4cac5234-3573-464e-a5b7-76b94b8a7d61.mp4", accent: "#f6c2e0",
    badge: "Now rolling into first light", title: ["Wake slowly", "with the morning"],
    sub: "Mist on the river, elk grazing in the meadow and the first birds singing.",
    notes: ["Rails", "River", "Dawn birds", "Meadow breeze"],
    layers: () => [L("Rails", train, 0.5), L("River", stream, 0.5), L("Dawn birds", birds, 0.45), L("Meadow breeze", wind(650), 0.25)],
  },
];

export default function Journey() {
  const player = useMemo(() => new PresentPlayer(), []);
  const [active, setActive] = useState(0);
  const [loaded, setLoaded] = useState<Set<number>>(() => new Set([0]));
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const busyTimer = useRef(0);
  const scene = SCENES[active];

  useWakeLock(playing);
  useElementActive("journey", playing);
  useEffect(() => () => player.stop(0.4), [player]);

  const soundFor = (i: number): Sound => ({ id: `journey-${i}`, name: SCENES[i].label, emoji: "🚆", blurb: "", build: SCENES[i].layers });

  function pick(i: number) {
    if (i === active || busy) return;
    setBusy(true);
    clearTimeout(busyTimer.current);
    busyTimer.current = window.setTimeout(() => setBusy(false), 1000); // matches the 1 s crossfade
    setLoaded((s) => new Set(s).add(i));
    setActive(i);
    if (playing) player.play(soundFor(i)); // the player crossfades to the new scene
  }

  function toggleSound() {
    if (playing) {
      player.stop();
      setPlaying(false);
    } else {
      player.play(soundFor(active));
      setPlaying(true);
    }
  }

  return (
    <section className={`jr${scene.dark ? " jr-dark" : ""}`} style={{ "--jr-accent": scene.accent } as React.CSSProperties}>
      {SCENES.map((s, i) =>
        loaded.has(i) ? (
          <video key={s.label} className={`jr-video${i === active ? " on" : ""}`} src={CDN + s.video}
            autoPlay muted loop playsInline preload={i === active ? "auto" : "none"} aria-hidden />
        ) : null
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="jr-window" src={WINDOW_PNG} alt="" aria-hidden />

      <div className="jr-content">
        <nav className="jr-nav">
          <Link href="/present" className="jr-logo">‹ <span className="serif">Melodrip</span></Link>
          <div className="liquid-glass jr-pill">
            <ElementDial audioId="journey" label="Train window" size={28} />
            <button className="jr-sound" onClick={toggleSound} aria-pressed={playing}>
              {playing ? "Pause sound" : "Play sound"}
            </button>
          </div>
        </nav>

        <div className="jr-hero">
          <span className="liquid-glass jr-badge" key={`b${active}`}>{scene.badge}</span>
          <h1 key={`h${active}`}>
            {scene.title[0]}
            <br />
            <span className="serif">{scene.title[1]}</span>
          </h1>
          <p className="jr-sub" key={`p${active}`}>{scene.sub}</p>

          <button className="liquid-glass jr-cta" onClick={toggleSound}>
            <span className="jr-cta-icon" aria-hidden>{playing ? "❚❚" : "▶"}</span>
            <span>{playing ? "Listening to " + scene.label : "Listen to the ride"}</span>
          </button>

          <div className="jr-switch" role="tablist" aria-label="Scenes">
            {SCENES.map((s, i) => (
              <button key={s.label} role="tab" aria-selected={i === active} onClick={() => pick(i)}>{s.label}</button>
            ))}
          </div>
        </div>

        <div className="jr-spacer" />
        <ul className="jr-stats" aria-label="In this soundscape">
          {scene.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      </div>
    </section>
  );
}
