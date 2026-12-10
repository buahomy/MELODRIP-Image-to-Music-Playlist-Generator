"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PlaylistEvent, PlaylistSong } from "./api/playlist/route";
import { SOURCE_LABELS, type Source } from "@/lib/sources/types";
import { KoiPortal } from "./KoiPortal";
import {
  completeSpotifyLogin,
  savePlaylist,
  SpotifySaveError,
  spotifySaveEnabled,
  spotifyToken,
  startSpotifyLogin,
} from "@/lib/spotify-auth";

type Mode = "image" | "text";
type Analysis = { caption: string; context?: string; keywords: string[]; preview: string | null };
type Playlist = Extract<PlaylistEvent, { type: "playlist" }>;
type SaveState = { status: "idle" | "saving" | "error" | "saved"; message?: string; url?: string };

const MAX_SIDE = 1024;
const PENDING_KEY = "melodrip-pending-save";

// Shrink photos before upload: iPhone images are often 5-10 MB, over Vercel's
// request limit, and BLIP doesn't need more than this anyway.
async function downscale(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Chevron() {
  return (
    <svg className="chevron" width="8" height="14" viewBox="0 0 8 14" aria-hidden>
      <path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function songLink(song: PlaylistSong) {
  return song.spotify?.url ?? `https://open.spotify.com/search/${encodeURIComponent(`${song.title} ${song.artist}`)}`;
}

export default function Home() {
  const [mode, setMode] = useState<Mode>("image");
  const [photo, setPhoto] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const [copied, setCopied] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("melodrip-mode");
      if (saved === "image" || saved === "text") setMode(saved);
    } catch {}

    // Returning from the Spotify login: restore the playlist and save it.
    completeSpotifyLogin().then((login) => {
      if (login === "none") return;
      let pending: { analysis: Analysis; playlist: Playlist } | null = null;
      try {
        pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null");
        sessionStorage.removeItem(PENDING_KEY);
      } catch {}
      if (!pending) return;
      setAnalysis(pending.analysis);
      setPlaylist(pending.playlist);
      if (login === "ok") saveToSpotify(pending.playlist);
      else setSave({ status: "error", message: "Spotify login was cancelled." });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    try {
      localStorage.setItem("melodrip-mode", next);
    } catch {}
  }

  async function onPickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    try {
      setPhoto(await downscale(file));
      setImageUrl("");
    } catch {
      setError("Couldn't open that photo. Try a different one.");
    }
  }

  const trimmedUrl = imageUrl.trim();
  const canSubmit = mode === "text" ? text.trim().length > 0 : Boolean(photo || trimmedUrl);

  async function generate() {
    if (!canSubmit || loading) return;
    setLoading(true);
    setError(null);
    setAnalysis(null);
    setPlaylist(null);
    setSave({ status: "idle" });
    setStatus(mode === "image" ? "Looking at your photo…" : "Reading your words…");
    const preview = mode === "image" ? photo ?? trimmedUrl : null;
    const body = mode === "text" ? { mode, text } : photo ? { mode, imageData: photo } : { mode, imageUrl: trimmedUrl };

    try {
      const res = await fetch("/api/playlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok || !res.body) throw new Error("Something went wrong.");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line) as PlaylistEvent;
          if (event.type === "analysis") {
            setAnalysis({ caption: event.caption, context: event.context, keywords: event.keywords, preview });
            requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
          } else if (event.type === "status") setStatus(event.message);
          else if (event.type === "playlist") setPlaylist(event);
          else if (event.type === "error") throw new Error(event.error);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setStatus(null);
    }
  }

  async function saveToSpotify(list: Playlist) {
    const uris = list.songs.flatMap((s) => (s.spotify ? [s.spotify.uri] : []));
    if (!spotifyToken()) {
      try {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ analysis, playlist: list }));
      } catch {}
      await startSpotifyLogin();
      return;
    }
    setSave({ status: "saving" });
    try {
      const url = await savePlaylist(list.name, list.description, uris);
      setSave({ status: "saved", url });
    } catch (err) {
      setSave({
        status: "error",
        message: err instanceof SpotifySaveError ? err.message : "Couldn't reach Spotify. Try again.",
      });
    }
  }

  async function copyLinks(list: Playlist) {
    const links = list.songs.map(songLink).join("\n");
    try {
      await navigator.clipboard.writeText(links);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Couldn't copy to the clipboard.");
    }
  }

  const resolved = playlist?.songs.filter((s) => s.spotify).length ?? 0;

  return (
    <main className="screen">
      <header className="nav">
        <div className="nav-brand">
          <span className="orb" aria-hidden /> Melodrip
        </div>
        <h1>
          Music for every <span className="serif glow-text">moment.</span>
        </h1>
        <p>Find a playlist from a photo or a few words, unwind with sound therapy, or make a beat with AI.</p>
      </header>

      <h2 className="group-title" style={{ marginTop: 8 }}>Find · a playlist for this moment</h2>

      <div className="segmented" role="tablist" aria-label="Input type">
        <span className="segmented-thumb" data-pos={mode} aria-hidden />
        <button role="tab" aria-selected={mode === "image"} onClick={() => switchMode("image")}>
          Photo
        </button>
        <button role="tab" aria-selected={mode === "text"} onClick={() => switchMode("text")}>
          Text
        </button>
      </div>

      {mode === "image" ? (
        <section className="group">
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={onPickPhoto} />
          {photo ? (
            <div className="photo-picked">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="Selected photo" />
              <div className="photo-actions">
                <button className="link" onClick={() => fileInput.current?.click()}>
                  Change Photo
                </button>
                <button className="link destructive" onClick={() => setPhoto(null)}>
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button className="photo-drop" onClick={() => fileInput.current?.click()}>
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <rect x="3" y="5" width="18" height="15" rx="3" />
                <circle cx="12" cy="12.5" r="3.5" />
                <path d="M8.5 5l1.2-2h4.6l1.2 2" />
              </svg>
              <span>Choose or Take a Photo</span>
            </button>
          )}
          {!photo && (
            <label className="row-field">
              <span>Link</span>
              <input
                type="url"
                inputMode="url"
                placeholder="Or paste an image URL"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && generate()}
                autoCapitalize="off"
                autoCorrect="off"
              />
            </label>
          )}
        </section>
      ) : (
        <section className="group">
          <textarea
            className="text-input"
            placeholder="Describe a scene, a mood, a memory…  e.g. “dancing barefoot on the beach at sunset”"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            maxLength={2000}
          />
        </section>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      <button className="primary" disabled={!canSubmit || loading} onClick={generate}>
        {loading ? <span className="spinner" aria-label="Loading" /> : "Make Playlist"}
      </button>

      {/* the koi sits under the button; once a playlist is showing it moves below the results */}
      {!analysis && <KoiPortal />}

      {analysis && (
        <section ref={resultsRef} className="results">
          <h2 className="group-title">{analysis.preview ? "What We Saw" : "What You Said"}</h2>
          <div className="group seen">
            {analysis.preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={analysis.preview} alt="" className="seen-thumb" />
            )}
            <div className="seen-text">
              <p className="caption">“{analysis.caption}”</p>
              {analysis.context && <p className="context">{analysis.context}</p>}
              {analysis.keywords.length > 0 && (
                <div className="chips">
                  {analysis.keywords.map((k) => (
                    <span key={k} className="chip">#{k}</span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {status && (
            <p className="status" role="status">
              <span className="spinner small" aria-hidden /> {status}
            </p>
          )}

          {playlist && (
            <>
              <h2 className="group-title">{playlist.name}</h2>
              {playlist.songs.length === 0 ? (
                <div className="group empty">No matching songs. Try a different photo or more words.</div>
              ) : (
                <ol className="group list">
                  {playlist.songs.map((song, i) => (
                    <li key={`${song.title}-${song.artist}-${i}`}>
                      <a className="song" href={songLink(song)} target="_blank" rel="noreferrer">
                        {song.spotify?.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img className="art" src={song.spotify.image} alt="" loading="lazy" />
                        ) : (
                          <span className="art art-empty">{i + 1}</span>
                        )}
                        <span className="song-info">
                          <span className="song-title">{song.title}</span>
                          <span className="song-artist">{song.artist}</span>
                          <span className="song-reason">
                            <span className={`badge badge-${song.source}`}>{SOURCE_LABELS[song.source as Source]}</span>
                            {song.reason}
                          </span>
                        </span>
                        <svg className="chevron" width="8" height="14" viewBox="0 0 8 14" aria-hidden>
                          <path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                      </a>
                    </li>
                  ))}
                </ol>
              )}
              <p className="group-footer">
                {playlist.description}
                {playlist.notes.length > 0 && <> {playlist.notes.join(" ")}</>}
              </p>

              {playlist.songs.length > 0 && (
                <div className="actions">
                  {spotifySaveEnabled && resolved > 0 && (
                    <button
                      className="primary spotify-button"
                      disabled={save.status === "saving"}
                      onClick={() => saveToSpotify(playlist)}
                    >
                      {save.status === "saving" ? <span className="spinner" aria-label="Saving" /> : "Save to Spotify"}
                    </button>
                  )}
                  <button className="secondary" onClick={() => copyLinks(playlist)}>
                    {copied ? "Copied!" : "Copy Spotify Links"}
                  </button>
                  {save.status === "saved" && (
                    <a className="saved" href={save.url} target="_blank" rel="noreferrer">
                      Saved to your library. Open in Spotify ›
                    </a>
                  )}
                  {save.status === "error" && <p className="error">{save.message}</p>}
                  <p className="hint">Paste the links into a Spotify playlist on desktop to add them all at once.</p>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {analysis && <KoiPortal />}

      <h2 className="group-title">Feel, make &amp; play</h2>
      <nav className="features" aria-label="More in Melodrip">
        <Link href="/soul" className="feature-link">
          <span className="feature-icon">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.jpg" alt="" />
          </span>
          <span className="feature-text">
            <span className="feature-tag">Feel</span>
            <span className="feature-title">Soul</span>
            <span className="feature-sub">A train window, a meditation space among the stars, a reading room, and music for hard feelings</span>
          </span>
          <Chevron />
        </Link>
        <Link href="/beats" className="feature-link">
          <span className="feature-icon beats" aria-hidden>
            <svg width="34" height="34" viewBox="0 0 34 34">
              {[13, 9, 5].map((r, k) => (
                <circle key={r} cx="17" cy="17" r={r} fill="none" stroke={["#9b8cff", "#ff8fd8", "#7fd6ff"][k]} strokeOpacity="0.5" />
              ))}
              {[0, 90, 180, 270, 45, 225].map((a, k) => {
                const r = k < 4 ? 13 : 9;
                const x = 17 + r * Math.sin((a * Math.PI) / 180);
                const y = 17 - r * Math.cos((a * Math.PI) / 180);
                return <circle key={a} cx={x} cy={y} r="2.2" fill={k < 4 ? "#9b8cff" : "#ff8fd8"} />;
              })}
              <circle cx="17" cy="17" r="2.6" fill="#fff" opacity="0.9" />
            </svg>
          </span>
          <span className="feature-text">
            <span className="feature-tag">Make</span>
            <span className="feature-title">Beat Lab</span>
            <span className="feature-sub">Pop a glowing drum ring; an on-device AI fills in the groove</span>
          </span>
          <Chevron />
        </Link>
        <Link href="/bounce" className="feature-link">
          <span className="feature-icon bounce" aria-hidden>
            <svg width="36" height="36" viewBox="0 0 36 36">
              <ellipse cx="18" cy="18" rx="15" ry="10" fill="none" stroke="#ff46be" strokeWidth="1.6" />
              {[-0.6, -0.3, 0, 0.3, 0.6].map((a, k) => (
                <line key={a} x1="7" y1="18" x2={18 + 15 * Math.cos(a + Math.PI / 2 - 1.57)} y2={18 + 10 * Math.sin(a)} stroke={["#ff2d75", "#ffb03d", "#ffe066", "#3dd6ff", "#a78bff"][k]} strokeWidth="1" />
              ))}
              <circle cx="7" cy="18" r="1.8" fill="#ffd666" />
              <circle cx="29" cy="18" r="1.8" fill="#ffd666" />
            </svg>
          </span>
          <span className="feature-text">
            <span className="feature-tag">Play · motion</span>
            <span className="feature-title">Bounce</span>
            <span className="feature-sub">Glowing balls multiply, bounce and always meet again; every bounce is a note</span>
          </span>
          <Chevron />
        </Link>
        <Link href="/lab" className="feature-link">
          <span className="feature-icon galaxy" aria-hidden>🔭</span>
          <span className="feature-text">
            <span className="feature-tag">Play · space</span>
            <span className="feature-title">Space Lab</span>
            <span className="feature-sub">Real NASA space sounds, magic buttons and the Star Coaster</span>
          </span>
          <Chevron />
        </Link>
        <Link href="/wheel" className="feature-link">
          <span className="feature-icon galaxy" aria-hidden>🎡</span>
          <span className="feature-text">
            <span className="feature-tag">Learn</span>
            <span className="feature-title">Wave Wheel</span>
            <span className="feature-sub">Hear every waveform, then play memory and guessing games</span>
          </span>
          <Chevron />
        </Link>
        <Link href="/planets" className="feature-link">
          <span className="feature-icon planets" aria-hidden>🪐</span>
          <span className="feature-text">
            <span className="feature-tag">Play · for kids</span>
            <span className="feature-title">Sound Planets</span>
            <span className="feature-sub">Animal planets sing as they orbit the sun</span>
          </span>
          <Chevron />
        </Link>
      </nav>

      <footer className="footnote">Playlists from TikTok, Last.fm, Genius, Deezer &amp; lyrics · curated by Claude<br />Soul, Beat Lab &amp; Planets run entirely on your phone</footer>
    </main>
  );
}
