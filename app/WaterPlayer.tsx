"use client";

import { useEffect, useRef, useState } from "react";
import { WATER_CLIP, elementFx } from "@/lib/elements/fx";

// The Water element: a looping 15-second clip (0:12–0:27) of the "How You Like
// That" instrumental, played by YouTube's own embedded player so the music is
// licensed through YouTube. It appears as a small floating card while Water is
// on, with volume set by soft / strong. iPhones may ask for one tap on the card
// to start sound, because Safari only lets a tap inside the player unmute it.

type YTPlayer = {
  playVideo(): void; pauseVideo(): void; seekTo(s: number, allow: boolean): void; setVolume(v: number): void;
  getCurrentTime(): number; getPlayerState(): number; unMute(): void; destroy(): void;
};
type YTNamespace = { Player: new (el: HTMLElement, opts: object) => YTPlayer };
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

let apiPromise: Promise<YTNamespace> | null = null;
function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
  });
  return apiPromise;
}

export function WaterPlayer() {
  const [level, setLevel] = useState(0);
  const [needsTap, setNeedsTap] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const levelRef = useRef(0);

  useEffect(() => {
    const update = () => setLevel(elementFx.water);
    update();
    return elementFx.subscribe(update);
  }, []);

  useEffect(() => {
    levelRef.current = level;
    if (!level) {
      player.current?.destroy();
      player.current = null;
      setNeedsTap(false);
      return;
    }
    if (player.current) {
      player.current.setVolume(level >= 1 ? 90 : 45);
      return;
    }
    let loop = 0;
    let cancelled = false;
    void loadApi().then((YT) => {
      if (cancelled || !host.current) return;
      const mount = document.createElement("div");
      host.current.replaceChildren(mount);
      player.current = new YT.Player(mount, {
        videoId: WATER_CLIP.id,
        width: "100%",
        height: "100%",
        playerVars: { start: WATER_CLIP.start, end: WATER_CLIP.end, autoplay: 1, playsinline: 1, controls: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: (e: { target: YTPlayer }) => {
            e.target.setVolume(levelRef.current >= 1 ? 90 : 45);
            e.target.unMute();
            e.target.playVideo();
            // if the browser blocked sound, ask for a tap on the player
            window.setTimeout(() => setNeedsTap(e.target.getPlayerState() !== 1), 1500);
          },
          onStateChange: (e: { data: number; target: YTPlayer }) => {
            if (e.data === 1) setNeedsTap(false);
            if (e.data === 0) e.target.seekTo(WATER_CLIP.start, true); // ended at 0:27: loop back
          },
        },
      });
      // belt and braces: keep it inside the 0:12–0:27 window
      loop = window.setInterval(() => {
        const p = player.current;
        // the API object exists before the player is ready; skip until its methods appear
        if (p && typeof p.getCurrentTime === "function" && p.getCurrentTime() >= WATER_CLIP.end - 0.15) p.seekTo(WATER_CLIP.start, true);
      }, 200);
    });
    return () => {
      cancelled = true;
      clearInterval(loop);
    };
  }, [level]);

  if (!level) return null;
  return (
    <div className="water-card" role="region" aria-label="Water element: How You Like That instrumental">
      <div className="water-head">
        <span>💧 Water · {level >= 1 ? "strong" : "soft"}</span>
        <button onClick={() => elementFx.stopWater()} aria-label="Stop water">✕</button>
      </div>
      <div ref={host} className="water-video" />
      {needsTap && <p className="water-tap">Tap play in the video to hear it</p>}
    </div>
  );
}
