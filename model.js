/* Fretlab song model · MIT License
   A tab is plain JSON: { title, artist, tempo, ts, tuning, sound, bars: [{ ts?, label?, beats: [{ d, dot, tup, tap?, notes: [{ s, f, tie?, fx }] }] }] }
   Strings are numbered like on paper: 1 = the thinnest string (top line). Durations: 1 whole, 2 half, 4 quarter … 32. */

export const WHOLE = 3840;               // ticks per whole note (alphaTab uses 960 per quarter)
export const DURS = [1, 2, 4, 8, 16, 32];
export const MAX_FRET = 24;
export const TUNINGS = [
  ['Standard (E A D G B E)', [64, 59, 55, 50, 45, 40]],
  ['Drop D', [64, 59, 55, 50, 45, 38]],
  ['E♭ standard (½ step down)', [63, 58, 54, 49, 44, 39]],
  ['D standard (1 step down)', [62, 57, 53, 48, 43, 38]],
  ['Drop C#', [63, 58, 54, 49, 44, 37]],
  ['Drop C', [62, 57, 53, 48, 43, 36]],
  ['Open G', [62, 59, 55, 50, 43, 38]],
  ['Open D', [62, 57, 54, 50, 45, 38]],
  ['DADGAD', [62, 57, 55, 50, 45, 38]],
  ['7-string standard', [64, 59, 55, 50, 45, 40, 35]],
];
export const SOUNDS = [[27, 'Clean electric'], [29, 'Overdrive'], [30, 'Distortion'], [26, 'Jazz guitar'], [25, 'Acoustic (steel)'], [24, 'Acoustic (nylon)']];

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const pitchClass = m => NAMES[((m % 12) + 12) % 12];
export const noteName = m => pitchClass(m) + (Math.floor(m / 12) - 1);

export const isEmpty = b => !b.notes.length;
export const rest = (d, tup = 0) => ({ d, dot: 0, tup, notes: [] });
export const noteAt = (beat, s) => beat?.notes.find(n => n.s === s);
export const beatTicks = b => Math.round((WHOLE / b.d) * (b.dot ? 1.5 : 1) * (b.tup === 3 ? 2 / 3 : 1));
export const barUsed = bar => bar.beats.reduce((t, b) => t + beatTicks(b), 0);
export function barTs(song, i) {
  for (let k = Math.min(i, song.bars.length - 1); k >= 0; k--) if (song.bars[k]?.ts) return song.bars[k].ts;
  return song.ts || [4, 4];
}
export const barCap = (song, i) => { const [n, d] = barTs(song, i); return Math.round((n * WHOLE) / d); };

/* split a length of time into rests (triplet rests only when the time needs them) */
export function fillRests(ticks) {
  const out = []; let rem = Math.round(ticks);
  const r = rem % 120;
  if (r) {
    const opts = r === 40 ? [[4, 640], [16, 160]] : [[8, 320], [2, 1280], [32, 80]];
    const pick = opts.find(([, t]) => t <= rem);
    if (pick) { out.push(rest(pick[0], 3)); rem -= pick[1]; }
  }
  for (const d of DURS) { const t = WHOLE / d; while (rem >= t) { out.push(rest(d)); rem -= t; } }
  return out;
}
export function emptyBar(cap, dur = 8) {
  const t = WHOLE / dur, n = Math.floor(cap / t);
  return { beats: [...Array.from({ length: n }, () => rest(dur)), ...fillRests(cap - n * t)] };
}
export function newSong(dur = 8) {
  const song = { v: 2, title: 'Untitled', artist: '', tempo: 100, ts: [4, 4], tuning: TUNINGS[0][1].slice(), sound: 29, bars: [] };
  for (let i = 0; i < 4; i++) song.bars.push(emptyBar(WHOLE, dur));
  return song;
}

/* keep every bar exactly full: overflow moves into the next bar (using up empty space first), gaps become rests */
export function normalize(song, from = 0) {
  for (let k = Math.max(0, from); k < song.bars.length; k++) {
    const bar = song.bars[k], cap = barCap(song, k);
    if (!bar.beats.length) { bar.beats = fillRests(cap); continue; }
    let used = barUsed(bar);
    while (used > cap && bar.beats.length > 1 && isEmpty(bar.beats.at(-1))) used -= beatTicks(bar.beats.pop());
    if (used > cap) {
      const moved = [];
      while (used > cap && bar.beats.length > 1) { const b = bar.beats.pop(); used -= beatTicks(b); moved.unshift(b); }
      if (moved.length) { if (!song.bars[k + 1]) song.bars.push({ beats: [] }); song.bars[k + 1].beats.unshift(...moved); }
    }
    if (used < cap) bar.beats.push(...fillRests(cap - used));
  }
}

export function tickOf(song, bi, ji) {
  let t = 0;
  for (let k = 0; k < bi; k++) t += barCap(song, k);
  const beats = song.bars[bi]?.beats || [];
  for (let j = 0; j < ji && j < beats.length; j++) t += beatTicks(beats[j]);
  return t;
}

/* ───────── edits ───────── */
export function setNote(song, bi, ji, s, f) {
  const beat = song.bars[bi].beats[ji], n = noteAt(beat, s);
  if (n) { n.f = f; delete n.tie; }
  else { beat.notes.push({ s, f, fx: {} }); beat.notes.sort((a, b) => a.s - b.s); }
}
export function clearNote(song, bi, ji, s) {
  const beat = song.bars[bi].beats[ji];
  beat.notes = beat.notes.filter(n => n.s !== s);
}
export function setDuration(song, bi, ji, { d, dot, tup }) {
  const bar = song.bars[bi], beat = bar.beats[ji], old = beatTicks(beat);
  beat.d = d; beat.dot = dot ? 1 : 0; beat.tup = tup === 3 ? 3 : 0;
  let delta = beatTicks(beat) - old;
  if (delta > 0) {
    const k = ji + 1;
    while (delta > 0 && k < bar.beats.length && isEmpty(bar.beats[k])) {
      const t = beatTicks(bar.beats[k]);
      if (t <= delta) { bar.beats.splice(k, 1); delta -= t; }
      else { bar.beats.splice(k, 1, ...fillRests(t - delta)); delta = 0; }
    }
  } else if (delta < 0) bar.beats.splice(ji + 1, 0, ...fillRests(-delta));
  normalize(song, bi);
}
export function insertBeats(song, bi, ji, beats, consume = false) {
  song.bars[bi].beats.splice(ji, 0, ...beats);
  if (consume) {
    let need = beats.reduce((t, b) => t + beatTicks(b), 0), b = bi, j = ji + beats.length;
    while (need > 0 && b < song.bars.length) {
      const list = song.bars[b].beats;
      if (j >= list.length) { b++; j = 0; continue; }
      if (!isEmpty(list[j])) break;
      const t = beatTicks(list[j]);
      if (t <= need) { list.splice(j, 1); need -= t; }
      else { list.splice(j, 1, ...fillRests(t - need)); need = 0; }
    }
  }
  normalize(song, bi);
}
export function deleteBeats(song, list) {
  if (!list.length) return;
  const sorted = [...list].sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  for (const [bi, ji] of sorted) song.bars[bi]?.beats.splice(ji, 1);
  normalize(song, Math.min(...list.map(x => x[0])));
}

/* ───────── model → alphaTex (for the engine) ───────── */
const q = s => String(s ?? '').replace(/["\\\r\n]/g, ' ').trim();
const blk = a => (a.length ? `{${a.join(' ')}}` : '');
function noteFx(n) {
  const f = n.fx || {}, out = [];
  if (Array.isArray(f.bend) && f.bend.length >= 2) out.push(`b (${f.bend.join(' ')})`);
  if (f.h) out.push('h');
  if (f.sin) out.push(f.sin);
  if (f.sout) out.push(f.sout);
  if (f.vib) out.push(f.vib);
  if (f.pm) out.push('pm');
  if (f.lr) out.push('lr');
  if (f.x) out.push('x');
  if (f.g) out.push('g');
  if (f.harm) out.push(f.harm);
  if (f.ac) out.push('ac');
  if (f.st) out.push('st');
  return out;
}
/* ties can be written two ways; tieT = "fret.string{t}" instead of "-.string" */
function beatTokens(b, safe, tieT) {
  const tail = [];
  if (b.tup === 3) tail.push('tu 3');
  if (!safe && b.tap && b.notes.length) tail.push('tt');
  if (!b.notes.length) {
    if (b.dot) return [`r.${b.d}${blk(tail)}`, `r.${Math.min(b.d * 2, 64)}${blk(b.tup === 3 ? ['tu 3'] : [])}`];
    return [`r.${b.d}${blk(tail)}`];
  }
  if (b.dot) tail.unshift('d');
  const tied = n => n.tie && !safe;
  const base = n => (tied(n) && !tieT ? `-.${n.s}` : `${n.f}.${n.s}`);
  const fx = n => [...(tied(n) && tieT ? ['t'] : []), ...(safe ? [] : noteFx(n))];
  if (b.notes.length === 1) {
    const n = b.notes[0];
    return [`${base(n)}.${b.d}${blk([...fx(n), ...tail])}`];
  }
  return [`(${b.notes.map(n => base(n) + blk(fx(n))).join(' ')}).${b.d}${blk(tail)}`];
}
export function serialize(song, { safe = new Set(), only = null, bare = false, tieT = false } = {}) {
  const L = [`\\title "${q(song.title) || 'Untitled'}"`];
  if (q(song.artist)) L.push(`\\artist "${q(song.artist)}"`);
  L.push(`\\tempo ${Math.round(song.tempo) || 100}`, '\\track "Guitar"');
  if (!bare) L.push(`\\tuning ${song.tuning.map(noteName).join(' ')}`, `\\instrument ${song.sound ?? 29}`);
  const map = [], idx = only || song.bars.map((_, i) => i);
  let prevTs = '4 4';
  idx.forEach((bi, k) => {
    const bar = song.bars[bi], ts = barTs(song, bi).join(' '), parts = [], m = [];
    if (ts !== prevTs) { parts.push(`\\ts (${ts})`); prevTs = ts; }
    const sf = safe === true || safe.has(bi);
    bar.beats.forEach((b, j) => beatTokens(b, sf, tieT).forEach(t => { parts.push(t); m.push(j); }));
    const gap = barCap(song, bi) - barUsed(bar);
    if (gap > 0) fillRests(gap).forEach(r => { parts.push(beatTokens(r, true, tieT)[0]); m.push(-1); });
    if (!m.length) { parts.push('r.1'); m.push(-1); }
    map[bi] = m;
    L.push(parts.join(' ') + (k < idx.length - 1 ? ' |' : ''));
  });
  return { tex: L.join('\n'), map };
}

/* ───────── alphaTex → score, with readable error details ───────── */
export function parseTex(tex) {
  const AT = window.alphaTab, Imp = AT?.importer?.AlphaTexImporter;
  if (!Imp) return { error: { message: 'The tab engine has not loaded yet.', items: [], line: null } };
  const imp = new Imp();
  try { imp.initFromString(tex, new AT.Settings()); return { score: imp.readScore() }; }
  catch (e) { return { error: diagnose(e, imp) }; }
}
export function diagnose(e, imp) {
  const list = [];
  const add = src => {
    if (!src) return;
    const arr = Array.isArray(src) ? src : src.items ?? (typeof src[Symbol.iterator] === 'function' ? [...src] : []);
    list.push(...arr);
  };
  if (imp) { add(imp.lexerDiagnostics); add(imp.parserDiagnostics); add(imp.semanticDiagnostics); }
  for (const c of [e?.cause, e?.inner, e?.cause?.cause]) add(c?.diagnostics);
  const Sev = window.alphaTab?.importer?.alphaTex?.AlphaTexDiagnosticsSeverity;
  const isErr = d => (Sev && Sev.Error !== undefined ? d.severity === Sev.Error : /err/i.test(String(d.severity)));
  const picked = list.filter(isErr).length ? list.filter(isErr) : list;
  const items = picked.map(d => {
    const st = d.start || {}, line = st.line ?? st.Line, col = st.col ?? st.column ?? st.Col;
    return { line: line != null ? +line : null, col: col != null ? +col : null, message: String(d.message ?? d), code: d.code };
  });
  if (items.some(i => i.line === 0)) items.forEach(i => { if (i.line != null) i.line++; });
  const msg = String(e?.message || e);
  return { message: items[0]?.message || msg, line: items[0]?.line ?? null, items, raw: msg };
}

/* compile a song for the engine. If something can't be read, find exactly which bars
   (checked together with the bars before them, so held notes keep their context)
   and play only those bars without their techniques. */
export function compile(song) {
  const n = song.bars.length, all = song.bars.map((_, i) => i);
  const tryIt = opts => { const s = serialize(song, opts); return { s, p: parseTex(s.tex) }; };
  const first = tryIt({});
  if (first.p.score) return { ...first.s, score: first.p.score, safeBars: [] };
  const alt = tryIt({ tieT: true });
  if (alt.p.score) return { ...alt.s, score: alt.p.score, safeBars: [] };

  let best = null;
  for (const tieT of [false, true]) {
    const safe = new Set();
    const ok = k => !!parseTex(serialize(song, { safe, tieT, only: all.slice(0, k) }).tex).score;
    let lo = 0;
    for (let guard = 0; guard <= n; guard++) {
      if (ok(n)) {
        const s = serialize(song, { safe, tieT }), p = parseTex(s.tex);
        if (p.score && (!best || safe.size < best.safeBars.length)) best = { ...s, score: p.score, safeBars: [...safe].sort((a, b) => a - b), error: first.p.error };
        break;
      }
      let hi = n;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ok(mid)) lo = mid; else hi = mid; }
      const bad = hi - 1;
      if (safe.has(bad)) break;
      safe.add(bad);
      lo = bad;
    }
    if (best && !best.safeBars.length) break;
  }
  if (best) return best;
  for (const opt of [{ safe: true }, { safe: true, bare: true }]) {
    const { s, p } = tryIt(opt);
    if (p.score) return { ...s, score: p.score, safeBars: all, error: first.p.error };
  }
  return { ...first.s, score: null, safeBars: [], error: first.p.error };
}

/* ───────── engine score → model (uploads, old text tabs) ───────── */
export function fromScore(score, ti = 0) {
  const AT = window.alphaTab?.model || {};
  const track = score.tracks[ti] || score.tracks[0], staff = track.staves[0];
  let tun = [...(staff.tuning || [])].filter(Number.isFinite);
  if (tun.length > 1 && tun[0] < tun.at(-1)) tun.reverse();
  if (tun.length < 4) tun = TUNINGS[0][1].slice();
  const n = tun.length, mb0 = score.masterBars[0];
  const song = { v: 2, title: score.title || '', artist: score.artist || '', tempo: Math.round(score.tempo) || 120,
    ts: [mb0?.timeSignatureNumerator || 4, mb0?.timeSignatureDenominator || 4], tuning: tun,
    sound: Number.isFinite(track.playbackInfo?.program) ? track.playbackInfo.program : 29, bars: [] };
  const SO = AT.SlideOutType || {}, SI = AT.SlideInType || {}, VT = AT.VibratoType || {}, HT = AT.HarmonicType || {};
  let lossy = false, prev = song.ts.join('/');
  staff.bars.forEach((bar, bi) => {
    const mb = score.masterBars[bi], ts = [mb?.timeSignatureNumerator || 4, mb?.timeSignatureDenominator || 4];
    const out = { beats: [] };
    if (ts.join('/') !== prev) { out.ts = ts; prev = ts.join('/'); }
    if (mb?.section?.text) out.label = String(mb.section.text).slice(0, 40);
    if (bar.voices.slice(1).some(v => v.beats.some(b => !b.isEmpty && !b.isRest))) lossy = true;
    for (const beat of bar.voices[0]?.beats || []) {
      if (beat.isEmpty) continue;
      if (beat.graceType) { lossy = true; continue; }
      let d = beat.duration;
      if (!DURS.includes(d)) { lossy = true; d = d > 32 ? 32 : 1; }
      const tup = beat.tupletNumerator === 3 && beat.tupletDenominator === 2 ? 3 : 0;
      if (beat.tupletNumerator > 1 && !tup) lossy = true;
      if (beat.dots > 1) lossy = true;
      const nb = { d, dot: beat.dots ? 1 : 0, tup, notes: [] };
      if (beat.tap) nb.tap = true;
      for (const note of beat.notes) {
        if (!Number.isFinite(note.fret) || !note.string) { lossy = true; continue; }
        let s = n - note.string + 1;
        if (typeof note.realValue === 'number' && tun[s - 1] + note.fret !== note.realValue && tun[note.string - 1] + note.fret === note.realValue) s = note.string;
        if (s < 1 || s > n || nb.notes.some(x => x.s === s)) { lossy = true; continue; }
        const fx = {};
        if (note.isHammerPullOrigin) fx.h = 1;
        const so = note.slideOutType, si = note.slideInType, h = note.harmonicType;
        if (so) fx.sout = so === SO.Legato ? 'sl' : so === SO.Shift ? 'ss' : so === SO.OutUp ? 'sou' : so === SO.OutDown ? 'sod' : undefined;
        if (si) fx.sin = si === SI.IntoFromBelow ? 'sib' : si === SI.IntoFromAbove ? 'sia' : undefined;
        if (note.vibrato) fx.vib = note.vibrato === VT.Wide ? 'vw' : 'v';
        if (note.isPalmMute) fx.pm = 1;
        if (note.isLetRing) fx.lr = 1;
        if (note.isDead) fx.x = 1;
        if (note.isGhost) fx.g = 1;
        if (h) fx.harm = h === HT.Natural ? 'nh' : h === HT.Pinch ? 'ph' : h === HT.Artificial ? 'ah' : undefined;
        if (note.accentuated) fx.ac = 1;
        if (note.isStaccato) fx.st = 1;
        if (note.hasBend && note.bendPoints?.length) {
          const v = [];
          for (const p of note.bendPoints) { const x = Math.round(p.value); if (v.at(-1) !== x) v.push(x); }
          if (v.length === 1) v.unshift(v[0]);
          if (v.some(x => x)) fx.bend = v.slice(0, 4);
        }
        Object.keys(fx).forEach(k => fx[k] === undefined && delete fx[k]);
        const nn = { s, f: note.fret, fx };
        if (note.isTieDestination) nn.tie = true;
        nb.notes.push(nn);
      }
      nb.notes.sort((a, b) => a.s - b.s);
      out.beats.push(nb);
    }
    song.bars.push(out);
  });
  if (!song.bars.length) song.bars.push({ beats: [] });
  song.bars.forEach((bar, i) => { const gap = barCap(song, i) - barUsed(bar); if (gap > 0) bar.beats.push(...fillRests(gap)); });
  return { song, lossy };
}
