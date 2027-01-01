// Onsets are measured in 5 ms windows. Separate bass, mid and treble
// envelopes let a drum stand out over a sustained voice or chord.
import { choreograph } from "./choreo.js";
const hop = 5;
export const leadIn = 2000;
function envelope(samples, rate) {
  const length = Math.ceil(samples.length / ((rate * hop) / 1000));
  const flux = new Float32Array(length),
    volume = new Float32Array(length);
  const bass = 1 - Math.exp((-2 * Math.PI * 180) / rate);
  const treble = 1 - Math.exp((-2 * Math.PI * 2800) / rate);
  let low = 0,
    mid = 0,
    i = 0;
  const last = [0, 0, 0];
  let peak = 0;
  for (let j = 0; j < length; j++) {
    const end = Math.min(
      samples.length,
      Math.round(((j + 1) * rate * hop) / 1000),
    );
    const count = end - i;
    const sums = [0, 0, 0];
    for (; i < end; i++) {
      const x = samples[i];
      low += bass * (x - low);
      mid += treble * (x - mid);
      sums[0] += low * low;
      sums[1] += (mid - low) ** 2;
      sums[2] += (x - mid) ** 2;
    }
    for (let k = 0; k < 3; k++) {
      const rms = Math.sqrt(sums[k] / count);
      volume[j] += rms;
      const current = Math.log1p(80 * rms);
      flux[j] += Math.max(0, current - last[k]) * (k === 0 ? 1.5 : 1);
      last[k] += 0.42 * (current - last[k]);
    }
    peak = Math.max(peak, volume[j]);
  }
  if (peak < 0.0003)
    throw new Error("There is no sound in this file. Choose one with music.");
  const curve = new Float32Array(length);
  // Local whitening keeps quieter sections playable after louder sections.
  let local = 0;
  for (let j = 0; j < length + 60; j++) {
    local += (flux[j] || 0) - (flux[j - 121] || 0);
    const k = j - 60;
    if (k < 0) continue;
    const mean = local / 121;
    const strength =
      flux[k] + (flux[k + 1] || 0) * 0.65 + (flux[k - 1] || 0) * 0.65;
    if (volume[k] > peak * 0.008)
      curve[k] = Math.max(0, (strength - mean * 2.9) / (0.2 + mean));
  }
  return { curve, volume, peak };
}

// Score plausible periods against the entire onset envelope. Adjacent
// multiples help distinguish a recurring beat from a single loud event.
function pulse(curve) {
  const corr = new Float64Array(520);
  for (let lag = 0; lag < corr.length; lag++) {
    for (let j = lag; j < curve.length; j++)
      corr[lag] += curve[j] * curve[j - lag];
  }
  let best = 0,
    period = 100;
  for (let lag = 65; lag <= 170; lag++) {
    const neighbors = (i) => corr[i] + 0.65 * (corr[i - 1] + corr[i + 1]);
    const weight = 1 - 0.25 * Math.abs(Math.log2(lag / 100));
    const score =
      weight *
      (neighbors(lag) + 0.48 * neighbors(2 * lag) + 0.26 * neighbors(3 * lag));
    if (score > best) {
      period = lag;
      best = score;
    }
  }
  const a = corr[period - 1],
    b = corr[period],
    c = corr[period + 1];
  const offset = Math.max(
    -0.5,
    Math.min(0.5, (c - a) / Math.max(0.001, 2 * (2 * b - a - c))),
  );
  return { period: period + offset, steady: best > corr[0] * 0.27 };
}

export function analyze(samples, rate) {
  if (samples.length < rate * 2)
    throw new Error(
      "This is too short. Choose at least a few seconds of music.",
    );
  const { curve, volume, peak } = envelope(samples, rate);
  const { period, steady } = pulse(curve);
  const onsets = [];
  for (let i = 0; i < curve.length; i++) {
    const strength = curve[i];
    if (
      strength < 0.45 ||
      strength < (curve[i - 1] || 0) ||
      strength <= (curve[i + 1] || 0)
    )
      continue;
    const prev = onsets.at(-1);
    if (prev && i - prev.i < 16) {
      if (strength <= prev.strength) continue;
      onsets.pop();
    }
    onsets.push({ i, strength });
  }
  if (onsets.length < 3)
    throw new Error("There is no clear beat in here. Try music with drums.");
  // Follow the local pulse from the strongest onset. Re-anchor to nearby
  // transients to avoid accumulated timing drift, skipping silent breaks.
  const beats = [];
  if (steady) {
    const phase = new Float64Array(Math.round(period));
    for (const p of onsets) {
      const index = Math.round(p.i % period) % phase.length;
      for (let d = -6; d <= 6; d++)
        phase[(index + d + phase.length) % phase.length] +=
          Math.sqrt(p.strength) * (7 - Math.abs(d));
    }
    let t = phase.indexOf(Math.max(...phase));
    if (t > period * 0.8) t -= period;
    let cursor = 0;
    while (t < curve.length) {
      const radius = Math.min(16, period * 0.16);
      while (cursor < onsets.length && onsets[cursor].i < t - radius) cursor++;
      let hit = null,
        score = 0;
      for (
        let k = cursor;
        k < onsets.length && onsets[k].i <= t + radius;
        k++
      ) {
        const p = onsets[k],
          value =
            Math.sqrt(p.strength) * (1 - Math.abs(t - p.i) / (radius + 1));
        if (value > score) {
          score = value;
          hit = p;
        }
      }
      if (hit) {
        beats.push(hit.i);
        t += (hit.i - t) * 0.55;
      } else if (
        t >= onsets[0].i &&
        t <= onsets.at(-1).i &&
        volume[Math.round(t)] > peak * 0.04
      ) {
        beats.push(Math.round(t));
      }
      t += period;
    }
  }
  const primary = beats.length >= 3 ? beats : onsets.map((p) => p.i);
  // How loud the music is from each beat to the next.
  const loud = primary.map((i, n) => {
    const end = Math.min(primary[n + 1] ?? i + 100, i + 200, volume.length);
    let sum = 0;
    for (let j = i; j < end; j++) sum += volume[j];
    return sum / Math.max(1, end - i);
  });
  return {
    bpm: beats.length >= 3 ? Math.round(60000 / (period * hop)) : null,
    loud,
    beats: primary.map((i) => i * hop),
    accents: onsets.map((p) => ({ at: p.i * hop, strength: p.strength })),
  };
}

// Videos have no written music, so bars and moods are estimated: bars from
// where the strong beats are, moods from how loud each part is.
// Cuts the player's own music into phrases. Louder ones make bigger patterns.
export function videoPhrases({ beats, accents, loud }) {
  const known = accents.map((a) => a.strength).sort((a, b) => a - b);
  const top = known[Math.floor(known.length * 0.9)] || 1;
  const grade = (v) => Math.max(1, Math.min(9, Math.round((9 * v) / top)));
  // Accents that are not a beat themselves lie in between.
  const moments = beats.map((at) => ({ at, strength: 3, beat: 1 }));
  let k = 0;
  for (const { at, strength } of accents) {
    while (k < beats.length - 1 && beats[k + 1] <= at) k++;
    const beat = [k, k + 1].find((i) => Math.abs(beats[i] - at) < 60);
    if (beat !== undefined) {
      const own = moments[beat];
      own.strength = Math.max(own.strength, grade(strength));
      continue;
    }
    const part = (at - beats[k]) / (beats[k + 1] - beats[k]);
    const half = Math.abs(part - 0.5) < 0.12;
    moments.push({ at, strength: grade(strength), beat: half ? 0 : -1 });
  }
  const bar = [0, 1, 2, 3].map((phase) =>
    beats.reduce(
      (sum, _, i) => sum + (i % 4 === phase ? moments[i].strength : 0),
      0,
    ),
  );
  const first = bar.indexOf(Math.max(...bar));
  for (let i = first; i < beats.length; i += 2) moments[i].beat = 2;
  moments.sort((a, b) => a.at - b.at);

  const sorted = loud && [...loud].sort((a, b) => a - b);
  const usual = sorted?.[sorted.length >> 1];
  const phrases = [];
  const starts = [0];
  for (let i = first || 8; i < beats.length; i += 8) if (i > 2) starts.push(i);
  starts.forEach((i, n) => {
    const next = starts[n + 1] ?? beats.length;
    const from = n ? beats[i] : -Infinity,
      to = beats[next] ?? Infinity;
    const part = loud?.slice(i, next) ?? [];
    const power = part.reduce((a, b) => a + b, 0) / part.length / usual;
    phrases.push({
      from: leadIn + beats[i],
      to: leadIn + (beats[next] ?? beats.at(-1) + 600),
      mood: !n
        ? "intro"
        : power < 0.6
          ? "calm"
          : power > 1.12
            ? "peak"
            : "verse",
      moments: moments
        .filter((m) => m.at >= from && m.at < to)
        .map((m) => ({ ...m, at: leadIn + m.at })),
    });
  });
  return phrases;
}
export const videoChart = (analysis, level) =>
  choreograph(videoPhrases(analysis), level, "video" + analysis.beats.length);
