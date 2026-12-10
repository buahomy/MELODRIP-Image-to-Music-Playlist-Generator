// Your own music tracks, played inside the app with Web Audio (no third-party
// player). A track comes from one of two places:
//   1. this device: picked once from Files and kept in IndexedDB, or
//   2. public/private-audio/ when running locally (that folder is git-ignored,
//      so these recordings are never committed or deployed).
// Water loops an exact musical region, sample-accurate, so it never clicks.

import { resumeOnReturn, setPlaybackAudioSession } from "@/lib/therapy/ios";

export type TrackKey = "water" | "creativity";
export const TRACKS: Record<TrackKey, { file: string; loop?: [number, number] }> = {
  // 130 BPM: downbeat at 12.540 s, 32 beats (8 bars) later at 27.310 s
  water: { file: "water.wav", loop: [12.54, 27.31] },
  creativity: { file: "creativity.wav" },
};

const DB = "melodrip-tracks";
const STORE = "files";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbGet(key: string): Promise<Blob | null> {
  try {
    const d = await db();
    return await new Promise((resolve) => {
      const r = d.transaction(STORE).objectStore(STORE).get(key);
      r.onsuccess = () => resolve((r.result as Blob) ?? null);
      r.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}
async function idbPut(key: string, blob: Blob) {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// what's available, known synchronously so a tap can open the file picker right away
const available: Partial<Record<TrackKey, boolean>> = {};
const listeners = new Set<() => void>();
export const onTracksChange = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const hasTrack = (k: TrackKey) => !!available[k];

/** Look for each track on this device or in the local folder. Call once on load. */
export async function scanTracks() {
  await Promise.all(
    (Object.keys(TRACKS) as TrackKey[]).map(async (k) => {
      if (await idbGet(k)) available[k] = true;
      else {
        try {
          const r = await fetch(`/private-audio/${TRACKS[k].file}`, { method: "HEAD" });
          available[k] = r.ok;
        } catch {
          available[k] = false;
        }
      }
    })
  );
  listeners.forEach((fn) => fn());
}

/** Open the file picker (must run inside a tap) and keep the chosen file on this device. */
export function pickTrack(k: TrackKey): Promise<boolean> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "audio/*,.wav,.m4a,.mp3";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(false);
      await idbPut(k, f);
      buffers.delete(k);
      available[k] = true;
      listeners.forEach((fn) => fn());
      resolve(true);
    };
    input.click();
  });
}

const buffers = new Map<TrackKey, Promise<AudioBuffer | null>>();
function loadBuffer(ctx: AudioContext, k: TrackKey) {
  let p = buffers.get(k);
  if (!p) {
    p = (async () => {
      let data: ArrayBuffer | null = null;
      const blob = await idbGet(k);
      if (blob) data = await blob.arrayBuffer();
      else {
        const r = await fetch(`/private-audio/${TRACKS[k].file}`).catch(() => null);
        if (r?.ok) data = await r.arrayBuffer();
      }
      if (!data) return null;
      return await new Promise<AudioBuffer | null>((resolve) => ctx.decodeAudioData(data!, resolve, () => resolve(null)));
    })();
    buffers.set(k, p);
  }
  return p;
}

/** Plays one track at a time, looping its region if it has one, with smooth fades. */
export class TrackPlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  private volume = 0.9;
  playing: TrackKey | null = null;
  startedAt = 0;
  offset = 0;

  private ensure() {
    if (this.ctx) return this.ctx;
    setPlaybackAudioSession();
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = (this.ctx = new AC());
    resumeOnReturn(() => this.ctx);
    this.gain = c.createGain();
    this.gain.gain.value = 0.0001;
    this.gain.connect(c.destination);
    return c;
  }

  /** Start a track; resolves false if it isn't on this device yet. */
  async play(k: TrackKey, volume = this.volume, loopWhole = true): Promise<boolean> {
    const c = this.ensure();
    void c.resume();
    this.stop(0.15);
    this.playing = k;
    const buf = await loadBuffer(c, k);
    if (!buf || this.playing !== k) return !!buf;
    const src = c.createBufferSource();
    src.buffer = buf;
    const region = TRACKS[k].loop;
    src.loop = !!region || loopWhole;
    if (region) {
      src.loopStart = region[0];
      src.loopEnd = region[1];
    }
    src.connect(this.gain!);
    this.offset = region ? region[0] : 0;
    src.start(c.currentTime + 0.02, this.offset);
    this.startedAt = c.currentTime + 0.02;
    this.src = src;
    this.setVolume(volume, 0.4);
    return true;
  }

  setVolume(v: number, fade = 0.2) {
    this.volume = v;
    if (this.gain && this.ctx) {
      this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.gain.gain.setTargetAtTime(Math.max(0.0001, v), this.ctx.currentTime, fade / 3);
    }
  }

  stop(fade = 0.6) {
    const src = this.src;
    this.src = null;
    this.playing = null;
    if (!src || !this.ctx || !this.gain) return;
    const now = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setTargetAtTime(0.0001, now, fade / 3);
    try {
      src.stop(now + fade + 0.05);
    } catch {}
  }
}
