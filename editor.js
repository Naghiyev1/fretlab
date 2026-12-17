/* Fretlab click-to-edit tab editor · MIT License */
import * as M from './model.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const COLW = { 1: 96, 2: 66, 4: 48, 8: 38, 16: 32, 32: 30 };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export const BENDS = [
  [[0, 2], 'Bend ½ step'], [[0, 4], 'Bend full step'], [[0, 6], 'Bend 1½ steps'],
  [[0, 4, 0], 'Bend & release'], [[0, 2, 0], 'Bend ½ & release'], [[4, 4], 'Pre-bend'], [[4, 0], 'Pre-bend & release'],
];
const BEND_CYCLE = [[0, 2], [0, 4], [0, 4, 0]];
export const SLIDES_OUT = [['sl', 'Slide to the next note'], ['ss', 'Shift slide (pick again)'], ['sou', 'Slide out upwards'], ['sod', 'Slide out downwards']];
export const SLIDES_IN = [['sib', 'Slide in from below'], ['sia', 'Slide in from above']];
export const HARMS = [['nh', 'Natural harmonic'], ['ph', 'Pinch harmonic'], ['ah', 'Artificial harmonic']];

function bendLabel(p) {
  const top = Math.max(...p), amt = { 1: '¼', 2: '½', 4: 'full', 6: '1½', 8: '2' }[top] ?? String(top / 4);
  if (p[0] > 0) return p.at(-1) < p[0] ? `pre ${amt}↘` : `pre ${amt}`;
  return p.length > 2 && p.at(-1) < top ? `${amt}↗↘` : `${amt}↗`;
}
function rhythmSvg(b) {
  let s = '';
  if (b.d >= 2) s += `<line x1="10" y1="${b.d === 2 ? 11 : 2}" x2="10" y2="22"/>`;
  const flags = Math.max(0, Math.log2(b.d) - 2);
  for (let i = 0; i < flags; i++) s += `<path d="M10 ${22 - i * 5} q6 -2 7 -7"/>`;
  if (b.d === 1) s += '<ellipse cx="10" cy="17" rx="4.5" ry="3"/>';
  if (b.dot) s += '<circle class="fill" cx="16" cy="21" r="1.7"/>';
  if (b.tup === 3) s += '<text x="0" y="9">3</text>';
  return `<svg viewBox="0 0 20 26" width="20" height="26"${b.notes.length ? '' : ' class="r"'}>${s}</svg>`;
}

export class TabEditor {
  constructor(root, opts = {}) {
    Object.assign(this, { root, opts, song: null, cur: { bi: 0, ji: 0, s: 1 }, sel: null, dflt: { d: 8, dot: 0, tup: 0 },
      undoStack: [], redoStack: [], clip: null, typed: null, cache: [], dragFrom: null });
    root.tabIndex = 0;
    root.addEventListener('mousedown', e => this.onMouseDown(e));
    root.addEventListener('mousemove', e => this.onMouseMove(e));
    root.addEventListener('keydown', e => this.onKey(e));
    window.addEventListener('mouseup', () => { this.dragFrom = null; });
  }
  get n() { return this.song.tuning.length; }
  beat(p = this.cur) { return this.song?.bars[p.bi]?.beats[p.ji]; }
  note(p = this.cur) { return M.noteAt(this.beat(p), p.s); }
  focus() { this.root.focus({ preventScroll: true }); }

  /* ───── rendering ───── */
  load(song) {
    Object.assign(this, { song, cur: { bi: 0, ji: 0, s: 1 }, sel: null, undoStack: [], redoStack: [], typed: null });
    this.root.innerHTML = '<div class="ed-bars"></div><button class="ed-addbar" type="button">＋ Add bar</button>';
    this.root.scrollTop = 0;
    this.render(true);
  }
  render(full = false) {
    if (!this.song) return;
    const wrap = this.root.firstElementChild, bars = this.song.bars;
    if (full || wrap.children.length !== bars.length) {
      wrap.innerHTML = bars.map((_, bi) => this.barHtml(bi)).join('');
      this.cache = bars.map(b => JSON.stringify(b));
    } else {
      const dirty = new Set();
      bars.forEach((b, bi) => {
        const j = JSON.stringify(b);
        if (j !== this.cache[bi]) { this.cache[bi] = j; dirty.add(bi); if (bi) dirty.add(bi - 1); }
      });
      for (const bi of dirty) {
        const t = document.createElement('template');
        t.innerHTML = this.barHtml(bi).trim();
        wrap.children[bi].replaceWith(t.content.firstElementChild);
      }
    }
    this.updateCursor();
  }
  barHtml(bi) {
    const song = this.song, bar = song.bars[bi], ts = bar.ts || (bi === 0 ? song.ts : null);
    const over = M.barUsed(bar) > M.barCap(song, bi);
    const names = bi === 0 ? `<div class="ed-names">${song.tuning.map((m, i) => `<span>${i === 0 ? M.pitchClass(m).toLowerCase() : M.pitchClass(m)}</span>`).join('')}</div>` : '';
    return `<div class="ed-bar${over ? ' over' : ''}" data-bi="${bi}" style="--n:${this.n}">
<div class="ed-bar-head"><span class="ed-bar-no">${bi + 1}</span>${ts ? `<span class="ed-ts">${ts[0]}/${ts[1]}</span>` : ''}${bar.label ? `<span class="ed-label">${esc(bar.label)}</span>` : ''}</div>
${names}<div class="ed-cols">${bar.beats.map((b, ji) => this.colHtml(bi, ji, b)).join('')}</div></div>`;
  }
  colHtml(bi, ji, b) {
    const w = Math.round((COLW[b.d] || 30) * (b.dot ? 1.2 : 1) * (b.tup ? 0.9 : 1));
    let cells = '';
    for (let s = 1; s <= this.n; s++) {
      const note = M.noteAt(b, s);
      cells += `<div class="ed-cell" data-s="${s}">${note ? this.noteHtml(bi, ji, note) : ''}</div>`;
    }
    const lab = this.labels(bi, ji, b);
    return `<div class="ed-col" data-ji="${ji}" style="width:${w}px"><div class="ed-fx" title="${esc(lab)}">${esc(lab)}</div>${cells}<div class="ed-rhy">${rhythmSvg(b)}</div></div>`;
  }
  nextNote(bi, ji, s) { const p = this.step({ bi, ji }, 1); return p ? M.noteAt(this.beat(p), s) : null; }
  noteHtml(bi, ji, n) {
    const f = n.fx || {};
    let txt = f.x ? 'x' : String(n.f), cls = 'ed-n', pre = '', suf = '';
    if (f.harm === 'nh') txt = `&lt;${txt}&gt;`;
    if (f.g || n.tie) txt = `(${txt})`;
    if (n.tie) cls += ' tie';
    if (f.g) cls += ' ghost';
    if (f.sin) pre = `<i>${f.sin === 'sib' ? '/' : '\\'}</i>`;
    if (f.sout) {
      let up = f.sout === 'sou';
      if (f.sout === 'sl' || f.sout === 'ss') { const nx = this.nextNote(bi, ji, n.s); up = nx ? nx.f >= n.f : true; }
      suf = `<i>${up ? '/' : '\\'}</i>`;
    }
    return `<span class="${cls}">${pre}${txt}${suf}</span>`;
  }
  labels(bi, ji, b) {
    const L = [];
    for (const n of b.notes) {
      const f = n.fx || {};
      if (f.bend) L.push(bendLabel(f.bend));
      if (f.h) { const nx = this.nextNote(bi, ji, n.s); L.push(nx && nx.f < n.f ? 'P' : 'H'); }
      if (f.vib) L.push(f.vib === 'vw' ? '≈≈' : '~');
      if (f.pm) L.push('P.M.');
      if (f.lr) L.push('L.R.');
      if (f.harm) L.push({ nh: 'N.H.', ph: 'P.H.', ah: 'A.H.' }[f.harm]);
      if (f.ac) L.push('>');
      if (f.st) L.push('·');
    }
    if (b.tap) L.push('T');
    return [...new Set(L)].join(' ');
  }
  colEl(bi, ji) { return this.root.querySelector(`.ed-bar[data-bi="${bi}"] .ed-col[data-ji="${ji}"]`); }
  clampCursor() {
    const bars = this.song.bars, c = this.cur;
    c.bi = Math.max(0, Math.min(c.bi, bars.length - 1));
    c.ji = Math.max(0, Math.min(c.ji, bars[c.bi].beats.length - 1));
    c.s = Math.max(1, Math.min(c.s, this.n));
  }
  updateCursor(scroll = false) {
    if (!this.song) return;
    this.root.querySelectorAll('.cur,.cur-col,.sel').forEach(el => el.classList.remove('cur', 'cur-col', 'sel'));
    this.clampCursor();
    if (this.sel) for (const [b, j] of this.range()) this.colEl(b, j)?.classList.add('sel');
    const { bi, ji, s } = this.cur, col = this.colEl(bi, ji);
    if (col) {
      col.classList.add('cur-col');
      col.querySelector(`.ed-cell[data-s="${s}"]`)?.classList.add('cur');
      if (scroll) col.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    this.opts.onCursor?.(this.state());
  }
  state() { const beat = this.beat(); return { ...this.cur, beat, note: M.noteAt(beat, this.cur.s), hasSel: !!this.sel, dflt: this.dflt, tuning: this.song.tuning }; }
  setPlaying(bi, ji) {
    this.root.querySelector('.ed-col.playing')?.classList.remove('playing');
    if (bi == null || ji == null || ji < 0) return;
    const col = this.colEl(bi, ji); if (!col) return;
    col.classList.add('playing');
    const r = col.getBoundingClientRect(), v = this.root.getBoundingClientRect();
    if (r.top < v.top + 20 || r.bottom > v.bottom - 20) this.root.scrollTo({ top: this.root.scrollTop + (r.top - v.top) - v.height / 3, behavior: 'smooth' });
  }

  /* ───── positions & selection ───── */
  step({ bi, ji }, delta) {
    const bars = this.song.bars; ji += delta;
    while (ji < 0) { bi--; if (bi < 0) return null; ji += bars[bi].beats.length; }
    while (ji >= bars[bi].beats.length) { ji -= bars[bi].beats.length; bi++; if (bi >= bars.length) return null; }
    return { bi, ji };
  }
  lin(p) { let k = 0; for (let b = 0; b < p.bi; b++) k += this.song.bars[b].beats.length; return k + p.ji; }
  fromLin(k) {
    for (let b = 0; b < this.song.bars.length; b++) { const L = this.song.bars[b].beats.length; if (k < L) return { bi: b, ji: k }; k -= L; }
    return null;
  }
  range() {
    if (!this.sel) return [];
    let { a, b } = this.sel;
    if (this.lin(a) > this.lin(b)) [a, b] = [b, a];
    const out = [];
    for (let bi = a.bi; bi <= b.bi && bi < this.song.bars.length; bi++) {
      const beats = this.song.bars[bi].beats, from = bi === a.bi ? a.ji : 0, to = bi === b.bi ? b.ji : beats.length - 1;
      for (let ji = from; ji <= Math.min(to, beats.length - 1); ji++) out.push([bi, ji]);
    }
    return out;
  }
  targets() { return this.sel ? this.range() : [[this.cur.bi, this.cur.ji]]; }

  /* ───── mouse ───── */
  onMouseDown(e) {
    if (!this.song || e.button !== 0) return;
    if (e.target.closest('.ed-addbar')) { e.preventDefault(); this.focus(); return this.cmd('bar-append'); }
    const col = e.target.closest('.ed-col'); if (!col) return;
    e.preventDefault(); this.focus();
    const bi = +col.closest('.ed-bar').dataset.bi, ji = +col.dataset.ji;
    const cell = e.target.closest('.ed-cell'), s = cell ? +cell.dataset.s : this.cur.s;
    if (e.shiftKey) this.sel = { a: this.sel?.a || { bi: this.cur.bi, ji: this.cur.ji }, b: { bi, ji } };
    else { this.sel = null; this.dragFrom = { bi, ji }; }
    this.cur = { bi, ji, s }; this.typed = null;
    this.updateCursor();
    this.opts.onSeek?.(bi, ji);
  }
  onMouseMove(e) {
    if (!this.dragFrom || !(e.buttons & 1)) return;
    const col = e.target.closest('.ed-col'); if (!col) return;
    const p = { bi: +col.closest('.ed-bar').dataset.bi, ji: +col.dataset.ji };
    if (!this.sel && p.bi === this.dragFrom.bi && p.ji === this.dragFrom.ji) return;
    if (this.sel && this.sel.b.bi === p.bi && this.sel.b.ji === p.ji) return;
    this.sel = { a: this.dragFrom, b: p }; this.cur = { ...p, s: this.cur.s };
    this.updateCursor();
  }

  /* ───── keyboard ───── */
  onKey(e) {
    if (!this.song) return;
    const k = e.key;
    if (e.ctrlKey || e.metaKey) {
      const map = { z: () => (e.shiftKey ? this.redo() : this.undo()), y: () => this.redo(), c: () => this.copy(), x: () => this.cut(),
        v: () => this.paste(), d: () => this.cmd('bar-dup'), a: () => this.selectAll() };
      const fn = map[k.toLowerCase()];
      if (fn) { e.preventDefault(); fn(); }
      else if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); this.cmd('beat-delete'); }
      return;
    }
    if (e.altKey) return;
    if (/^[0-9]$/.test(k)) { e.preventDefault(); return this.typeDigit(+k); }
    const keys = {
      ArrowRight: () => this.move(1, e.shiftKey), ArrowLeft: () => this.move(-1, e.shiftKey), Enter: () => this.move(1),
      ArrowUp: () => this.moveString(-1), ArrowDown: () => this.moveString(1),
      Home: () => this.jump(0), End: () => this.jump(Infinity), PageDown: () => this.moveBar(1), PageUp: () => this.moveBar(-1),
      Delete: () => this.clearNotes(), Backspace: () => this.backspace(), Insert: () => this.cmd('beat-insert'),
      Escape: () => { this.sel = null; this.updateCursor(); },
      '+': () => this.durStep(-1), '=': () => this.durStep(-1), '-': () => this.durStep(1), _: () => this.durStep(1), '.': () => this.cmd('dot'),
      r: () => this.cmd('rest'), i: () => this.toggleTie(), t: () => this.toggleTap(),
      h: () => this.toggleFx('h', 1), p: () => this.toggleFx('h', 1), b: () => this.cycleFx('bend', BEND_CYCLE),
      v: () => this.cycleFx('vib', ['v', 'vw']), s: () => this.cycleFx('sout', ['sl', 'ss']), m: () => this.toggleFx('pm', 1),
      x: () => this.toggleFx('x', 1), g: () => this.toggleFx('g', 1), l: () => this.toggleFx('lr', 1), a: () => this.toggleFx('ac', 1),
      n: () => this.cycleFx('harm', ['nh', 'ph', 'ah']), '?': () => this.opts.onHelp?.(),
    };
    const fn = keys[k] || (k.length === 1 ? keys[k.toLowerCase()] : null);
    if (fn) { e.preventDefault(); fn(); }
  }
  move(delta, extend = false) {
    let p = this.step(this.cur, delta);
    if (!p && delta > 0) {
      const song = this.song, last = song.bars.at(-1);
      if (last.beats.every(M.isEmpty)) return;
      this.mutate(() => song.bars.push(M.emptyBar(M.barCap(song, song.bars.length - 1), this.dflt.d)), { keepSel: extend });
      p = this.step(this.cur, delta);
    }
    if (!p) return;
    this.sel = extend ? { a: this.sel?.a || { bi: this.cur.bi, ji: this.cur.ji }, b: p } : null;
    this.cur = { ...p, s: this.cur.s }; this.typed = null;
    this.updateCursor(true);
    this.opts.onSeek?.(p.bi, p.ji);
  }
  moveString(d) { this.cur.s = Math.max(1, Math.min(this.n, this.cur.s + d)); this.typed = null; this.updateCursor(true); }
  jump(where) { this.cur.ji = where === 0 ? 0 : this.song.bars[this.cur.bi].beats.length - 1; this.sel = null; this.updateCursor(true); this.opts.onSeek?.(this.cur.bi, this.cur.ji); }
  moveBar(d) { this.cur.bi = Math.max(0, Math.min(this.song.bars.length - 1, this.cur.bi + d)); this.sel = null; this.updateCursor(true); this.opts.onSeek?.(this.cur.bi, this.cur.ji); }
  selectAll() {
    const last = this.song.bars.length - 1;
    this.sel = { a: { bi: 0, ji: 0 }, b: { bi: last, ji: this.song.bars[last].beats.length - 1 } };
    this.updateCursor();
  }

  /* ───── undo / redo ───── */
  snapshot() { return JSON.stringify({ song: this.song, cur: this.cur }); }
  mutate(fn, { merge = false, full = false, keepSel = false } = {}) {
    if (!merge) {
      this.undoStack.push(this.snapshot());
      if (this.undoStack.length > 300) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    fn();
    if (!keepSel) this.sel = null;
    this.clampCursor();
    this.render(full);
    this.opts.onChange?.(this.song);
  }
  restore(snap) {
    const o = JSON.parse(snap);
    for (const key of Object.keys(this.song)) delete this.song[key];
    Object.assign(this.song, o.song);
    this.cur = o.cur; this.sel = null; this.typed = null;
    this.render(true);
    this.opts.onChange?.(this.song);
  }
  undo() { if (!this.undoStack.length) return this.opts.onToast?.('Nothing to undo'); this.redoStack.push(this.snapshot()); this.restore(this.undoStack.pop()); }
  redo() { if (!this.redoStack.length) return this.opts.onToast?.('Nothing to redo'); this.undoStack.push(this.snapshot()); this.restore(this.redoStack.pop()); }
  mutateSong(fn) {
    this.mutate(() => {
      fn(this.song);
      const n = this.n;
      this.song.bars.forEach(b => b.beats.forEach(bt => { bt.notes = bt.notes.filter(x => x.s <= n); }));
    }, { full: true });
  }

  /* ───── editing ───── */
  preview(s, f) { const m = this.song.tuning[s - 1]; if (m != null) this.opts.onPreview?.(m + f); }
  typeDigit(d) {
    const now = performance.now(), { bi, ji, s } = this.cur, t = this.typed;
    let f = d, merge = false;
    if (t && t.bi === bi && t.ji === ji && t.s === s && now - t.t < 900 && t.f > 0 && t.f * 10 + d <= M.MAX_FRET) { f = t.f * 10 + d; merge = true; }
    this.mutate(() => M.setNote(this.song, bi, ji, s, f), { merge });
    this.typed = { bi, ji, s, f, t: now };
    this.preview(s, f);
  }
  placeNote(s, f, advance) {
    this.cur.s = s;
    const { bi, ji } = this.cur;
    this.mutate(() => M.setNote(this.song, bi, ji, s, f));
    this.typed = null; this.preview(s, f);
    if (advance) this.move(1); else this.updateCursor();
  }
  clearNotes() {
    if (this.sel) {
      const r = this.range();
      this.mutate(() => r.forEach(([bi, ji]) => { this.song.bars[bi].beats[ji].notes = []; }));
      return true;
    }
    if (!this.note()) return false;
    const { bi, ji, s } = this.cur;
    this.mutate(() => M.clearNote(this.song, bi, ji, s));
    return true;
  }
  backspace() { if (!this.clearNotes()) this.move(-1); }
  makeRest() { const r = this.targets(); this.mutate(() => r.forEach(([bi, ji]) => { this.song.bars[bi].beats[ji].notes = []; })); }
  setDur(patch) {
    const r = this.targets();
    this.dflt = { d: patch.d ?? this.dflt.d, dot: patch.dot ?? this.dflt.dot, tup: patch.tup ?? this.dflt.tup };
    this.mutate(() => {
      for (const [bi, ji] of r.slice().reverse()) {
        const b = this.song.bars[bi]?.beats[ji]; if (!b) continue;
        M.setDuration(this.song, bi, ji, { d: patch.d ?? b.d, dot: patch.dot ?? b.dot, tup: patch.tup ?? b.tup });
      }
    });
  }
  durStep(dir) {
    const b = this.beat(); if (!b) return;
    const nd = M.DURS[M.DURS.indexOf(b.d) + dir];
    if (nd) this.setDur({ d: nd });
  }
  fxTargets() {
    if (this.sel) return this.range().flatMap(([bi, ji]) => this.song.bars[bi].beats[ji].notes);
    const n = this.note(); return n ? [n] : [];
  }
  applyFx(key, next) {
    const notes = this.fxTargets();
    if (!notes.length) return this.opts.onToast?.('Click a note first (a number on the tab), then add the technique');
    const v = next(notes[0].fx?.[key]);
    this.mutate(() => notes.forEach(n => {
      n.fx ||= {};
      if (v === undefined) delete n.fx[key]; else n.fx[key] = structuredClone(v);
    }), { keepSel: true });
  }
  toggleFx(key, val = 1) { this.applyFx(key, cur => (same(cur, val) ? undefined : val)); }
  cycleFx(key, cycle) {
    this.applyFx(key, cur => { const i = cycle.findIndex(c => same(c, cur)); return i + 1 < cycle.length ? cycle[i + 1] : undefined; });
  }
  toggleTap() {
    const r = this.targets().filter(([bi, ji]) => this.song.bars[bi].beats[ji].notes.length);
    if (!r.length) return this.opts.onToast?.('Click a note first, then add the technique');
    const on = !this.song.bars[r[0][0]].beats[r[0][1]].tap;
    this.mutate(() => r.forEach(([bi, ji]) => { const b = this.song.bars[bi].beats[ji]; if (on) b.tap = true; else delete b.tap; }), { keepSel: true });
  }
  toggleTie() {
    const { bi, ji, s } = this.cur, n = this.note();
    if (n?.tie) return this.mutate(() => { delete n.tie; }, { keepSel: true });
    const p = this.step(this.cur, -1), prev = p && M.noteAt(this.beat(p), s);
    if (!prev) return this.opts.onToast?.('A tie needs a note on the same string just before it');
    this.mutate(() => { M.setNote(this.song, bi, ji, s, prev.f); M.noteAt(this.beat({ bi, ji }), s).tie = true; });
  }
  insertBeat() {
    const { bi, ji } = this.cur;
    this.mutate(() => M.insertBeats(this.song, bi, ji, [{ d: this.dflt.d, dot: this.dflt.dot, tup: this.dflt.tup, notes: [] }]));
  }
  deleteBeats() { const r = this.targets(); this.mutate(() => M.deleteBeats(this.song, r)); }
  copy() {
    const r = this.sel ? this.range() : this.song.bars[this.cur.bi].beats.map((_, ji) => [this.cur.bi, ji]);
    this.clip = r.map(([bi, ji]) => structuredClone(this.song.bars[bi].beats[ji]));
    this.opts.onToast?.(this.sel ? `Copied ${r.length} beat${r.length > 1 ? 's' : ''}` : `Copied bar ${this.cur.bi + 1}. Drag across beats to copy just part of a bar.`);
  }
  cut() {
    if (!this.sel) return this.opts.onToast?.('Select some beats first (drag across them or Shift+click)');
    this.copy(); this.clearNotes();
  }
  paste() {
    if (!this.clip) return this.opts.onToast?.('Nothing copied yet. Select beats and press Ctrl+C.');
    const at = this.lin(this.cur), { bi, ji } = this.cur, n = this.clip.length;
    this.mutate(() => M.insertBeats(this.song, bi, ji, structuredClone(this.clip), true));
    const p = this.fromLin(at + n); if (p) this.cur = { ...p, s: this.cur.s };
    this.updateCursor(true);
  }

  async cmd(name, arg) {
    if (!this.song) return;
    const song = this.song, { bi } = this.cur, cap = () => M.barCap(song, bi);
    switch (name) {
      case 'dur': return this.setDur({ d: arg });
      case 'dot': return this.setDur({ dot: this.beat()?.dot ? 0 : 1 });
      case 'tup': return this.setDur({ tup: this.beat()?.tup === 3 ? 0 : 3 });
      case 'rest': return this.makeRest();
      case 'tie': return this.toggleTie();
      case 'tap': return this.toggleTap();
      case 'undo': return this.undo();
      case 'redo': return this.redo();
      case 'copy': return this.copy();
      case 'cut': return this.cut();
      case 'paste': return this.paste();
      case 'beat-insert': return this.insertBeat();
      case 'beat-delete': return this.deleteBeats();
      case 'bar-append':
        this.mutate(() => song.bars.push(M.emptyBar(M.barCap(song, song.bars.length - 1), this.dflt.d)));
        this.cur = { bi: song.bars.length - 1, ji: 0, s: this.cur.s }; return this.updateCursor(true);
      case 'bar-add':
        this.mutate(() => song.bars.splice(bi + 1, 0, M.emptyBar(cap(), this.dflt.d)));
        this.cur = { bi: bi + 1, ji: 0, s: this.cur.s }; return this.updateCursor(true);
      case 'bar-insert':
        this.mutate(() => song.bars.splice(bi, 0, M.emptyBar(cap(), this.dflt.d)));
        this.cur.ji = 0; return this.updateCursor(true);
      case 'bar-dup':
        this.mutate(() => { const c = structuredClone(song.bars[bi]); delete c.ts; delete c.label; song.bars.splice(bi + 1, 0, c); });
        this.cur = { bi: bi + 1, ji: this.cur.ji, s: this.cur.s }; this.opts.onToast?.(`Bar ${bi + 1} duplicated`);
        return this.updateCursor(true);
      case 'bar-clear': return this.mutate(() => { song.bars[bi].beats = M.emptyBar(cap(), this.dflt.d).beats; });
      case 'bar-del':
        return this.mutate(() => {
          if (song.bars.length === 1) { song.bars[0].beats = M.emptyBar(cap(), this.dflt.d).beats; return; }
          const [gone] = song.bars.splice(bi, 1);
          if (gone.ts && song.bars[bi] && !song.bars[bi].ts) song.bars[bi].ts = gone.ts;
        });
      case 'bar-label': {
        const v = await this.opts.ask?.(`Section name for bar ${bi + 1}`, song.bars[bi].label || '', 'e.g. Intro, Verse, Solo');
        this.focus();
        if (v == null) return;
        return this.mutate(() => { if (v) song.bars[bi].label = v.slice(0, 40); else delete song.bars[bi].label; });
      }
      case 'bar-ts': {
        const v = await this.opts.ask?.(`Time signature from bar ${bi + 1} on`, M.barTs(song, bi).join('/'), 'e.g. 4/4, 3/4, 6/8');
        this.focus();
        if (!v) return;
        const m = v.match(/^\s*(\d{1,2})\s*\/\s*(2|4|8|16)\s*$/);
        if (!m || +m[1] < 1) return this.opts.onToast?.('Use a format like 3/4 or 6/8');
        const ts = [+m[1], +m[2]];
        return this.mutate(() => {
          if (bi === 0) { song.ts = ts; delete song.bars[0].ts; }
          else if (M.barTs(song, bi - 1).join() === ts.join()) delete song.bars[bi].ts;
          else song.bars[bi].ts = ts;
          M.normalize(song, bi);
        }, { full: true });
      }
    }
  }
}
