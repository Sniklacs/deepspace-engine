#!/usr/bin/env bun
/**
 * audio-measure — spectral/layer accounting for the battle explosion recipe.
 *
 * Nobody on this crew can hear the build, so depth is proven on paper:
 * every recipe (the LEGACY transcription below and the live
 * explosionParams() in game/war/battle-sfx.ts) is reduced to layer
 * descriptors and measured the same way:
 *
 *   layers     — distinct sound-producing layers in one event
 *   duration   — last layer end (s)
 *   fMin       — lowest frequency any layer reaches (Hz)
 *   lowShare   — share of total layer energy (Σ peakGain²) whose spectrum
 *                sits below 120 Hz, each layer weighted by the fraction of
 *                its log-frequency span under 120 Hz (osc sweeps), its
 *                lowpass corner (noise LP), or its band (noise BP/HP:
 *                HP ≈ 0, BP by its passband span)
 *   variation  — across seeds at fixed geometry: max |Δ| of the core
 *                parameters (sub start freq, body freq, tail duration,
 *                noise offset, pan). The legacy recipe is constant by
 *                construction — its row is the "before" picture.
 *
 * Run: bun run scripts/audio-measure.ts
 */
import { blastGain, blastCutoff } from "../src/game/war/battle-sfx";

interface LayerDesc {
  name: string;
  fLo: number; // lowest freq the layer's energy reaches
  fHi: number; // highest
  gain: number; // peak linear gain
  delay: number;
  dur: number;
}

const lfFrac = (l: LayerDesc): number => {
  if (l.fHi <= 120) return 1;
  if (l.fLo >= 120) return 0;
  return Math.log(120 / l.fLo) / Math.log(l.fHi / l.fLo);
};

function measure(layers: LayerDesc[]) {
  const totalE = layers.reduce((s, l) => s + l.gain * l.gain, 0);
  const lowE = layers.reduce((s, l) => s + l.gain * l.gain * lfFrac(l), 0);
  return {
    layers: layers.length,
    duration: Math.max(...layers.map((l) => l.delay + l.dur)),
    fMin: Math.min(...layers.map((l) => l.fLo)),
    lowShare: totalE > 0 ? lowE / totalE : 0,
  };
}

// ---------------------------------------------------------------------------
// LEGACY recipe — transcribed 1:1 from battle-sfx.ts explosion() constants
// as of commit 3cf8fca (the pre-depth-pass build). Small blast, ground cam
// off. The noise source always started at buffer offset 0 and every core
// frequency was a literal constant, so at a fixed distance every repeat
// was the same sound (only the big-blast debris crackle used Math.random).
// ---------------------------------------------------------------------------
function legacyExplosion(dist01: number, big: boolean): LayerDesc[] {
  const g = blastGain(dist01, false) * (big ? 1.35 : 1);
  const cutoff = blastCutoff(dist01);
  const tailDur = big ? 1.8 : 1.2;
  const layers: LayerDesc[] = [
    // crack — highpassed noise snap
    { name: "crack", fLo: Math.min(6500, Math.max(1200, cutoff * 1.6)), fHi: 12000, gain: Math.min(1, g * 1.05), delay: 0, dur: 0.035 },
    // body — bandpassed noise whoomph
    { name: "body", fLo: Math.min(750, Math.max(180, cutoff * 0.35)) / 1.6, fHi: Math.min(750, Math.max(180, cutoff * 0.35)) * 1.6, gain: Math.min(1, g * 0.9), delay: 0, dur: big ? 0.5 : 0.35 },
    // rumble tail — lowpassed noise
    { name: "tail", fLo: 20, fHi: Math.min(170, Math.max(60, cutoff * 0.12)), gain: Math.min(1, g * 0.7), delay: 0, dur: tailDur },
    // sub-bass pressure sine
    { name: "sub", fLo: 23, fHi: big ? 92 : 82, gain: Math.min(1, g * 0.85), delay: 0, dur: big ? 1.15 : 0.75 },
    // phone-audible 2nd harmonic
    { name: "harmonic", fLo: 46, fHi: 164, gain: Math.min(1, g * 0.32), delay: 0, dur: 0.38 },
  ];
  if (big) {
    // debris crackle — the ONLY randomized part of the legacy recipe
    for (let i = 0; i < 4; i++) {
      layers.push({ name: `debris${i}`, fLo: 900, fHi: 3600, gain: g * 0.13, delay: 0.28 + i * 0.24, dur: 0.09 });
    }
  }
  return layers;
}

const fmt = (n: number, digits = 3) => n.toFixed(digits);

function report(label: string, layers: LayerDesc[]) {
  const m = measure(layers);
  console.log(
    `${label.padEnd(34)} layers=${String(m.layers).padStart(2)}  duration=${fmt(m.duration, 2)}s  fMin=${fmt(m.fMin, 0).padStart(4)}Hz  lowShare=${fmt(m.lowShare)}`,
  );
  return m;
}

console.log("=== BEFORE (legacy recipe, transcribed constants) ===");
report("legacy explosion small @ d=0.05", legacyExplosion(0.05, false));
report("legacy explosion small @ d=0.25", legacyExplosion(0.25, false));
report("legacy explosion small @ d=0.60", legacyExplosion(0.6, false));
report("legacy explosion BIG   @ d=0.25", legacyExplosion(0.25, true));
console.log("legacy pan: 0 for every event, every layer (no panner exists in the file)");
console.log("legacy core variation across repeats: 0 (identical constants, noise restarts at offset 0)");
console.log("legacy tracer distance: gain only — filter freqs constant (far fire not duller)");
console.log("legacy battle space: dry (no reverb/echo send on the battle bus)");

// The AFTER section is appended by the depth pass: it imports the live
// explosionParams() and re-measures the same geometries and seeds.
const mod = await import("../src/game/war/battle-sfx").catch(() => null);
if (mod && typeof (mod as any).explosionParams === "function") {
  const { explosionParams } = mod as any;
  console.log("\n=== AFTER (live explosionParams) ===");
  const toLayers = (p: any): LayerDesc[] => {
    const L: LayerDesc[] = [
      { name: "crack", fLo: p.crack.hp, fHi: 12000, gain: p.crack.gain, delay: 0, dur: p.crack.dur },
      { name: "slam", fLo: 20, fHi: p.slam.lp, gain: p.slam.gain, delay: 0, dur: p.slam.dur },
      { name: "body", fLo: p.body.freq / 1.6, fHi: p.body.freq * 1.6, gain: p.body.gain, delay: 0, dur: p.body.dur },
      { name: "tail", fLo: 20, fHi: p.tail.lp, gain: p.tail.gain, delay: 0, dur: p.tail.dur },
      { name: "sub", fLo: p.sub.to, fHi: p.sub.from, gain: p.sub.gain, delay: 0, dur: p.sub.dur },
      { name: "harmonic", fLo: p.harm.to, fHi: p.harm.from, gain: p.harm.gain, delay: 0, dur: p.harm.dur },
    ];
    if (p.aftershock) L.push({ name: "aftershock", fLo: p.aftershock.to, fHi: p.aftershock.from, gain: p.aftershock.gain, delay: p.aftershock.delay, dur: p.aftershock.dur });
    for (const [i, d] of (p.debris as any[]).entries()) {
      L.push({ name: `debris${i}`, fLo: d.freq / 1.5, fHi: d.freq * 1.5, gain: d.gain, delay: d.delay, dur: 0.09 });
    }
    return L;
  };
  for (const [label, big, d] of [
    ["explosion small @ d=0.05", false, 0.05],
    ["explosion small @ d=0.25", false, 0.25],
    ["explosion small @ d=0.60", false, 0.6],
    ["explosion BIG   @ d=0.25", true, 0.25],
  ] as const) {
    report(`${label} (seed 7)`, toLayers(explosionParams(big, d, false, 7)));
  }
  // Variation across seeds at fixed geometry (small, d=0.25).
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  const ps = seeds.map((s) => explosionParams(false, 0.25, false, s));
  const spread = (pick: (p: any) => number) => {
    const vs = ps.map(pick);
    const mean = vs.reduce((a, b) => a + b, 0) / vs.length;
    return Math.max(...vs.map((v) => Math.abs(v - mean) / mean));
  };
  console.log(
    `variation across 8 seeds @ d=0.25: subFrom ±${fmt(spread((p) => p.sub.from))}  bodyFreq ±${fmt(spread((p) => p.body.freq))}  tailDur ±${fmt(spread((p) => p.tail.dur))}  crackHp ±${fmt(spread((p) => p.crack.hp))}  noiseOffset range ${fmt(Math.min(...ps.map((p: any) => p.noiseOffset)))}–${fmt(Math.max(...ps.map((p: any) => p.noiseOffset)))}s`,
  );
  // Distance/direction at the same seed.
  const near = explosionParams(false, 0.05, false, 7);
  const far = explosionParams(false, 0.95, false, 7);
  console.log(
    `distance @ seed 7: near gain=${fmt(near.gain)} cutoff=${near.cutoff}Hz wet=${fmt(near.space.wet)} → far gain=${fmt(far.gain)} cutoff=${far.cutoff}Hz wet=${fmt(far.space.wet)}`,
  );
}
