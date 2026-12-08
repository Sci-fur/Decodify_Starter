/**
 * Generates every sound effect and the music loop as small WAV files.
 *
 * Everything is synthesized here, so the audio is 100% original and
 * license-free — no samples, no attribution needed.
 *
 *   npm run audio
 *
 * Outputs to public/audio/. Safe to re-run; files are deterministic.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio');
const SR_SFX = 22050;
const SR_MUSIC = 11025;

/* ------------------------------------------------------------ WAV writer */

function toWav(samples: Float32Array, sampleRate: number): Buffer {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // fmt chunk size
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buf.writeUInt16LE(2, 32); // block align
  buf.writeUInt16LE(16, 34); // bits per sample
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

/* --------------------------------------------------------- synth helpers */

/** Render `seconds` of audio by calling `fn(t, phase01)` per sample. */
function render(seconds: number, fn: (t: number, p: number) => number, sr = SR_SFX): Float32Array {
  const n = Math.floor(seconds * sr);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = fn(i / sr, i / n);
  return out;
}

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function osc(kind: 'sine' | 'square' | 'triangle' | 'saw', freq: number, t: number): number {
  const p = (freq * t) % 1;
  switch (kind) {
    case 'sine':
      return Math.sin(p * Math.PI * 2);
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'triangle':
      return p < 0.5 ? p * 4 - 1 : 3 - p * 4;
    case 'saw':
      return p * 2 - 1;
  }
}

/** Simple attack/decay envelope: fast attack, exponential-ish decay. */
function env(p: number, attack = 0.02, release = 0.25): number {
  if (p < attack) return p / attack;
  const d = 1 - (p - attack) / Math.max(1e-6, 1 - attack - release);
  return Math.max(0, Math.min(1, d));
}

function noise(): number {
  return Math.random() * 2 - 1;
}

function mix(...parts: Float32Array[]): Float32Array {
  const n = Math.max(...parts.map((p) => p.length));
  const out = new Float32Array(n);
  for (const part of parts) for (let i = 0; i < part.length; i++) out[i] += part[i];
  return out;
}

function place(base: Float32Array, offsetSec: number, part: Float32Array, gain = 1, sr = SR_SFX): void {
  const off = Math.floor(offsetSec * sr);
  for (let i = 0; i < part.length && off + i < base.length; i++) base[off + i] += part[i] * gain;
}

function normalize(samples: Float32Array, peak = 0.85): Float32Array {
  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  if (max === 0) return samples;
  const k = peak / max;
  for (let i = 0; i < samples.length; i++) samples[i] *= k;
  return samples;
}

/* --------------------------------------------------------------- SFX */

const sfx: Record<string, () => Float32Array> = {
  // Quick upward chirp.
  jump: () =>
    render(0.14, (t, p) => {
      const f = 280 + 620 * (t / 0.14);
      return osc('square', f, t) * env(p, 0.01, 0.35) * 0.5;
    }),

  // Two-note "ding".
  coin: () =>
    mix(
      render(0.09, (t, p) => osc('sine', midi(83), t) * env(p, 0.005, 0.3) * 0.7),
      shift(render(0.16, (t, p) => osc('sine', midi(88), t) * env(p, 0.005, 0.3) * 0.7), 0.07),
    ),

  // Stomp: low thud + noise crunch.
  stomp: () =>
    mix(
      render(0.16, (t, p) => {
        const f = 160 * Math.exp(-t * 18) + 55;
        return (osc('sine', f, t) * 0.8 + osc('triangle', f * 0.5, t) * 0.3) * env(p, 0.004, 0.3);
      }),
      render(0.08, (t, p) => noise() * Math.exp(-t * 40) * env(p, 0.002, 0.5) * 0.5),
    ),

  // Spring boing: pitch dives then springs back up.
  spring: () =>
    render(0.32, (t) => {
      const f = 180 + 700 * Math.abs(Math.sin(t * 14)) * Math.exp(-t * 4);
      return (osc('sine', f, t) * 0.7 + osc('triangle', f * 2, t) * 0.2) * Math.exp(-t * 5);
    }),

  // Hurt: short descending buzz.
  hurt: () =>
    render(0.18, (t, p) => {
      const f = 240 - 120 * (t / 0.18);
      return (osc('saw', f, t) * 0.5 + osc('square', f * 0.5, t) * 0.3) * env(p, 0.005, 0.3);
    }),

  // Death: long descending sweep.
  death: () =>
    render(0.55, (t, p) => {
      const f = 320 * Math.exp(-t * 3.2) + 50;
      return (osc('square', f, t) * 0.4 + osc('saw', f * 0.5, t) * 0.3) * env(p, 0.01, 0.45);
    }),

  // Victory sting: rising arpeggio.
  win: () => {
    const out = render(0.9, () => 0);
    const notes = [72, 76, 79, 84, 88]; // C5 E5 G5 C6 E6
    notes.forEach((n, i) => {
      place(
        out,
        i * 0.11,
        render(0.3, (t, p) => (osc('square', midi(n), t) * 0.4 + osc('sine', midi(n), t) * 0.5) * env(p, 0.008, 0.35)),
        1,
      );
    });
    return out;
  },

  // UI click.
  click: () =>
    render(0.05, (t, p) => osc('sine', 1150, t) * env(p, 0.003, 0.5) * 0.6),

  // NPC dialogue blip.
  talk: () =>
    render(0.07, (t, p) => osc('square', 640, t) * env(p, 0.004, 0.4) * 0.35),
};

/** Pad `part` with `ms` of leading silence. */
function shift(part: Float32Array, seconds: number, sr = SR_SFX): Float32Array {
  const out = new Float32Array(part.length + Math.floor(seconds * sr));
  out.set(part, Math.floor(seconds * sr));
  return out;
}

/* --------------------------------------------------------------- music */

/**
 * 4-bar chiptune loop in C major (I–V–vi–IV), 100 BPM.
 * Rendered at 11025 Hz mono — small file, crunchy square-wave lead.
 */
function music(): Float32Array {
  const sr = SR_MUSIC;
  const bpm = 100;
  const beat = 60 / bpm;
  const bars = 4;
  const total = beat * 4 * bars;
  const out = new Float32Array(Math.floor(total * sr));

  // [bar] -> bass root (midi) and chord tones for the lead register
  const prog: Array<{ root: number; fifth: number }> = [
    { root: 48, fifth: 55 }, // C
    { root: 43, fifth: 50 }, // G
    { root: 45, fifth: 52 }, // Am
    { root: 41, fifth: 48 }, // F
  ];

  // Lead melody: [bar][beatOffset, midiNote, beats]
  const lead: Array<[number, number, number]>[] = [
    [
      [0, 76, 0.5], [0.5, 79, 0.5], [1, 84, 1], [2, 83, 0.5], [2.5, 79, 0.5], [3, 76, 1],
    ],
    [
      [0, 71, 0.5], [0.5, 74, 0.5], [1, 79, 1], [2, 81, 0.5], [2.5, 79, 0.5], [3, 74, 1],
    ],
    [
      [0, 69, 0.5], [0.5, 72, 0.5], [1, 76, 1], [2, 81, 0.5], [2.5, 79, 0.5], [3, 77, 1],
    ],
    [
      [0, 65, 0.5], [0.5, 69, 0.5], [1, 72, 1], [2, 77, 0.5], [2.5, 76, 0.5], [3, 74, 1],
    ],
  ];

  const note = (midiNote: number, start: number, dur: number, kind: 'square' | 'triangle', gain: number) => {
    const n = Math.floor(dur * sr);
    const part = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const p = i / n;
      // percussive envelope: fast attack, hold, quick release at note end
      const a = Math.min(1, t / 0.008);
      const r = Math.min(1, (dur - t) / 0.03);
      part[i] = osc(kind, midi(midiNote), t) * a * Math.min(1, r) * gain;
    }
    place(out, start, part, 1, sr);
  };

  for (let bar = 0; bar < bars; bar++) {
    const barStart = bar * 4 * beat;
    const chord = prog[bar];
    // Bass: root on beat 0, fifth on beat 2 (each ~1.8 beats).
    note(chord.root, barStart, beat * 1.8, 'triangle', 0.5);
    note(chord.fifth, barStart + beat * 2, beat * 1.8, 'triangle', 0.45);
    // Lead melody.
    for (const [off, m, d] of lead[bar]) {
      note(m, barStart + off * beat, d * beat * 0.92, 'square', 0.16);
    }
    // Hats: tiny noise tick on the offbeats.
    for (const off of [0.5, 1.5, 2.5, 3.5]) {
      const n = Math.floor(0.03 * sr);
      const part = new Float32Array(n);
      for (let i = 0; i < n; i++) part[i] = noise() * Math.exp(-(i / sr) * 120) * 0.05;
      place(out, barStart + off * beat, part, 1, sr);
    }
  }

  // Gentle fades at the loop seam so the wrap doesn't click.
  const fade = Math.floor(0.015 * sr);
  for (let i = 0; i < fade; i++) {
    const g = i / fade;
    out[i] *= g;
    out[out.length - 1 - i] *= g;
  }

  return normalize(out, 0.7);
}

/* ---------------------------------------------------------------- main */

mkdirSync(OUT, { recursive: true });

for (const [key, fn] of Object.entries(sfx)) {
  const file = join(OUT, `${key}.wav`);
  writeFileSync(file, toWav(normalize(fn()), SR_SFX));
  console.log(`wrote ${file}`);
}

const musicFile = join(OUT, 'music.wav');
writeFileSync(musicFile, toWav(music(), SR_MUSIC));
console.log(`wrote ${musicFile}`);
