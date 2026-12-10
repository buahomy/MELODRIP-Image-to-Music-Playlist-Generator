// The Present sound library: wellbeing sounds grouped the way people look for
// them. Synthesised soundscapes (each layer gets its own slider) sit beside
// hand-picked Spotify playlists and YouTube instrumentals, which people found
// warmer than anything generated.

import {
  aeolian, bambooKnock, bells, binaural, birds, bowl, chant, drops, fire, heartbeat, isochronic, noise, pad,
  pureTone, purr, rush, shush, stream, thunder, underwater, waves, wind, womb, type Layer,
} from "./synth";

export type LayerDef = { name: string; layer: Layer; level: number };
export type Tune = { label: string; min: number; max: number; step: number; value: number; unit: string };
export type Sound = {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  headphones?: boolean;
  tune?: Tune; // one adjustable setting that rebuilds the sound
  build: (tune: number) => LayerDef[];
  spotify?: string; // a Spotify playlist id: plays in the embedded Spotify player instead of synthesis
  youtube?: { id: string; start?: number }; // a YouTube video: plays in the embedded YouTube player
  page?: string; // an immersive page to open instead
};
export type Section = { id: string; title: string; blurb: string; emoji: string; sounds: Sound[]; scene?: "headache" | "sleep" };

const L = (name: string, layer: Layer, level = 0.7): LayerDef => ({ name, layer, level });
const BELL_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
const LOW_BELLS = [261.63, 293.66, 329.63, 392, 440];

// shared sounds that appear in more than one section
const catPurr: Sound = {
  id: "cat-purr", name: "Cat Purr", emoji: "🐈", blurb: "A content cat curled up beside you",
  build: () => [L("Purr", purr, 0.8), L("Room", noise("brown", { type: "lowpass", freq: 300 }), 0.15)],
};
const binauralBeats: Sound = {
  id: "binaural", name: "Binaural Beats", emoji: "🎧", blurb: "A slightly different tone in each ear; mix the brainwave bands",
  headphones: true,
  build: () => [
    L("Delta 2 Hz · deep sleep", binaural(110, 2), 0),
    L("Theta 6 Hz · dreamy", binaural(150, 6), 0.5),
    L("Alpha 10 Hz · calm focus", binaural(200, 10), 0.4),
    L("Beta 18 Hz · alert", binaural(250, 18), 0),
    L("Gamma 40 Hz · sharp", binaural(300, 40), 0),
    L("Pink noise bed", noise("pink", { type: "lowpass", freq: 2000 }), 0.25),
  ],
};
const singingBowls: Sound = {
  id: "singing-bowls", name: "Singing Bowls", emoji: "🥣", blurb: "Warm bowls ringing into each other",
  build: () => [L("Low bowl", bowl(108), 0.7), L("High bowl", bowl(162), 0.35), L("Chimes", bells(BELL_SCALE, 0.12, 6), 0.3)],
};
/** A Spotify playlist shown as a library tile. */
const sp = (id: string, name: string, emoji: string, blurb: string, playlist: string): Sound => ({ id, name, emoji, blurb, spotify: playlist, build: () => [] });

export const SECTIONS: Section[] = [
  {
    id: "emotions", title: "Emotional Struggles", emoji: "🫂", blurb: "Music that sits with you through the hard feelings",
    sounds: [
      sp("emo-anxiety", "Anxiety", "😰", "Music to settle a racing nervous system", "1s2WRze3Iic7gKzwMr7Bqk"),
      sp("emo-overthinking", "Overthinking", "🌀", "Soft sound to quiet the loop in your head", "5WguHLPgCRREOhDTlmZbcO"),
      sp("emo-burnout", "Burnout", "🪫", "Slow, gentle music for when you're running on empty", "7BbH27WnODKIQKEYyoTbTj"),
      sp("emo-grief", "Grief", "🕊️", "Room to miss someone and let it move through", "4ZhCesl1hO8x6ah0NhO90v"),
      sp("emo-heartbreak", "Heartbreak", "❤️‍🩹", "Songs for healing a broken heart", "0RUGDMTjY9ytAjndx1AIIC"),
      sp("emo-anger", "Anger", "😤", "Come down after an argument", "162T02u3mHElLURSpp9e8G"),
      sp("emo-lonely", "Loneliness", "🌙", "Comfort for the nights you feel alone", "24T4KhIzrQKeS96w8YrQUA"),
      sp("emo-selfworth", "Self-Worth", "💗", "Self-love and healing", "2uwtpyrnouIWmZ6mPBwI7r"),
    ],
  },
  {
    id: "anxiety", title: "Stress & Anxiety Relief", emoji: "🫶", blurb: "Slow down a racing mind", scene: "sleep",
    sounds: [
      { id: "ocean-breath", name: "Ocean Breath", emoji: "🌊", blurb: "Waves timed to a slow 10-second breath",
        build: () => [L("Waves", waves(10), 0.85), L("Spray", noise("white", { type: "highpass", freq: 6000 }), 0.06), L("Gulls far away", birds, 0)] },
      { id: "healing-stream", name: "Healing Stream", emoji: "🌿", blurb: "A forest brook with birdsong",
        build: () => [L("Brook", stream, 0.65), L("Birds", birds, 0.3), L("Leaves", wind(900), 0.15)] },
      catPurr,
      { id: "night-rain", name: "Night Rain", emoji: "🌧️", blurb: "Soft rain, far-off thunder, slow breaths",
        build: () => [L("Rain", rush(1600, 0.5), 0.5), L("Drops", drops(25), 0.4), L("Thunder", thunder, 0.4)] },
      { id: "safe-place", name: "Safe Place", emoji: "🏡", blurb: "A warm chord, a soft fire, birds outside",
        build: () => [L("Warm chord", pad([130.81, 196, 261.63, 329.63]), 0.5), L("Fire", fire, 0.25), L("Birds", birds, 0.2)] },
    ],
  },
  {
    id: "meditation", title: "Meditation & Relaxation", emoji: "🪷", blurb: "Settle into a deeper state of calm", scene: "headache",
    sounds: [
      sp("med-deep", "Deep Meditation", "🔮", "A long, slow playlist to sink into", "55unq9A4wyFt7uYbfLyFsV"),
      singingBowls,
      { id: "deep-chant", name: "Deep Chant", emoji: "🕉️", blurb: "A low, steady Om to breathe along with",
        build: () => [L("Low voice", chant(98), 0.8), L("Higher voice", chant(147), 0.25), L("Bowl", bowl(98), 0.2)] },
      { id: "temple-bells", name: "Temple Bells", emoji: "🔔", blurb: "Bells drifting across a courtyard",
        build: () => [L("Bells", bells(LOW_BELLS, 0.3, 7), 0.7), L("Small chimes", bells(BELL_SCALE, 0.25, 3), 0.25), L("Breeze", wind(500), 0.2)] },
      { id: "zen-garden", name: "Zen Garden", emoji: "🎋", blurb: "A stream, birds and a bamboo fountain",
        build: () => [L("Stream", stream, 0.5), L("Bamboo", bambooKnock, 0.6), L("Birds", birds, 0.3), L("Breeze", wind(700), 0.15)] },
      { id: "aeolian", name: "Wind Harp", emoji: "🌬️", blurb: "Strings singing in the wind",
        build: () => [L("Harp", aeolian, 0.7), L("Wind", wind(450), 0.4)] },
    ],
  },
  {
    id: "therapy", title: "Sound Therapy", emoji: "✨", blurb: "Brainwave tones and healing frequencies",
    sounds: [
      binauralBeats,
      { id: "isochronic", name: "Isochronic Tones", emoji: "〰️", blurb: "Pulsing tones that work without headphones",
        build: () => [L("Theta 6 Hz", isochronic(180, 6), 0.5), L("Alpha 10 Hz", isochronic(220, 10), 0.4), L("Beta 16 Hz", isochronic(260, 16), 0), L("Soft noise", noise("pink", { type: "lowpass", freq: 1500 }), 0.2)] },
      { id: "gamma-40", name: "40 Hertz", emoji: "⚡", blurb: "Gamma-rhythm pulses at 40 per second",
        build: () => [L("40 Hz pulses", isochronic(240, 40), 0.55), L("40 Hz binaural", binaural(200, 40), 0.2), L("Brown noise", noise("brown"), 0.25)] },
      { id: "solfeggio", name: "Solfeggio Tones", emoji: "🎐", blurb: "The nine solfeggio frequencies, to blend",
        build: () => [
          L("174 Hz", pureTone(174), 0), L("285 Hz", pureTone(285), 0), L("396 Hz", pureTone(396), 0.3),
          L("417 Hz", pureTone(417), 0), L("528 Hz", pureTone(528), 0.5), L("639 Hz", pureTone(639), 0),
          L("741 Hz", pureTone(741), 0), L("852 Hz", pureTone(852), 0.2), L("963 Hz", pureTone(963), 0),
        ] },
    ],
  },
  {
    id: "mother", title: "Sounds for Mother & Baby", emoji: "🤱", blurb: "For pregnancy, feeding and getting little ones to sleep",
    sounds: [
      { id: "womb", name: "In the Womb", emoji: "🤰", blurb: "A heartbeat and the deep whoosh babies know",
        build: () => [L("Heartbeat", heartbeat(66), 0.6), L("Whoosh", womb, 0.7)] },
      { id: "shusher", name: "Shusher", emoji: "🤫", blurb: "A steady, gentle \"shhh… shhh…\"",
        build: () => [L("Shhh", shush, 0.75), L("Soft bed", noise("pink", { type: "lowpass", freq: 800 }), 0.2)] },
      sp("mb-lullaby", "Music Box Lullabies", "🎠", "Tinkling lullabies for bedtime", "24hm2TKLYeOjSvOYSkQWZ2"),
      sp("mb-piano", "Baby Sleep Piano", "🎹", "Soft piano to fall asleep to", "7G9llR3j0dNumYLxHAJxmx"),
      sp("mb-pregnancy", "Pregnancy Relaxation", "🌸", "Calm piano and nature for mums-to-be", "6KeVxmlymvSFe2WGnj8WDo"),
      sp("mb-meditation", "Pregnancy Meditation", "🧘‍♀️", "Quiet time to breathe and connect", "2ihK4CUFx3DoTb4DXIkAJ6"),
      { id: "underwater", name: "Underwater", emoji: "🫧", blurb: "Low, muffled, floating sounds",
        build: () => [L("Deep water", underwater, 0.8), L("Slow waves", waves(12), 0.3)] },
      { ...catPurr, id: "mb-purr" },
    ],
  },
];

export const ALL_SOUNDS = new Map(SECTIONS.flatMap((s) => s.sounds.map((x) => [x.id, x] as const)));

// ======================= frequencies for activities =======================
// Tones, playlists and scenes for particular activities. Brainwave associations
// come from sound-healing traditions and early research; effects vary by person.

export type Activity = { id: string; title: string; purpose: string; band: string; emoji: string; sound: Sound };

const act = (id: string, title: string, purpose: string, band: string, emoji: string, build: Sound["build"], extra: Partial<Sound> = {}): Activity => ({
  id, title, purpose, band, emoji, sound: { id: `act-${id}`, name: title, emoji, blurb: purpose, build, ...extra },
});

export const ACTIVITIES: Activity[] = [
  act("meditate", "Meditation", "Step into a quiet space among the stars", "432 → 528 Hz", "🧘",
    () => [L("432 Hz", pureTone(432), 0.55), L("528 Hz", pureTone(528), 0.4), L("Singing bowl", bowl(108), 0.25), L("Soft noise", noise("pink", { type: "lowpass", freq: 900 }), 0.15)],
    { page: "/present/meditate" }),
  act("focus", "Study", "A grand reading room to focus in", "Alpha · 8–12 Hz", "📖", () => [], { page: "/present/study", headphones: true }),
  act("memory", "Memory Boost", "The \"Brain\" playlist for learning and recall", "Spotify", "🧠", () => [], { spotify: "649GtTDvKVAUMTCKoONsJ7" }),
  act("create", "Creativity", "A rising, dreamy instrumental for ideas", "Past Life · instrumental", "🎨", () => [], { youtube: { id: "Mr3hfDrltqg" } }),
  act("journey", "Train Window", "Watch the world go by: golden hour, still water, deep woods, quiet dawn", "4 scenes", "🚆", () => [], { page: "/present/journey" }),
  act("sleep", "Deep Sleep", "Slow everything down for rest and recovery", "Delta · 0.5–4 Hz", "😴",
    () => [L("Delta 2 Hz binaural", binaural(110, 2), 0.45), L("Brown noise", noise("brown"), 0.45), L("Slow waves", waves(12), 0.25)], { headphones: true }),
];

export const STUDY_PLAYLIST = {
  title: "Brain",
  url: "https://open.spotify.com/playlist/649GtTDvKVAUMTCKoONsJ7",
  embed: "https://open.spotify.com/embed/playlist/649GtTDvKVAUMTCKoONsJ7?utm_source=generator&theme=0",
};
export const LIBRARY_PLAYLIST = {
  title: "Dark Academia Library Ambience",
  url: "https://open.spotify.com/playlist/6N9e2NB4Rb12B8ewcpAJe4",
  embed: "https://open.spotify.com/embed/playlist/6N9e2NB4Rb12B8ewcpAJe4?utm_source=generator&theme=0",
};
export const spotifyEmbed = (id: string) => `https://open.spotify.com/embed/playlist/${id}?utm_source=generator&theme=0`;
export const spotifyUrl = (id: string) => `https://open.spotify.com/playlist/${id}`;
export const youtubeEmbed = (id: string, start = 0) =>
  `https://www.youtube-nocookie.com/embed/${id}?start=${start}&playsinline=1&rel=0&modestbranding=1`;

// ======================= mood board =======================

export type Feeling = { id: string; label: string; emoji: string; sounds: string[]; activity?: string };
export const FEELINGS: Feeling[] = [
  { id: "anxious", label: "Anxious", emoji: "😰", sounds: ["emo-anxiety", "ocean-breath", "healing-stream", "cat-purr"], activity: "meditate" },
  { id: "overthinking", label: "Overthinking", emoji: "🌀", sounds: ["emo-overthinking", "ocean-breath", "deep-chant"], activity: "meditate" },
  { id: "stressed", label: "Stressed", emoji: "😣", sounds: ["emo-burnout", "healing-stream", "night-rain", "singing-bowls"], activity: "journey" },
  { id: "burnt-out", label: "Burnt out", emoji: "🪫", sounds: ["emo-burnout", "safe-place", "night-rain"], activity: "journey" },
  { id: "cant-sleep", label: "Can't sleep", emoji: "🥱", sounds: ["night-rain", "ocean-breath", "deep-chant"], activity: "sleep" },
  { id: "sad", label: "Sad", emoji: "😔", sounds: ["emo-grief", "safe-place", "cat-purr"] },
  { id: "grieving", label: "Grieving", emoji: "🕊️", sounds: ["emo-grief", "temple-bells", "safe-place"] },
  { id: "heartbroken", label: "Heartbroken", emoji: "❤️‍🩹", sounds: ["emo-heartbreak", "emo-selfworth", "safe-place"] },
  { id: "angry", label: "Angry", emoji: "😤", sounds: ["emo-anger", "ocean-breath", "deep-chant"] },
  { id: "lonely", label: "Lonely", emoji: "🫂", sounds: ["emo-lonely", "cat-purr", "safe-place"] },
  { id: "low-self-worth", label: "Down on myself", emoji: "💗", sounds: ["emo-selfworth", "safe-place", "healing-stream"] },
  { id: "studying", label: "Studying", emoji: "📚", sounds: ["isochronic", "gamma-40", "binaural"], activity: "focus" },
  { id: "meditate", label: "Want to meditate", emoji: "🧘", sounds: ["med-deep", "singing-bowls", "temple-bells", "deep-chant"], activity: "meditate" },
  { id: "creative", label: "Want ideas", emoji: "💡", sounds: ["aeolian", "zen-garden", "temple-bells"], activity: "create" },
  { id: "happy", label: "Happy", emoji: "😊", sounds: ["zen-garden", "healing-stream", "temple-bells"], activity: "journey" },
  { id: "pregnant", label: "Expecting", emoji: "🤰", sounds: ["mb-pregnancy", "mb-meditation", "womb"] },
  { id: "baby", label: "Baby won't settle", emoji: "👶", sounds: ["womb", "shusher", "mb-lullaby"] },
];

export type MoodColor = { id: string; name: string; hex: string; element: "earth" | "water" | "wind" | "fire"; sounds: string[] };
export const MOOD_COLORS: MoodColor[] = [
  { id: "red", name: "Red", hex: "#ff5a6e", element: "fire", sounds: ["emo-anger", "safe-place"] },
  { id: "orange", name: "Orange", hex: "#ff9f5a", element: "fire", sounds: ["safe-place", "emo-burnout"] },
  { id: "yellow", name: "Yellow", hex: "#ffd25a", element: "wind", sounds: ["zen-garden", "temple-bells"] },
  { id: "green", name: "Green", hex: "#7ee08a", element: "earth", sounds: ["healing-stream", "zen-garden"] },
  { id: "teal", name: "Teal", hex: "#5ad2c8", element: "water", sounds: ["ocean-breath", "healing-stream"] },
  { id: "blue", name: "Blue", hex: "#6aa8ff", element: "water", sounds: ["ocean-breath", "night-rain", "emo-grief"] },
  { id: "purple", name: "Purple", hex: "#b388ff", element: "wind", sounds: ["aeolian", "singing-bowls", "med-deep"] },
  { id: "pink", name: "Pink", hex: "#ff8fd8", element: "earth", sounds: ["cat-purr", "emo-selfworth", "emo-heartbreak"] },
  { id: "grey", name: "Grey", hex: "#9aa0b8", element: "wind", sounds: ["emo-overthinking", "night-rain", "emo-lonely"] },
  { id: "black", name: "Dark", hex: "#3a2f5c", element: "earth", sounds: ["underwater", "deep-chant", "emo-lonely"] },
];

/** Rank library sounds for a mood: feelings count most, then colours, then energy. */
export function recommend(feelings: string[], colors: string[], energy: number) {
  const score = new Map<string, number>();
  const add = (id: string, w: number) => score.set(id, (score.get(id) ?? 0) + w);
  for (const f of FEELINGS.filter((x) => feelings.includes(x.id))) f.sounds.forEach((id, i) => add(id, 3 - i * 0.4));
  for (const c of MOOD_COLORS.filter((x) => colors.includes(x.id))) c.sounds.forEach((id, i) => add(id, 1.2 - i * 0.2));
  // wired → calmer, steadier sounds; drained → gentle lift
  const calming = ["ocean-breath", "deep-chant", "night-rain", "emo-anxiety", "med-deep"];
  const lifting = ["healing-stream", "zen-garden", "temple-bells", "emo-selfworth"];
  if (energy > 0.65) calming.forEach((id) => add(id, (energy - 0.6) * 2));
  if (energy < 0.35) lifting.forEach((id) => add(id, (0.4 - energy) * 2));
  return [...score.entries()]
    .filter(([id]) => ALL_SOUNDS.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => ALL_SOUNDS.get(id)!);
}

export function sectionOf(soundId: string) {
  return SECTIONS.find((s) => s.sounds.some((x) => x.id === soundId))!;
}
