"use client";

import { useEffect, useMemo, useState } from "react";
import { elementFx } from "@/lib/elements/fx";
import { hasTrack, onTracksChange, pickTrack, scanTracks, TrackPlayer } from "@/lib/tracks";

// The Water element: an 8-bar loop of your water track, played in-app with Web
// Audio while Water is on (soft or strong). If the track isn't on this device
// yet, a small card asks for it once; after that it just plays.

export function WaterPlayer() {
  const player = useMemo(() => new TrackPlayer(), []);
  const [level, setLevel] = useState(0);
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    void scanTracks();
    const off = onTracksChange(() => setReady(hasTrack("water")));
    const update = () => setLevel(elementFx.water);
    update();
    const off2 = elementFx.subscribe(update);
    return () => {
      off();
      off2();
      player.stop(0.2);
    };
  }, [player]);

  useEffect(() => {
    if (!level) {
      player.stop();
      setMissing(false);
      return;
    }
    const vol = level >= 1 ? 0.9 : 0.45;
    if (player.playing === "water") {
      player.setVolume(vol);
      return;
    }
    void player.play("water", vol).then((ok) => setMissing(!ok));
  }, [level, player, ready]);

  if (!level || !missing) return null;
  return (
    <div className="water-card" role="region" aria-label="Water element">
      <div className="water-head">
        <span>💧 Water</span>
        <button onClick={() => elementFx.stopWater()} aria-label="Turn water off">✕</button>
      </div>
      <p className="water-tap">Add your water track once and it plays here from now on.</p>
      <button className="water-add" onClick={() => void pickTrack("water")}>Choose track</button>
    </div>
  );
}
