"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ElementDial } from "@/app/ElementDial";
import { useElementActive } from "@/lib/elements/fx";
import { LIBRARY_PLAYLIST, STUDY_PLAYLIST, type LayerDef, type Sound } from "@/lib/present/library";
import { PresentPlayer } from "@/lib/present/player";
import { binaural, clockTick, drops, fire, footsteps, noise, pageTurns, rush } from "@/lib/present/synth";
import { useWakeLock } from "@/lib/therapy/ios";

// The Reading Room: a grand gothic library (tall stained-glass windows,
// a vaulted ceiling, long oak tables under green lamps, and a few floating
// candles) with live library ambience you can mix, alpha focus beats, a study
// timer, and two study playlists.

type Layer = { id: string; label: string; emoji: string; def: () => LayerDef; on: boolean };
const LAYERS: Layer[] = [
  { id: "room", label: "Quiet hall", emoji: "🏛️", on: true, def: () => ({ name: "Hall", layer: noise("brown", { type: "lowpass", freq: 260 }), level: 0.4 }) },
  { id: "pages", label: "Pages", emoji: "📖", on: true, def: () => ({ name: "Pages", layer: pageTurns, level: 0.7 }) },
  { id: "steps", label: "Footsteps", emoji: "👣", on: true, def: () => ({ name: "Footsteps", layer: footsteps, level: 0.7 }) },
  { id: "clock", label: "Clock", emoji: "🕰️", on: false, def: () => ({ name: "Clock", layer: clockTick, level: 0.6 }) },
  { id: "rain", label: "Rain on glass", emoji: "🌧️", on: false, def: () => ({ name: "Rain", layer: rush(1800, 0.5), level: 0.35 }) },
  { id: "drops", label: "Window drops", emoji: "💧", on: false, def: () => ({ name: "Drops", layer: drops(20), level: 0.4 }) },
  { id: "fire", label: "Fireplace", emoji: "🔥", on: false, def: () => ({ name: "Fire", layer: fire, level: 0.35 }) },
  { id: "alpha", label: "Focus beats", emoji: "🎧", on: false, def: () => ({ name: "Alpha 10 Hz", layer: binaural(200, 10), level: 0.4 }) },
];
const TIMERS = [25, 50];

export default function Study() {
  const player = useMemo(() => new PresentPlayer(), []);
  const [on, setOn] = useState<string[]>(LAYERS.filter((l) => l.on).map((l) => l.id));
  const [playing, setPlaying] = useState(false);
  const [timer, setTimer] = useState<{ total: number; end: number; brk: boolean } | null>(null);
  const [now, setNow] = useState(0);
  const [playlist, setPlaylist] = useState<"library" | "brain">("library");

  useWakeLock(playing || !!timer);
  useElementActive("study-room", playing);
  useEffect(() => () => player.stop(0.4), [player]);
  useEffect(() => {
    if (!timer) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [timer]);
  useEffect(() => {
    if (timer && now >= timer.end) {
      // focus block done → 5-minute break; break done → stop
      setTimer(timer.brk ? null : { total: 5 * 60_000, end: Date.now() + 5 * 60_000, brk: true });
    }
  }, [now, timer]);

  const sound = (ids: string[]): Sound => ({
    id: "study-room", name: "Reading Room", emoji: "📚", blurb: "",
    build: () => LAYERS.filter((l) => ids.includes(l.id)).map((l) => l.def()),
  });
  function toggleLayer(id: string) {
    const next = on.includes(id) ? on.filter((x) => x !== id) : [...on, id];
    setOn(next);
    if (playing) player.play(sound(next));
  }
  function toggleSound() {
    if (playing) {
      player.stop();
      setPlaying(false);
    } else {
      player.play(sound(on));
      setPlaying(true);
    }
  }
  const left = timer ? Math.max(0, timer.end - now) : 0;
  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  const pl = playlist === "library" ? LIBRARY_PLAYLIST : STUDY_PLAYLIST;

  return (
    <div className="st">
      <ReadingRoom lit={playing} />

      <header className="st-nav">
        <Link href="/present" className="st-back">‹ Present</Link>
        <ElementDial audioId="study-room" label="Reading room" size={30} />
      </header>

      <main className="st-main">
        <p className="st-eyebrow">Melodrip · Quiet Hours</p>
        <h1>The Reading <span className="serif">Room</span></h1>
        <p className="st-sub">Pull up a chair under the tall windows. Mix the sounds of the hall, start a focus timer, and study.</p>

        <section className="st-card" aria-label="Study timer">
          <div className="st-clock" aria-live="polite">
            <span className="st-time">{timer ? `${mm}:${ss}` : "25:00"}</span>
            <span className="st-phase">{timer ? (timer.brk ? "Break: stretch, sip water" : "Focus") : "Ready when you are"}</span>
          </div>
          <div className="st-row">
            {timer ? (
              <button className="st-btn" onClick={() => setTimer(null)}>Stop timer</button>
            ) : (
              TIMERS.map((m) => (
                <button key={m} className="st-btn" onClick={() => setTimer({ total: m * 60_000, end: Date.now() + m * 60_000, brk: false })}>
                  Focus {m} min
                </button>
              ))
            )}
            <button className={`st-btn st-primary${playing ? " on" : ""}`} onClick={toggleSound}>
              {playing ? "Hush the hall" : "Open the hall"}
            </button>
          </div>
          {timer && <div className="st-bar"><span style={{ width: `${100 - (left / timer.total) * 100}%` }} /></div>}
        </section>

        <section className="st-card" aria-label="Library sounds">
          <h2>Sounds of the hall</h2>
          <div className="st-layers">
            {LAYERS.map((l) => (
              <button key={l.id} className={`st-layer${on.includes(l.id) ? " on" : ""}`} aria-pressed={on.includes(l.id)} onClick={() => toggleLayer(l.id)}>
                <span aria-hidden>{l.emoji}</span>{l.label}
              </button>
            ))}
          </div>
          <p className="st-note">Focus beats use a slightly different tone in each ear, so wear headphones for those.</p>
        </section>

        <section className="st-card" aria-label="Study playlists">
          <div className="st-tabs" role="tablist">
            <button role="tab" aria-selected={playlist === "library"} onClick={() => setPlaylist("library")}>Library ambience</button>
            <button role="tab" aria-selected={playlist === "brain"} onClick={() => setPlaylist("brain")}>Memory boost</button>
          </div>
          <iframe key={pl.embed} title={`${pl.title} on Spotify`} src={pl.embed} height="352" loading="lazy"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />
          <a className="st-spotify" href={pl.url} target="_blank" rel="noreferrer">Open in Spotify ›</a>
        </section>
      </main>
    </div>
  );
}

/** The hall itself, drawn in SVG: vaulted ceiling, gothic windows, tables and lamps. */
function ReadingRoom({ lit }: { lit: boolean }) {
  const windows = [80, 250, 420, 590, 760];
  return (
    <div className={`st-room${lit ? " lit" : ""}`} aria-hidden>
      <svg viewBox="0 0 900 600" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="st-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a1a12" />
            <stop offset="1" stopColor="#120a06" />
          </linearGradient>
          <linearGradient id="st-glass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe9b8" />
            <stop offset="0.5" stopColor="#f6c879" />
            <stop offset="1" stopColor="#b9874a" />
          </linearGradient>
          <linearGradient id="st-shaft" x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0" stopColor="rgba(255,225,160,0.35)" />
            <stop offset="1" stopColor="rgba(255,225,160,0)" />
          </linearGradient>
          <radialGradient id="st-lamp">
            <stop offset="0" stopColor="rgba(190,255,190,0.55)" />
            <stop offset="1" stopColor="rgba(190,255,190,0)" />
          </radialGradient>
          <radialGradient id="st-candle">
            <stop offset="0" stopColor="rgba(255,210,130,0.9)" />
            <stop offset="1" stopColor="rgba(255,210,130,0)" />
          </radialGradient>
        </defs>
        <rect width="900" height="600" fill="url(#st-wall)" />
        {/* vaulted ceiling ribs */}
        {[-150, 0, 150, 300, 450, 600, 750, 900].map((x) => (
          <path key={x} d={`M${x} 120 Q${x + 75} 0 ${x + 150} 120`} fill="none" stroke="#5a3c26" strokeWidth="5" />
        ))}
        <rect y="118" width="900" height="8" fill="#4a2f1d" />
        {/* tall gothic windows with stained-glass tracery */}
        {windows.map((x) => (
          <g key={x}>
            <path d={`M${x} 410 V200 Q${x} 140 ${x + 35} 128 Q${x + 70} 140 ${x + 70} 200 V410 Z`} fill="url(#st-glass)" className="st-pane" />
            <path d={`M${x} 410 V200 Q${x} 140 ${x + 35} 128 Q${x + 70} 140 ${x + 70} 200 V410`} fill="none" stroke="#3a2416" strokeWidth="6" />
            {[0, 1, 2, 3, 4, 5].map((k) => <line key={k} x1={x} x2={x + 70} y1={200 + k * 36} y2={200 + k * 36} stroke="#3a2416" strokeWidth="2.5" />)}
            <line x1={x + 35} x2={x + 35} y1="134" y2="410" stroke="#3a2416" strokeWidth="3" />
            <circle cx={x + 35} cy="168" r="12" fill="#c95a6a" stroke="#3a2416" strokeWidth="2.5" />
            <circle cx={x + 18} cy="252" r="5" fill="#5d7fc8" />
            <circle cx={x + 52} cy="324" r="5" fill="#6aa86a" />
            <polygon points={`${x - 10},410 ${x + 80},410 ${x + 210},600 ${x + 40},600`} fill="url(#st-shaft)" className="st-shaft" />
          </g>
        ))}
        {/* bookshelves along the bottom */}
        <rect y="410" width="900" height="40" fill="#3d2615" />
        {Array.from({ length: 60 }, (_, i) => (
          <rect key={i} x={i * 15 + 2} y={414 + (i % 3) * 2} width="11" height={30 - (i % 3) * 2} fill={["#6b2b2b", "#2f4a3a", "#7a5a2b", "#2c3555"][i % 4]} />
        ))}
        {/* long oak tables with green banker's lamps */}
        {[480, 545].map((y, row) => (
          <g key={y}>
            <rect x="40" y={y} width="820" height="18" rx="4" fill="#5a3a20" />
            <rect x="40" y={y + 18} width="820" height="6" fill="#3a2414" />
            {[120, 300, 480, 660, 800].map((x) => (
              <g key={x} transform={`translate(${x + row * 40} ${y})`}>
                <circle cx="0" cy="-8" r="46" fill="url(#st-lamp)" className="st-glow" />
                <rect x="-1.5" y="-22" width="3" height="22" fill="#c8a24a" />
                <path d="M-14 -22 Q0 -34 14 -22 Z" fill="#2f7a46" stroke="#1f5a32" strokeWidth="1" />
              </g>
            ))}
          </g>
        ))}
        {/* floating candles */}
        {[140, 330, 520, 700, 820].map((x, i) => (
          <g key={x} className="st-candle" style={{ animationDelay: `${i * -1.3}s` }}>
            <circle cx={x} cy={60 + (i % 2) * 30} r="14" fill="url(#st-candle)" />
            <rect x={x - 3} y={66 + (i % 2) * 30} width="6" height="22" rx="2" fill="#f3e7d0" />
            <ellipse cx={x} cy={62 + (i % 2) * 30} rx="2.5" ry="5" fill="#ffd27a" />
          </g>
        ))}
      </svg>
      <div className="st-dust" />
    </div>
  );
}
