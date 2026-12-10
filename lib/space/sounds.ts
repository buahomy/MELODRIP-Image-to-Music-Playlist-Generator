// Space sounds: NASA Chandra X-ray Observatory "sonifications", where telescope
// data is turned into sound. NASA and the Chandra X-ray Center assert no
// copyright on these and ask for acknowledgement; they don't endorse Melodrip.
// Credit: NASA/CXC/SAO/K. Arcand, SYSTEM Sounds (M. Russo, A. Santaguida).

export type SpaceSound = { id: string; name: string; emoji: string; kid: string; color: string };

export const SPACE_SOUNDS: SpaceSound[] = [
  { id: "galactic", name: "Galaxy Centre", emoji: "🌌", kid: "The middle of our Milky Way, where a giant black hole lives", color: "#b388ff" },
  { id: "m82", name: "Baby Stars: M82", emoji: "✨", kid: "A galaxy making new stars super fast", color: "#ff8fd8" },
  { id: "orion", name: "Baby Stars: Orion", emoji: "🌟", kid: "A star nursery you can see from Earth", color: "#ffc27a" },
  { id: "rho", name: "Baby Stars: Rho Oph", emoji: "🍼", kid: "The closest place where stars are being born", color: "#7fd6ff" },
  { id: "m16", name: "Pillars of Creation", emoji: "🏛️", kid: "Tall towers of gas where stars hatch", color: "#ffd25a" },
  { id: "casa", name: "Star Explosion", emoji: "💥", kid: "What's left after a big star blew up", color: "#ff6b8b" },
  { id: "crab", name: "Crab Nebula", emoji: "🦀", kid: "A spinning star at the heart of a cloud", color: "#ff9f5a" },
  { id: "perseus", name: "Black Hole Hum", emoji: "🕳️", kid: "Real waves from a black hole, made 144 quadrillion times higher so we can hear them", color: "#8d94ff" },
  { id: "m87", name: "M87 Black Hole", emoji: "🌀", kid: "A black hole shooting a jet across space", color: "#6aa8ff" },
  { id: "bullet", name: "Bullet Cluster", emoji: "💫", kid: "Two groups of galaxies crashing together", color: "#c070ff" },
  { id: "stephansquintet", name: "Five Galaxies", emoji: "🖐️", kid: "Five galaxies dancing close together", color: "#7ee08a" },
  { id: "sn87a", name: "Supernova Ring", emoji: "💍", kid: "A glowing ring from a star that exploded", color: "#5ad2c8" },
  { id: "ngc6543", name: "Cat's Eye", emoji: "🐱", kid: "A dying star that looks like a cat's eye", color: "#e07bff" },
  { id: "m51", name: "Whirlpool Galaxy", emoji: "🌊", kid: "A spiral galaxy like a swirling whirlpool", color: "#6ad0ff" },
  { id: "jellyfish", name: "Jellyfish Nebula", emoji: "🪼", kid: "Star leftovers floating like a jellyfish", color: "#ff8fd8" },
  { id: "tycho", name: "Tycho's Star", emoji: "🔭", kid: "A star explosion seen 450 years ago", color: "#ffd666" },
];

export const SPACE_CREDIT =
  "Space sounds: NASA Chandra X-ray Observatory sonifications. Credit: NASA/CXC/SAO/K. Arcand, SYSTEM Sounds (M. Russo, A. Santaguida). NASA does not endorse this app.";

const cache = new Map<string, Promise<AudioBuffer>>();
export function loadSpace(ctx: AudioContext, id: string) {
  let p = cache.get(id);
  if (!p) {
    p = fetch(`/space/${id}.m4a`)
      .then((r) => r.arrayBuffer())
      .then((d) => new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(d, res, rej)));
    cache.set(id, p);
  }
  return p;
}

/** Loudness over time (0..1), used to build the coaster track from a sound. */
export function envelope(buf: AudioBuffer, points: number) {
  const ch = buf.getChannelData(0);
  const step = Math.floor(ch.length / points);
  const out = new Float32Array(points);
  let max = 0;
  for (let i = 0; i < points; i++) {
    let sum = 0;
    for (let j = i * step; j < (i + 1) * step; j += 16) sum += ch[j] * ch[j];
    out[i] = Math.sqrt(sum / (step / 16));
    max = Math.max(max, out[i]);
  }
  // smooth so the track rolls instead of jitters
  const sm = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    let s = 0, n = 0;
    for (let k = -4; k <= 4; k++) {
      const v = out[i + k];
      if (v !== undefined) { s += v; n++; }
    }
    sm[i] = s / n / (max || 1);
  }
  return sm;
}
