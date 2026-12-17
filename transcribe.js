/* Fretlab Audio → Tab · MIT License · uses Spotify Basic Pitch (Apache-2.0), loaded only when needed */
import * as M from './model.js';

const BP_PKG = '@spotify/basic-pitch@1';
const STANDARD = M.TUNINGS[0][1];

async function loadBasicPitch() {
  let err;
  for (const u of [`https://esm.sh/${BP_PKG}`, `https://cdn.jsdelivr.net/npm/${BP_PKG}/+esm`]) {
    try { return await import(u); } catch (e) { err = e; }
  }
  throw new Error("Couldn't download the AI model. Check your connection or ad-blocker. " + (err?.message || ''));
}

export async function transcribe(file, o, prog) {
  prog('Loading the AI model (first time only)…', 0.02);
  const bp = await loadBasicPitch();
  const model = new bp.BasicPitch(`https://cdn.jsdelivr.net/npm/${BP_PKG}/model/model.json`);
  prog('Decoding audio…', 0.06);
  const ac = new AudioContext();
  let decoded;
  try { decoded = await ac.decodeAudioData(await file.arrayBuffer()); } finally { ac.close(); }
  const SR = 22050;                                       // Basic Pitch works on 22.05 kHz mono
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * SR), SR);
  const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start();
  const mono = await off.startRendering();
  const frames = [], onsets = [], contours = [];
  await model.evaluateModel(mono,
    (f, on, c) => { frames.push(...f); onsets.push(...on); contours.push(...c); },
    p => prog(`Listening for notes… ${Math.round(p * 100)}%`, 0.08 + p * 0.84));
  prog('Finding the beat and writing the tab…', 0.95);
  await new Promise(r => setTimeout(r, 30));
  const notes = bp.noteFramesToTime(bp.addPitchBendsToNoteEvents(contours,
    bp.outputToNotesPoly(frames, onsets, 0.75 - o.sens * 0.05, 0.45 - o.sens * 0.03, 6)));
  const res = buildSong(notes, o);
  if (!res) throw new Error('No clear notes found. Try more sensitivity or a cleaner recording.');
  return res;
}

/* clean-up: drop faint blips, keep the top line, repair octave jumps, join split notes */
function prepareNotes(raw, o) {
  const fold = n => { while (n.p < 40) n.p += 12; while (n.p > 86) n.p -= 12; };
  let ns = raw.map(n => ({ t: n.startTimeSeconds ?? 0, d: n.durationSeconds ?? 0, a: n.amplitude ?? 0.5, pb: n.pitchBends || [],
    p: Math.round(n.pitchMidi) + o.transpose })).filter(n => n.d >= 0.04 && Number.isFinite(n.p));
  if (!ns.length) return [];
  ns.forEach(fold);
  ns.sort((a, b) => a.t - b.t || b.p - a.p);
  const amps = ns.map(n => n.a).sort((a, b) => a - b), med = amps[amps.length >> 1];
  ns = ns.filter(n => !(n.a < med * 0.5 && n.d < 0.12));
  const groups = [];
  for (const n of ns) { const g = groups.at(-1); if (g && n.t - g.t < 0.035) g.notes.push(n); else groups.push({ t: n.t, notes: [n] }); }
  groups.forEach(g => g.notes.sort((a, b) => b.p - a.p));
  if (!o.lead) return groups;
  const line = [];
  for (const g of groups) {
    const n = g.notes[0], prev = line.at(-1);
    if (prev && prev.t + prev.d > n.t + 0.03 && prev.p > n.p + 2) continue;
    line.push(n);
  }
  for (let i = 1; i < line.length - 1; i++) {
    const p = line[i - 1].p, q = line[i].p, r = line[i + 1].p;
    for (const sh of [12, -12]) {
      if (Math.abs(q + sh - p) + Math.abs(q + sh - r) + 6 < Math.abs(q - p) + Math.abs(q - r)) { line[i].p = q + sh; fold(line[i]); break; }
    }
  }
  const out = [];
  for (const n of line) {
    const last = out.at(-1);
    if (last && last.p === n.p && n.t - (last.t + last.d) < 0.06 && n.a <= last.a * 1.1) { last.d = n.t + n.d - last.t; last.pb = last.pb.concat(n.pb); continue; }
    out.push(n);
  }
  return out.map(n => ({ t: n.t, notes: [n] }));
}

function estimateTempo(ons) {
  if (ons.length < 12) return null;
  const res = 0.01, N = Math.ceil((ons.at(-1).t + 1) / res), env = new Float32Array(N);
  for (const n of ons) {
    const i = Math.round(n.t / res);
    for (let j = -3; j <= 3; j++) { const k = i + j; if (k >= 0 && k < N) env[k] += (0.3 + n.a) * Math.exp(-(j * j) / 4); }
  }
  const cache = new Map();
  const AC = lag => {
    if (lag >= N) return 0;
    if (!cache.has(lag)) { let s = 0; for (let i = 0; i + lag < N; i++) s += env[i] * env[i + lag]; cache.set(lag, s / (N - lag)); }
    return cache.get(lag);
  };
  const minLag = Math.floor(60 / 200 / res), maxLag = Math.ceil(60 / 55 / res), sc = {};
  let bestLag = minLag, best = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = 60 / (lag * res), prior = Math.exp(-0.5 * (Math.log2(bpm / 110) / 0.8) ** 2);
    sc[lag] = (AC(lag) + 0.5 * AC(2 * lag) + 0.25 * AC(4 * lag)) * prior;
    if (sc[lag] > best) { best = sc[lag]; bestLag = lag; }
  }
  const a = sc[bestLag - 1] ?? sc[bestLag], b = sc[bestLag], c = sc[bestLag + 1] ?? sc[bestLag];
  const den = a - 2 * b + c, off = den ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
  return Math.round(60 / ((bestLag + off) * res));
}

function findDownbeat(ons, beat) {
  const w = n => 0.3 + n.a;
  let ph = 0, best = -1;
  for (let k = 0; k < 48; k++) {
    const cand = (k / 48) * beat; let s = 0;
    for (const n of ons) { const x = ((((n.t - cand) / beat) % 1) + 1) % 1; s += w(n) * Math.exp(-(((Math.min(x, 1 - x) * beat) / 0.04) ** 2)); }
    if (s > best) { best = s; ph = cand; }
  }
  const bar = beat * 4; let bestB = 0, bestS = -1;
  for (let b = 0; b < 4; b++) {
    const o = ph + b * beat; let s = 0;
    for (const n of ons) { const x = (((n.t - o) % bar) + bar) % bar; s += w(n) * Math.min(n.d, beat * 2) * Math.exp(-((Math.min(x, bar - x) / 0.06) ** 2)); }
    if (s > bestS) { bestS = s; bestB = b; }
  }
  return ph + bestB * beat;
}

const candidates = (p, tun) => tun.map((o, i) => ({ s: i + 1, f: p - o })).filter(c => c.f >= 0 && c.f <= 22);
function fingerEvents(evs, pos, tun) {
  const center = { low: 3, mid: 8, high: 14 }[pos] ?? 8;
  const unary = c => (c.f === 0 ? (pos === 'low' ? 0 : 3) : 0.1 * Math.abs(c.f - center) + Math.max(0, c.f - 17) * 0.3);
  const trans = (a, b) => {
    if (a.f === 0 || b.f === 0) return 0.6 + 0.2 * Math.abs(a.s - b.s);
    const d = Math.abs(a.f - b.f);
    return 0.15 * d + Math.max(0, d - 4) * 0.9 + 0.3 * Math.abs(a.s - b.s);
  };
  const layers = evs.map(ev => candidates(ev.notes[0].p, tun));
  let prev = layers[0].map(c => ({ cost: unary(c), back: -1 }));
  const table = [prev];
  for (let i = 1; i < layers.length; i++) {
    const row = layers[i].map(c => {
      let best = Infinity, bi = 0;
      layers[i - 1].forEach((pc, j) => { const v = prev[j].cost + trans(pc, c); if (v < best) { best = v; bi = j; } });
      return { cost: best + unary(c), back: bi };
    });
    table.push(row); prev = row;
  }
  let j = prev.reduce((bi, x, k) => (x.cost < prev[bi].cost ? k : bi), 0);
  for (let i = layers.length - 1; i >= 0; i--) { evs[i].notes[0].pos = layers[i][j]; j = table[i][j].back; }
  for (const ev of evs) {
    const used = new Set([ev.notes[0].pos.s]), hand = ev.notes[0].pos.f;
    ev.notes = ev.notes.filter((n, k) => {
      if (k === 0) return true;
      const opts = candidates(n.p, tun).filter(c => !used.has(c.s) && (c.f === 0 || Math.abs(c.f - hand) <= 4))
        .sort((x, y) => Math.abs(x.f - hand) - Math.abs(y.f - hand));
      if (!opts.length) return false;
      n.pos = opts[0]; used.add(n.pos.s); return true;
    });
  }
}

function detectFx(evs, step) {
  const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
  evs.forEach((ev, i) => {
    if (ev.notes.length !== 1) return;
    const n = ev.notes[0], len = (ev.e - ev.s) * step; n.fxm = {};
    const pb = n.pb;                                       // contour units: 1/3 semitone
    if (pb.length >= 8 && len >= 0.15) {
      const max = Math.max(...pb), semis = max / 3;
      if (semis >= 0.75) {
        const q = semis < 1.4 ? 2 : semis < 2.4 ? 4 : 6;
        const tail = pb.slice(-Math.ceil(pb.length / 4));
        n.fxm.bend = len >= 0.3 && avg(tail) < max * 0.35 ? [0, q, 0] : [0, q];
      } else if (len >= 0.35) {
        const mean = avg(pb); let cross = 0;
        for (let k = 1; k < pb.length; k++) if ((pb[k - 1] - mean) * (pb[k] - mean) < 0) cross++;
        if (cross >= 4 && max - Math.min(...pb) >= 0.6) n.fxm.vib = 'v';
      }
    }
    const nx = evs[i + 1];
    if (nx && nx.notes.length === 1 && !Object.keys(n.fxm).length) {
      const m = nx.notes[0], a = n.pos, b = m.pos;
      const legato = nx.raw.t - (n.t + n.d) < 0.03 && nx.s === ev.e;
      if (a.s === b.s && legato && a.f !== b.f && Math.abs(a.f - b.f) <= 4 && m.a < n.a * 0.9) n.fxm.h = 1;
    }
  });
}

/* timed events → bars of beats (notes that cross a bar line are tied) */
function toSong(evs, o, bpm) {
  const G = o.grid;
  const song = { v: 2, title: o.title || 'Transcription', artist: 'Audio to Tab draft', tempo: bpm, ts: [4, 4], tuning: STANDARD.slice(), sound: 29, bars: [] };
  const DUR = [];
  for (const D of M.DURS) {
    const l = G / D; if (l < 1 || !Number.isInteger(l)) continue;
    DUR.push({ D, l, dot: 0 });
    if (Number.isInteger(l * 1.5) && l * 1.5 < G) DUR.push({ D, l: l * 1.5, dot: 1 });
  }
  DUR.sort((a, b) => b.l - a.l);
  const split = len => { const r = []; while (len > 0) { const d = DUR.find(x => x.l <= len); r.push(d); len -= d.l; } return r; };
  const firstSlot = Math.floor(evs[0].s / G) * G;
  const segs = []; let c = firstSlot;
  for (const ev of evs) { if (ev.s > c) segs.push({ s: c, e: ev.s }); segs.push({ s: ev.s, e: ev.e, ev }); c = ev.e; }
  for (const seg of segs) {
    const pieces = []; let p = seg.s;
    while (p < seg.e) {
      const barEnd = (Math.floor(p / G) + 1) * G, ce = Math.min(seg.e, barEnd);
      for (const d of split(ce - p)) { pieces.push({ d, at: p }); p += d.l; }
    }
    pieces.forEach((pc, k) => {
      const beat = { d: pc.d.D, dot: pc.d.dot, tup: 0, notes: [] };
      if (seg.ev) beat.notes = seg.ev.notes.map(n => {
        const fx = k === 0 ? { ...(n.fxm || {}) } : {};
        if (pieces.length > 1) delete fx.h;
        const nn = { s: n.pos.s, f: n.pos.f, fx };
        if (k > 0) nn.tie = true;
        return nn;
      }).sort((a, b) => a.s - b.s);
      const bi = Math.floor((pc.at - firstSlot) / G);
      while (song.bars.length <= bi) song.bars.push({ beats: [] });
      song.bars[bi].beats.push(beat);
    });
  }
  song.bars.forEach((b, i) => { const gap = M.barCap(song, i) - M.barUsed(b); if (gap > 0) b.beats.push(...M.fillRests(gap)); });
  return { song, firstSlot };
}

export function buildSong(raw, o) {
  const groups = prepareNotes(raw, o);
  if (groups.length < 2) return null;
  const ons = groups.map(g => ({ t: g.t, a: g.notes[0].a, d: g.notes[0].d }));
  const detected = o.autoBpm ? estimateTempo(ons) : null;
  const bpm = Math.min(240, Math.max(40, detected || o.bpm));
  const beat = 60 / bpm, step = beat / (o.grid / 4), barLen = beat * 4;
  const phase = findDownbeat(ons, beat);
  const origin = phase - Math.ceil(Math.max(0, phase - groups[0].t + 0.03) / barLen) * barLen;
  const evs = [];
  for (const g of groups) {
    const s = Math.max(0, Math.round((g.t - origin) / step));
    const uniq = g.notes.filter((n, i, arr) => arr.findIndex(m => m.p === n.p) === i).slice(0, o.lead ? 1 : 3);
    const e = Math.max(s + 1, Math.round((g.t + Math.max(...uniq.map(n => n.d)) - origin) / step));
    const prev = evs.at(-1);
    if (prev && prev.s === s) { if (uniq[0].p > prev.notes[0].p) Object.assign(prev, { e, notes: uniq, raw: uniq[0] }); continue; }
    evs.push({ s, e, notes: uniq, raw: uniq[0] });
  }
  const fill = o.simplify ? (o.grid === 16 ? 2 : 1) : (o.grid === 16 ? 1 : 0);
  for (let i = 0; i < evs.length - 1; i++) {
    const nx = evs[i + 1];
    evs[i].e = Math.min(evs[i].e, nx.s);
    const gap = nx.s - evs[i].e;
    if (gap > 0 && gap <= fill) evs[i].e = nx.s;
  }
  fingerEvents(evs, o.pos, STANDARD);
  if (o.fx) detectFx(evs, step);
  const { song, firstSlot } = toSong(evs, o, bpm);
  return { song, bars: song.bars.length, notes: evs.length, bpm, autoBpm: !!detected, startSec: Math.max(0, origin + firstSlot * step) };
}
