/* Fretlab · free guitar tab studio · MIT License
   Tab engine: alphaTab (MPL-2.0) · Audio→Tab: Spotify Basic Pitch (Apache-2.0) · Icons: Lucide (ISC) */
import * as M from './model.js';
import { TabEditor, BENDS, SLIDES_OUT, SLIDES_IN, HARMS } from './editor.js';
import { transcribe } from './transcribe.js';

const AT_VER = '1.9.0';
const AT_CDN = `https://cdn.jsdelivr.net/npm/@coderline/alphatab@${AT_VER}/dist/`;

/* ───────── helpers ───────── */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const safeName = s => (s || 'tab').replace(/[^\p{L}\p{N} _.-]+/gu, '').trim() || 'tab';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function toast(msg, ms = 2800) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), ms);
}
function download(name, data, type = 'application/octet-stream') {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function bufToB64(buf) {
  const b = new Uint8Array(buf); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
const b64ToBuf = str => Uint8Array.from(atob(str), c => c.charCodeAt(0)).buffer;
async function pack(str) {
  const stream = new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return bufToB64(await new Response(stream).arrayBuffer()).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function unpack(code) {
  const bytes = b64ToBuf(code.replace(/-/g, '+').replace(/_/g, '/'));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
}
function relTime(ts) {
  const s = (Date.now() - ts) / 1000, rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (s < 60) return 'just now';
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  if (s < 7 * 86400) return rtf.format(-Math.round(s / 86400), 'day');
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: s > 300 * 86400 ? 'numeric' : undefined });
}
const metaRe = key => new RegExp(String.raw`^[ \t]*\\${key}[ \t]+"([^"\n]*)"[ \t]*$`, 'mi');
const texMeta = (tex, key) => ((tex || '').match(metaRe(key)) || [])[1] || '';
function setTexMeta(tex, key, val) {
  const line = `\\${key} "${String(val).replace(/"/g, "'")}"`;
  return metaRe(key).test(tex) ? tex.replace(metaRe(key), line) : `${line}\n${tex}`;
}

/* ───────── icons (Lucide, ISC) ───────── */
const svg = d => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const STAR = '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2';
const IC = {
  play: svg('<polygon points="6 3 20 12 6 21 6 3" fill="currentColor"/>'),
  pause: svg('<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/>'),
  back: svg('<polygon points="19 20 9 12 19 4 19 20" fill="currentColor"/><line x1="5" y1="19" x2="5" y2="5"/>'),
  next: svg('<polygon points="5 4 15 12 5 20 5 4" fill="currentColor"/><line x1="19" y1="5" x2="19" y2="19"/>'),
  star: svg(`<polygon points="${STAR}"/>`),
  starFill: svg(`<polygon points="${STAR}" fill="currentColor"/>`),
  listPlus: svg('<path d="M11 12H3"/><path d="M16 6H3"/><path d="M16 18H3"/><path d="M18 9v6"/><path d="M21 12h-6"/>'),
  trash: svg('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  upload: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>'),
  download: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'),
  share: svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>'),
  repeat: svg('<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'),
  video: svg('<path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>'),
  undo: svg('<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>'),
  redo: svg('<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/>'),
  sliders: svg('<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>'),
  keyboard: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>'),
  volume: svg('<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>'),
  pencil: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
  music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
};

/* ───────── storage (IndexedDB) ───────── */
const DB = (() => {
  let dbp;
  const open = () => dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('fretlab', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('tabs', { keyPath: 'id' }); r.result.createObjectStore('lists', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = async (store, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode), req = fn(t.objectStore(store));
      t.oncomplete = () => res(req?.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    all: s => tx(s, 'readonly', st => st.getAll()),
    get: (s, id) => tx(s, 'readonly', st => st.get(id)),
    put: (s, v) => tx(s, 'readwrite', st => st.put(v)),
    del: (s, id) => tx(s, 'readwrite', st => st.delete(id)),
  };
})();

/* ───────── starter content (original / public domain; upgraded to the editor when opened) ───────── */
const DEMO_TOUR = String.raw`\title "Technique Tour"
\artist "Fretlab"
\tempo 90
\track "Lead"
\tuning E4 B3 G3 D3 A2 E2
\instrument 29
:8 5.3{h} 7.3 5.2 8.2{h} 5.2 5.3 :4 7.3{b (0 4 0)} |
:8 8.1{h} 5.1 8.2{h} 5.2 5.3 7.3{sl} :4 9.3{v} |
:8 7.4{pm} 7.4{pm} 5.4{pm} 5.4{pm} 7.5{pm} 7.5{pm} 5.5{pm} 5.5{pm} |
:4 8.2{b (0 4)} 8.2{b (4 0)} :8 5.1 x.1 :4 7.3{b (0 2)} |
:2 (12.4{nh} 12.3{nh} 12.2{nh}) 5.1{vw}`;
const DEMO_ODE = String.raw`\title "Ode to Joy"
\artist "Beethoven (public domain)"
\tempo 110
\track "Melody"
\tuning E4 B3 G3 D3 A2 E2
\instrument 29
:4 0.1 0.1 1.1 3.1 | 3.1 1.1 0.1 3.2 | 1.2 1.2 3.2 0.1 | 0.1{d} :8 3.2 :2 3.2 |
:4 0.1 0.1 1.1 3.1 | 3.1 1.1 0.1 3.2 | 1.2 1.2 3.2 0.1 | 3.2{d} :8 1.2 :2 1.2{v}`;
async function seed() {
  if (localStorage.getItem('fl-seeded')) return;
  const now = Date.now();
  await DB.put('tabs', { id: uid(), kind: 'tex', title: 'Technique Tour', artist: 'Fretlab', tex: DEMO_TOUR, fav: true, created: now, updated: now });
  await DB.put('tabs', { id: uid(), kind: 'tex', title: 'Ode to Joy', artist: 'Beethoven (public domain)', tex: DEMO_ODE, fav: false, created: now - 1, updated: now - 1 });
  localStorage.setItem('fl-seeded', '1');
}

/* ───────── state ───────── */
let api = null, cur = null, curSaved = false, dirty = false, view = null, mode = 'edit';
let libFilter = 'all', selList = null, sharedTab = null, zoom = +localStorage.getItem('fl-zoom') || 1;
let renderedId = null, renderingId = null, serialMap = null, errLine = null, lastTexError = null;
let fretOpen = localStorage.getItem('fl-fret') === '1';
const PL = { list: null, i: 0 };
const P = { ready: false, playing: false, pos: { currentTime: 0, endTime: 0 } };
const pending = { backingFile: null, autoplay: false, focusListName: false };

/* note preview: a tiny plucked-string synth (Karplus–Strong) so you hear notes as you type them */
const Pluck = {
  ctx: null, on: localStorage.getItem('fl-hear') !== '0',
  play(midi) {
    if (!this.on) return;
    try {
      const ctx = this.ctx ??= new AudioContext();
      if (ctx.state === 'suspended') ctx.resume();
      const sr = ctx.sampleRate, freq = 440 * 2 ** ((midi - 69) / 12), len = Math.floor(sr * 1.3);
      const buf = ctx.createBuffer(1, len, sr), out = buf.getChannelData(0);
      const period = Math.max(2, Math.round(sr / freq)), ring = new Float32Array(period);
      for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
      for (let i = 0, p = 0; i < len; i++) { const a = ring[p], b = ring[(p + 1) % period]; out[i] = a; ring[p] = 0.4985 * (a + b); p = (p + 1) % period; }
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buf; g.gain.value = 0.28; src.connect(g).connect(ctx.destination); src.start();
    } catch { /* no audio available */ }
  },
};

const editor = new TabEditor($('#tab-editor'), {
  onChange: onEditorChange, onCursor: onEditorCursor, onSeek: onEditorSeek,
  onPreview: m => Pluck.play(m), onToast: toast, ask, onHelp: () => $('#dlg-keys').showModal(),
});

/* ───────── router ───────── */
function go(path, { replace = false } = {}) {
  const h = '#' + (path.startsWith('/') ? path : '/' + path);
  if (location.hash === h) return route();
  if (replace) { history.replaceState(null, '', h); route(); } else location.hash = h;
}
window.addEventListener('hashchange', route);
let routeSeq = 0;
async function route() {
  const seq = ++routeSeq, stale = () => seq !== routeSeq;
  const h = location.hash;
  if (h.startsWith('#s=')) return openShareCode(h.slice(3));
  const [name = 'library', a, b] = h.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  switch (name) {
    case 'library': case 'transcribe': case 'help': return showView(name);
    case 'setlists': if (a) selList = a; return showView('setlists');
    case 'studio': {
      if (cur) return go(curSaved ? `/tab/${cur.id}` : '/shared', { replace: true });
      const last = localStorage.getItem('fl-last');
      const tab = (last && await DB.get('tabs', last)) || (await allTabsSorted())[0];
      if (stale()) return;
      return tab ? go(`/tab/${tab.id}`, { replace: true }) : newTab({ replace: true });
    }
    case 'tab': {
      if (cur?.id === a && curSaved) { PL.list = null; updateSetNav(); return showView('studio'); }
      const tab = await DB.get('tabs', a);
      if (stale()) return;
      if (!tab) { toast('That tab no longer exists'); return go('/library', { replace: true }); }
      return openTab(tab);
    }
    case 'shared':
      if (!sharedTab) return go('/library', { replace: true });
      if (cur === sharedTab) return showView('studio');
      return openTab(sharedTab, { unsaved: true });
    case 'play': {
      const l = await DB.get('lists', a), i = Math.max(0, parseInt(b, 10) || 0);
      if (stale()) return;
      if (!l?.items.length) { toast('That setlist is empty'); return go('/setlists', { replace: true }); }
      if (i >= l.items.length) { pending.autoplay = false; toast('End of setlist 🎉'); return go(`/setlists/${l.id}`, { replace: true }); }
      if (cur?.id === l.items[i] && PL.list?.id === l.id && PL.i === i) { PL.list = l; updateSetNav(); return showView('studio'); }
      const tab = await DB.get('tabs', l.items[i]);
      if (stale()) return;
      if (!tab) { toast('Skipping a deleted tab'); return go(`/play/${l.id}/${i + 1}`, { replace: true }); }
      PL.list = l; PL.i = i;
      return openTab(tab, { keepSet: true });
    }
    default: return go('/library', { replace: true });
  }
}
const TITLES = { library: 'Library', setlists: 'Setlists', transcribe: 'Audio → Tab', help: 'Help' };
function showView(v) {
  if (view === 'studio' && v !== 'studio' && P.playing) api?.pause();
  view = v;
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.view === v));
  document.title = v === 'studio' ? `${cur?.title || 'Untitled'} · Fretlab` : `${TITLES[v]} · Fretlab`;
  if (v === 'library') renderLibrary();
  if (v === 'setlists') renderSetlists();
  if (v === 'studio' && mode !== 'edit' && api?.score && renderedId === cur?.id) requestAnimationFrame(() => api.render());
}

/* ───────── library ───────── */
const allTabsSorted = async () => (await DB.all('tabs')).sort((a, b) => (b.updated || 0) - (a.updated || 0));
const kindLabel = t => (t.kind === 'song' ? 'Tab' : t.kind === 'tex' ? 'Text tab' : ((t.fileName || '').split('.').pop() || 'File').toUpperCase());
async function renderLibrary() {
  const tabs = await allTabsSorted();
  const q = $('#lib-search').value.trim().toLowerCase(), sort = $('#lib-sort').value;
  const list = tabs.filter(t => (libFilter !== 'fav' || t.fav) && (!q || `${t.title} ${t.artist}`.toLowerCase().includes(q)));
  const cmp = (x, y) => (x || '').localeCompare(y || '', undefined, { sensitivity: 'base' });
  if (sort === 'title') list.sort((a, b) => cmp(a.title, b.title));
  if (sort === 'artist') list.sort((a, b) => cmp(a.artist, b.artist) || cmp(a.title, b.title));
  const grid = $('#lib-grid');
  if (!list.length) { grid.innerHTML = `<div class="empty">${tabs.length ? 'Nothing matches.' : 'No tabs yet. Create one or drop a file here.'}</div>`; return; }
  grid.innerHTML = list.map(t => `
    <article class="card tab-card" data-id="${esc(t.id)}">
      <div class="tc-top">
        <span class="badge ${t.kind}">${esc(kindLabel(t))}</span>
        <button class="icon-btn ghost sm ${t.fav ? 'on' : ''}" data-act="fav" aria-pressed="${!!t.fav}" title="${t.fav ? 'Remove from favorites' : 'Add to favorites'}" aria-label="Favorite">${t.fav ? IC.starFill : IC.star}</button>
      </div>
      <a class="tc-link" href="#/tab/${encodeURIComponent(t.id)}"><span class="tc-title">${esc(t.title || 'Untitled')}</span></a>
      <div class="tc-artist">${esc(t.artist || 'Unknown artist')}</div>
      <div class="tc-foot">
        <span class="tc-date">Edited ${esc(relTime(t.updated || t.created || Date.now()))}</span>
        <button class="icon-btn ghost sm" data-act="list" title="Add to setlist" aria-label="Add to setlist">${IC.listPlus}</button>
        <button class="icon-btn ghost sm danger" data-act="del" title="Delete" aria-label="Delete">${IC.trash}</button>
      </div>
    </article>`).join('');
}
$('#lib-grid').addEventListener('click', async e => {
  const btn = e.target.closest('[data-act]'); if (!btn) return;
  e.preventDefault();
  const id = btn.closest('.tab-card').dataset.id, tab = await DB.get('tabs', id); if (!tab) return;
  const act = btn.dataset.act;
  if (act === 'list') return openAddToList(id);
  if (act === 'fav') { tab.fav = !tab.fav; await DB.put('tabs', tab); if (cur?.id === id) { cur.fav = tab.fav; updateFav(); } return renderLibrary(); }
  if (act === 'del') {
    if (!confirm(`Delete "${tab.title}"? This can't be undone.`)) return;
    await DB.del('tabs', id);
    for (const l of await DB.all('lists')) if (l.items.includes(id)) { l.items = l.items.filter(x => x !== id); await DB.put('lists', l); }
    if (cur?.id === id) { cur = null; renderedId = null; }
    if (localStorage.getItem('fl-last') === id) localStorage.removeItem('fl-last');
    renderLibrary(); toast('Deleted');
  }
});
$('#lib-filter').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; libFilter = b.dataset.f; $$('#lib-filter button').forEach(x => x.classList.toggle('on', x === b)); renderLibrary(); };
$('#lib-search').oninput = debounce(renderLibrary, 150);
$('#lib-sort').onchange = () => { localStorage.setItem('fl-sort', $('#lib-sort').value); renderLibrary(); };
$('#btn-new').onclick = () => newTab();
$('#file-upload').onchange = e => { importFiles([...e.target.files]); e.target.value = ''; };

async function newTab({ replace = false } = {}) {
  const now = Date.now(), song = M.newSong(editor.dflt.d || 8);
  const tab = { id: uid(), kind: 'song', song, title: song.title, artist: '', fav: false, created: now, updated: now };
  await DB.put('tabs', tab);
  go(`/tab/${tab.id}`, { replace });
  setTimeout(() => toast('Click a string and type a fret number. Press → for the next beat.', 4500), 300);
}

const SCORE_EXT = /^(gp|gp3|gp4|gp5|gpx|xml|musicxml|mxl|capx)$/;
async function importFiles(files) {
  let last = null, added = 0;
  for (const f of files) {
    const ext = f.name.split('.').pop().toLowerCase(), base = f.name.replace(/\.[^.]+$/, ''), now = Date.now();
    let tab;
    if (['atex', 'tex', 'txt'].includes(ext)) {
      const tex = await f.text(), r = M.parseTex(tex);
      if (r.score) {
        const { song } = M.fromScore(r.score, 0); song.title ||= base;
        tab = { id: uid(), kind: 'song', song, title: song.title, artist: song.artist, fav: false, created: now, updated: now };
      } else tab = { id: uid(), kind: 'tex', tex, title: texMeta(tex, 'title') || base, artist: texMeta(tex, 'artist'), fav: false, created: now, updated: now };
    } else if (SCORE_EXT.test(ext)) {
      tab = { id: uid(), kind: 'file', file: await f.arrayBuffer(), fileName: f.name, title: base, artist: '', needsMeta: true, fav: false, created: now, updated: now };
    } else if (f.type.startsWith('audio/')) { go('/transcribe'); setTrFile(f); toast('Audio file: turn it into a tab here'); continue; }
    else { toast(`Skipped ${f.name}: unsupported file type`); continue; }
    await DB.put('tabs', tab); last = tab; added++;
  }
  if (added === 1) go(`/tab/${last.id}`);
  else if (added > 1) { if (view === 'library') renderLibrary(); else go('/library'); toast(`Added ${added} tabs`); }
}

let dragDepth = 0;
document.addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; $('#dropzone').hidden = false; } });
document.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#dropzone').hidden = true; } });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => {
  e.preventDefault(); dragDepth = 0; $('#dropzone').hidden = true;
  const files = [...(e.dataTransfer?.files || [])]; if (!files.length) return;
  if (view === 'transcribe' && files[0].type.startsWith('audio/')) setTrFile(files[0]); else importFiles(files);
});

$('#btn-backup').onclick = async () => {
  await flushSave();
  const tabs = await DB.all('tabs'), lists = await DB.all('lists');
  const data = { app: 'fretlab', v: 2, at: new Date().toISOString(), lists, tabs: tabs.map(t => (t.file ? { ...t, file: bufToB64(t.file), fileB64: true } : t)) };
  download(`fretlab-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data), 'application/json');
  toast(`Backed up ${tabs.length} tabs and ${lists.length} setlists`);
};
$('#restore-file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'fretlab') throw new Error('not a Fretlab backup');
    for (const t of data.tabs || []) { if (t.fileB64) { t.file = b64ToBuf(t.file); delete t.fileB64; } await DB.put('tabs', t); }
    for (const l of data.lists || []) await DB.put('lists', l);
    toast(`Restored ${data.tabs?.length || 0} tabs and ${data.lists?.length || 0} setlists`); renderLibrary();
  } catch { toast('That backup file could not be read'); }
};

/* ───────── tab engine (alphaTab) ───────── */
function ensureApi() {
  if (api) return api;
  if (!window.alphaTab) { toast("Couldn't load the tab engine. Check your connection and reload.", 6000); throw new Error('alphaTab missing'); }
  api = new alphaTab.AlphaTabApi($('#at'), {
    core: { fontDirectory: AT_CDN + 'font/' },
    display: { staveProfile: alphaTab.StaveProfile.Tab, layoutMode: alphaTab.LayoutMode.Page, scale: zoom },
    player: { enablePlayer: true, enableCursor: true, enableUserInteraction: true,
      soundFont: AT_CDN + 'soundfont/sonivox.sf2', scrollElement: $('#viewport'), scrollOffsetY: -60 },
  });
  $('#zoom-val').textContent = Math.round(zoom * 100) + '%';
  api.soundFontLoad.on(e => { $('#sf-pct').textContent = Math.round((e.loaded / e.total) * 100) + '%'; });
  api.playerReady.on(() => { P.ready = true; $('#sf-load').hidden = true; $('#pl-play').disabled = false; applyPlayerSettings(); });
  api.playerStateChanged.on(e => {
    P.playing = e.state === 1;
    setPlayIcon();
    if (e.stopped) editor.setPlaying(null);
    Backing.onTabState(P.playing, e.stopped);
  });
  let lastSec = -1;
  api.playerPositionChanged.on(e => {
    P.pos = e;
    const sec = Math.floor(e.currentTime / 1000);
    if (sec !== lastSec) { lastSec = sec; $('#pl-cur').textContent = fmt(e.currentTime); $('#pl-end').textContent = fmt(e.endTime); }
    $('#pl-fill').style.width = (e.endTime ? (e.currentTime / e.endTime) * 100 : 0) + '%';
    Backing.onTabTick();
  });
  api.playedBeatChanged?.on(beat => {
    if (mode !== 'edit' || !serialMap || !beat?.voice || !P.playing) return;
    const bi = beat.voice.bar.index;
    editor.setPlaying(bi, serialMap[bi]?.[beat.index]);
  });
  api.playerFinished.on(() => { if (PL.list && $('#set-auto').checked) setTimeout(() => setGo(1, true), 1500); });
  api.scoreLoaded.on(onScoreLoaded);
  api.renderFinished.on(() => {
    renderedId = renderingId ?? cur?.id;
    if (cur?.kind === 'tex' && lastTexError) return;
    scoreState('ready');
    if (cur?.kind === 'tex') setStatus('ok', '✓ Looks good. You can open it in the visual editor.');
  });
  api.error.on(err => {
    console.error(err);
    if (cur?.kind === 'tex') return handleTexError(M.diagnose(err), false);
    if (cur?.kind === 'song') return showEngineBanner({ score: null, error: M.diagnose(err) });
    $('#score-error-title').textContent = "This file couldn't be opened";
    $('#score-error-msg').textContent = String(err?.message || err);
    $('#score-error-goto').hidden = true;
    scoreState('error');
  });
  return api;
}
function scoreState(state) {
  $('#score-loading').hidden = state !== 'loading';
  $('#score-error').hidden = state !== 'error';
  $('#stale-banner').hidden = state !== 'stale';
  $('#paper').classList.toggle('hide', state === 'loading' || state === 'error');
  $('#paper').classList.toggle('dim', state === 'stale');
}
function onScoreLoaded(score) {
  const sel = $('#track-sel');
  sel.innerHTML = score.tracks.map((t, i) => `<option value="${i}">${esc(t.name || `Track ${i + 1}`)}</option>`).join('');
  const multi = score.tracks.length > 1;
  sel.hidden = !multi; $('#solo-wrap').hidden = !multi; $('#track-solo').checked = false;
  if (!cur || cur.kind !== 'file') return;
  let idx = cur.track ?? pickGuitarTrack(score);
  if (idx >= score.tracks.length) idx = 0;
  sel.value = idx;
  if (idx !== 0) api.renderTracks([score.tracks[idx]]);
  if (cur.needsMeta) {
    cur.title = score.title || cur.title; cur.artist = score.artist || ''; delete cur.needsMeta;
    $('#meta-title').value = cur.title; $('#meta-artist').value = cur.artist;
    document.title = `${cur.title} · Fretlab`; markDirty();
  }
}
function pickGuitarTrack(score) {
  const ok = t => !t.staves?.some(s => s.isPercussion) && t.staves?.some(s => (s.tuning?.length || 0) >= 6);
  let i = score.tracks.findIndex(t => ok(t) && /lead|solo|guit/i.test(t.name || ''));
  if (i < 0) i = score.tracks.findIndex(ok);
  return Math.max(0, i);
}

/* ───────── studio ───────── */
function upgradeTex(tab) {
  const r = M.parseTex(tab.tex || '');
  if (!r.score) return false;
  const { song, lossy } = M.fromScore(r.score, 0);
  song.title = tab.title || song.title; song.artist = tab.artist ?? song.artist;
  tab.kind = 'song'; tab.song = song; tab.texOriginal = tab.tex; delete tab.tex;
  toast(lossy ? 'Opened in the click-to-edit editor (a few details were simplified)' : 'Opened in the new click-to-edit editor ✨', 3500);
  return true;
}

async function openTab(tab, { keepSet = false, unsaved = false } = {}) {
  await flushSave();
  if (!keepSet) PL.list = null;
  updateSetNav();
  cur = unsaved ? tab : { ...tab };
  curSaved = !unsaved; dirty = false;
  const upgraded = cur.kind === 'tex' && upgradeTex(cur);
  if (curSaved) localStorage.setItem('fl-last', cur.id);
  showView('studio');
  ensureApi();
  if (P.playing) api.stop();
  resetPlayerUI(); editor.setPlaying(null);
  $('#unsaved-bar').hidden = curSaved;
  $('#meta-title').value = cur.title || ''; $('#meta-artist').value = cur.artist || '';
  document.title = `${cur.title || 'Untitled'} · Fretlab`;
  updateFav(); updateSaveBtn();
  if (pending.autoplay) { pending.autoplay = false; playWhenLoaded(); }
  renderedId = null; renderingId = cur.id; serialMap = null; errLine = null; lastTexError = null;
  $('#engine-banner').hidden = true; $('#track-sel').hidden = true; $('#solo-wrap').hidden = true;

  if (cur.kind === 'song') {
    editor.load(cur.song); buildFretboard();
    setMode(localStorage.getItem('fl-mode') === 'sheet' ? 'sheet' : 'edit');
    compileNow();
    if (mode === 'edit') setTimeout(() => editor.focus(), 60);
  } else if (cur.kind === 'tex') {
    setMode('text');
    $('#tex').value = cur.tex || ''; $('#tex').scrollTop = 0; updateGutter(true);
    renderLegacyTex(true);
  } else {
    setMode('sheet'); scoreState('loading');
    api.load(new Uint8Array(cur.file.slice(0)));
  }
  if (upgraded && curSaved) markDirty();

  $('#speed').value = cur.speed || 100; onSpeedInput(false);
  Backing.clear(false); showBacking(false);
  $('#bk-offset').value = cur.backing?.offset ?? 0;
  $('#yt-url').value = cur.backing?.yt || '';
  if (cur.backing?.yt) { showBacking(true); Backing.loadYouTube(cur.backing.yt, false); }
  if (pending.backingFile) {
    Backing.loadAudio(pending.backingFile); pending.backingFile = null;
    toast('Original audio loaded as the backing track. Press play to compare.', 4500);
  }
}
function resetPlayerUI() {
  P.pos = { currentTime: 0, endTime: 0 };
  $('#pl-fill').style.width = '0%'; $('#pl-cur').textContent = '0:00'; $('#pl-end').textContent = '0:00';
  setPlayIcon();
}

function setMode(m) {
  if (m === 'edit' && cur?.kind !== 'song') m = cur?.kind === 'tex' ? 'text' : 'sheet';
  mode = m;
  $('#canvas').className = 'canvas mode-' + m;
  $('#tb-edit').hidden = m !== 'edit';
  $('#tb-sheet').hidden = m === 'edit';
  $('#hint-bar').hidden = m !== 'edit';
  $('#fretpanel').hidden = m !== 'edit' || !fretOpen;
  $('#mode-seg').hidden = cur?.kind !== 'song';
  $('#btn-settings').hidden = cur?.kind !== 'song';
  $$('#mode-seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  $('#btn-edit-track').hidden = cur?.kind !== 'file';
  if (m !== 'edit') editor.setPlaying(null);
  if (m === 'sheet' && cur?.kind === 'song' && renderedId !== cur.id) scoreState('loading');
  if (m !== 'edit' && api?.score && renderedId === cur?.id) requestAnimationFrame(() => api.render());
  if (m === 'edit' || m === 'sheet') localStorage.setItem('fl-mode', m);
  updateLoopRange();
}
$('#mode-seg').onclick = e => {
  const b = e.target.closest('[data-mode]'); if (!b) return;
  setMode(b.dataset.mode);
  if (mode === 'edit') editor.focus();
};

/* compile the song for playback and the sheet view (never blocks editing) */
let compiled = null;
function compileNow() {
  if (!api || cur?.kind !== 'song') return;
  let res;
  try { res = M.compile(cur.song); }
  catch (e) { console.error(e); res = { score: null, safeBars: [], error: { message: String(e?.message || e), items: [] } }; }
  compiled = res;
  showEngineBanner(res);
  if (!res.score) {
    if (renderedId !== cur.id) {
      $('#score-error-title').textContent = "Playback couldn't be prepared";
      $('#score-error-msg').textContent = res.error?.message || '';
      $('#score-error-goto').hidden = true;
      scoreState('error');
    }
    return;
  }
  serialMap = res.map; renderingId = cur.id;
  if (renderedId !== cur.id) scoreState('loading');
  api.renderScore(res.score);
}
const compileSoon = debounce(compileNow, 350);

/* small, closable notice in the bottom-right corner */
function showEngineBanner(res) {
  const b = $('#engine-banner');
  if (res.score && !res.safeBars?.length) { b.hidden = true; return; }
  const bars = res.safeBars || [];
  const sig = res.score ? bars.join(',') : 'fail';
  if (cur && localStorage.getItem('fl-notice-' + cur.id) === sig) { b.hidden = true; return; }
  const items = res.error?.items?.length ? res.error.items : [{ message: res.error?.message || 'Unknown problem' }];
  const detail = items.map(i => `${i.line != null ? `Line ${i.line}${i.col != null ? `:${i.col}` : ''} · ` : ''}${i.message}${i.code ? ` (${i.code})` : ''}`).join('\n');
  const list = bars.slice(0, 6).map(i => i + 1).join(', ') + (bars.length > 6 ? '…' : '');
  const msg = res.score
    ? `${bars.length === 1 ? 'Bar' : 'Bars'} ${list} play back without some techniques.`
    : "Playback couldn't be updated. Your edits are saved.";
  b.innerHTML = `<div class="eb-row"><span>⚠ ${esc(msg)}</span><button class="eb-x" type="button" title="Hide" aria-label="Hide">×</button></div>
    <details><summary>Details</summary><pre>${esc(detail)}</pre><button class="btn xs" type="button" id="eb-copy">Copy details</button></details>`;
  b.querySelector('.eb-x').onclick = () => { if (cur) localStorage.setItem('fl-notice-' + cur.id, sig); b.hidden = true; editor.focus(); };
  b.querySelector('#eb-copy').onclick = () => navigator.clipboard?.writeText(detail).then(() => toast('Details copied'), () => {});
  b.hidden = false;
}

/* editor callbacks */
function onEditorChange(song) {
  if (!cur || cur.kind !== 'song') return;
  cur.title = song.title; cur.artist = song.artist;
  markDirty(); compileSoon();
}
function onEditorCursor(st) {
  const b = st.beat, n = st.note, fx = n?.fx || {};
  $$('#tb-dur [data-dur]').forEach(x => x.classList.toggle('on', +x.dataset.dur === (b ? b.d : st.dflt.d)));
  $('#tb-dot').classList.toggle('on', !!b?.dot);
  $('#tb-tup').classList.toggle('on', b?.tup === 3);
  $('#tb-tie').classList.toggle('on', !!n?.tie);
  $$('#tb-edit [data-fx]').forEach(x => {
    const want = x.dataset.val ? JSON.parse(x.dataset.val) : 1;
    x.classList.toggle('on', !!n && JSON.stringify(fx[x.dataset.fx] ?? null) === JSON.stringify(want));
  });
  $$('#tb-edit [data-cmd="tap"]').forEach(x => x.classList.toggle('on', !!b?.tap));
  $('#tb-bend').classList.toggle('on', !!fx.bend);
  $('#tb-slide').classList.toggle('on', !!(fx.sout || fx.sin));
  $('#tb-vib').classList.toggle('on', !!fx.vib);
  $('#tb-more').classList.toggle('on', !!(fx.harm || fx.lr || fx.g || fx.ac || fx.st || b?.tap));
  const m = st.tuning[st.s - 1], sName = m != null ? (st.s === 1 ? M.pitchClass(m).toLowerCase() : M.pitchClass(m)) : '';
  $('#cur-info').textContent = `Bar ${st.bi + 1} · beat ${st.ji + 1} · ${sName} string${n ? ` · fret ${n.f}` : ''}${st.hasSel ? ' · selection' : ''}`;
  updateLoopRange();
}
function onEditorSeek(bi, ji) {
  if (!api || !P.ready || P.playing || renderedId !== cur?.id || cur?.kind !== 'song') return;
  try { api.tickPosition = M.tickOf(cur.song, bi, ji); } catch { /* not ready yet */ }
}

/* toolbar */
function buildToolbar() {
  const item = (label, attrs, key) => `<button type="button" ${attrs}>${esc(label)}${key ? `<kbd>${key}</kbd>` : ''}</button>`;
  const val = v => `data-val='${JSON.stringify(v)}'`;
  $('#menu-bend').innerHTML = BENDS.map(([v, l], i) => item(l, `data-fx="bend" ${val(v)}`, i === 0 ? 'B' : '')).join('');
  $('#menu-slide').innerHTML = SLIDES_OUT.map(([v, l], i) => item(l, `data-fx="sout" ${val(v)}`, i === 0 ? 'S' : '')).join('') + '<hr>' +
    SLIDES_IN.map(([v, l]) => item(l, `data-fx="sin" ${val(v)}`)).join('');
  $('#menu-vib').innerHTML = item('Vibrato', `data-fx="vib" ${val('v')}`, 'V') + item('Wide vibrato', `data-fx="vib" ${val('vw')}`);
  $('#menu-more').innerHTML = HARMS.map(([v, l], i) => item(l, `data-fx="harm" ${val(v)}`, i === 0 ? 'N' : '')).join('') + '<hr>' +
    item('Let ring', 'data-fx="lr"', 'L') + item('Ghost note', 'data-fx="g"', 'G') + item('Tap', 'data-cmd="tap"', 'T') +
    item('Accent', 'data-fx="ac"', 'A') + item('Staccato', 'data-fx="st"');
  $('#menu-bar').innerHTML = item('Insert beat here', 'data-cmd="beat-insert"', 'Ins') + item('Delete beat', 'data-cmd="beat-delete"', 'Ctrl+⌫') + '<hr>' +
    item('Add bar after', 'data-cmd="bar-add"') + item('Insert bar before', 'data-cmd="bar-insert"') + item('Duplicate bar', 'data-cmd="bar-dup"', 'Ctrl+D') +
    item('Clear bar', 'data-cmd="bar-clear"') + item('Delete bar', 'data-cmd="bar-del"') + '<hr>' +
    item('Section name…', 'data-cmd="bar-label"') + item('Time signature…', 'data-cmd="bar-ts"') + '<hr>' +
    item('Copy', 'data-cmd="copy"', 'Ctrl+C') + item('Paste', 'data-cmd="paste"', 'Ctrl+V');
  $('#help-keys').innerHTML = $('#keys-table').outerHTML.replace('id="keys-table"', '');
  $('#tb-hear').classList.toggle('on', Pluck.on);
  $('#tb-fret').classList.toggle('on', fretOpen);
}
const closeMenus = () => $$('.dd-menu.open').forEach(m => m.classList.remove('open'));
$('#tb-edit').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
$('#tb-edit').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.classList.contains('dd-btn')) {
    const m = b.nextElementSibling, open = m.classList.contains('open');
    closeMenus(); if (!open) m.classList.add('open');
    e.stopPropagation(); return;
  }
  closeMenus();
  if (b.dataset.ui) return;
  if (b.dataset.dur) editor.cmd('dur', +b.dataset.dur);
  else if (b.dataset.fx) editor.toggleFx(b.dataset.fx, b.dataset.val ? JSON.parse(b.dataset.val) : 1);
  else if (b.dataset.cmd) editor.cmd(b.dataset.cmd);
  editor.focus();
});
document.addEventListener('click', e => { if (!e.target.closest('.dd')) closeMenus(); $('#export-menu').classList.remove('open'); });
$('#tb-hear').onclick = () => { Pluck.on = !Pluck.on; localStorage.setItem('fl-hear', Pluck.on ? '1' : '0'); $('#tb-hear').classList.toggle('on', Pluck.on); editor.focus(); };
$('#tb-fret').onclick = () => {
  fretOpen = !fretOpen; localStorage.setItem('fl-fret', fretOpen ? '1' : '0');
  $('#tb-fret').classList.toggle('on', fretOpen); $('#fretpanel').hidden = mode !== 'edit' || !fretOpen; editor.focus();
};
$('#tb-keys').onclick = () => $('#dlg-keys').showModal();
$('#keys-close').onclick = () => { $('#dlg-keys').close(); if (mode === 'edit') editor.focus(); };

function buildFretboard() {
  const tun = cur?.song?.tuning || M.TUNINGS[0][1], inlay = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24];
  let html = '<div class="fb-nums"><span></span>' + Array.from({ length: 25 }, (_, f) => `<span class="${inlay.includes(f) ? 'inlay' : ''}">${f}</span>`).join('') + '</div>';
  tun.forEach((m, i) => {
    const nm = i === 0 ? M.pitchClass(m).toLowerCase() : M.pitchClass(m);
    html += `<div class="fb-row"><span class="fb-name">${nm}</span>` +
      Array.from({ length: 25 }, (_, f) => `<button type="button" data-s="${i + 1}" data-f="${f}" title="${nm} string, fret ${f}" aria-label="${nm} string fret ${f}"></button>`).join('') + '</div>';
  });
  $('#fretboard').innerHTML = html;
}
$('#fretboard').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
$('#fretboard').addEventListener('click', e => {
  const b = e.target.closest('button[data-s]'); if (!b || cur?.kind !== 'song') return;
  editor.placeNote(+b.dataset.s, +b.dataset.f, $('#fb-advance').checked);
  editor.focus();
});

/* dialogs */
function ask(title, value = '', placeholder = '') {
  return new Promise(res => {
    const d = $('#dlg-ask'), inp = $('#ask-input');
    $('#ask-title').textContent = title; inp.value = value; inp.placeholder = placeholder;
    let done = false;
    const finish = v => { if (done) return; done = true; d.close(); res(v); };
    $('#ask-ok').onclick = () => finish(inp.value.trim());
    $('#ask-cancel').onclick = () => finish(null);
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); finish(inp.value.trim()); } };
    d.onclose = () => finish(null);
    d.showModal(); inp.select();
  });
}
$('#btn-settings').onclick = () => {
  if (cur?.kind !== 'song') return;
  const s = cur.song;
  $('#set-tempo').value = s.tempo; $('#set-tsn').value = s.ts[0]; $('#set-tsd').value = s.ts[1];
  const idx = M.TUNINGS.findIndex(t => t[1].join() === s.tuning.join());
  $('#set-tuning').innerHTML = M.TUNINGS.map((t, i) => `<option value="${i}">${esc(t[0])}</option>`).join('') +
    (idx < 0 ? `<option value="custom">Current: ${esc(s.tuning.map(M.noteName).join(' '))}</option>` : '');
  $('#set-tuning').value = idx < 0 ? 'custom' : String(idx);
  const sounds = M.SOUNDS.some(x => x[0] === s.sound) ? M.SOUNDS : [...M.SOUNDS, [s.sound, `Instrument ${s.sound}`]];
  $('#set-sound').innerHTML = sounds.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
  $('#set-sound').value = String(s.sound);
  $('#dlg-settings').showModal();
};
$('#set-cancel').onclick = () => { $('#dlg-settings').close(); editor.focus(); };
$('#set-save').onclick = () => {
  const tempo = clamp(Math.round(+$('#set-tempo').value) || 100, 30, 300);
  const ts = [clamp(Math.round(+$('#set-tsn').value) || 4, 1, 16), +$('#set-tsd').value || 4];
  const tv = $('#set-tuning').value, sound = +$('#set-sound').value;
  editor.mutateSong(song => {
    song.tempo = tempo; song.sound = sound;
    if (tv !== 'custom') song.tuning = M.TUNINGS[+tv][1].slice();
    if (song.ts.join() !== ts.join()) { song.ts = ts; delete song.bars[0].ts; M.normalize(song, 0); }
  });
  buildFretboard();
  $('#dlg-settings').close(); editor.focus();
  toast('Song settings saved');
};

/* saving */
let saveTimer;
function markDirty() {
  dirty = true; updateSaveBtn();
  if (curSaved) { clearTimeout(saveTimer); saveTimer = setTimeout(saveCurrent, 900); }
}
async function saveCurrent() {
  if (!cur) return;
  clearTimeout(saveTimer);
  const wasUnsaved = !curSaved;
  cur.updated = Date.now(); cur.created ||= cur.updated;
  await DB.put('tabs', cur);
  curSaved = true; dirty = false; updateSaveBtn();
  if (wasUnsaved) {
    sharedTab = null;
    localStorage.setItem('fl-last', cur.id);
    $('#unsaved-bar').hidden = true;
    history.replaceState(null, '', `#/tab/${cur.id}`);
    toast('Saved to your library');
  }
}
async function flushSave() { if (cur && dirty && curSaved) await saveCurrent(); }
function updateSaveBtn() {
  const b = $('#btn-save');
  b.textContent = !curSaved ? 'Save to library' : dirty ? 'Saving…' : 'Saved ✓';
  b.classList.toggle('primary', !curSaved);
}
function updateFav() {
  const b = $('#btn-fav'); b.innerHTML = cur?.fav ? IC.starFill : IC.star;
  b.classList.toggle('on', !!cur?.fav); b.setAttribute('aria-pressed', !!cur?.fav);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
window.addEventListener('beforeunload', e => { if (cur && !curSaved) { e.preventDefault(); e.returnValue = ''; } else flushSave(); });
$('#btn-save').onclick = async () => { await saveCurrent(); toast('Saved'); };
$('#btn-save-shared').onclick = () => saveCurrent();
$('#btn-fav').onclick = () => { if (!cur) return; cur.fav = !cur.fav; updateFav(); markDirty(); };
$('#btn-addlist').onclick = () => cur && openAddToList(cur.id);
for (const key of ['title', 'artist']) {
  $(`#meta-${key}`).addEventListener('input', e => {
    if (!cur) return;
    cur[key] = e.target.value;
    if (key === 'title') document.title = `${cur.title || 'Untitled'} · Fretlab`;
    if (cur.kind === 'song') { cur.song[key] = e.target.value; compileSoon(); }
    if (cur.kind === 'tex') { const ta = $('#tex'); ta.value = setTexMeta(ta.value, key, e.target.value); cur.tex = ta.value; updateGutter(); renderLegacySoon(); }
    markDirty();
  });
}

/* ───────── legacy text tabs ───────── */
function setStatus(kind, msg) { const s = $('#tex-status'); s.className = 'status ' + kind; s.textContent = msg; }
function handleTexError(err, initial) {
  lastTexError = err; errLine = err.line; updateGutter(true);
  const where = err.line ? `Around line ${err.line}: ` : '';
  const more = err.items?.length > 1 ? `\n(+${err.items.length - 1} more problem${err.items.length > 2 ? 's' : ''})` : '';
  setStatus('err', where + err.message + more);
  $('#btn-to-visual').disabled = true;
  if (!initial && renderedId === cur?.id) return scoreState('stale');
  $('#score-error-title').textContent = "This tab couldn't be drawn";
  $('#score-error-msg').textContent = where + err.message + more;
  $('#score-error-goto').hidden = !err.line;
  scoreState('error');
}
function renderLegacyTex(initial = false) {
  if (!api || cur?.kind !== 'tex') return;
  const r = M.parseTex($('#tex').value);
  if (r.error) return handleTexError(r.error, initial);
  lastTexError = null; errLine = null; updateGutter(true);
  $('#btn-to-visual').disabled = false;
  setStatus('', 'Drawing…'); renderingId = cur.id;
  if (renderedId !== cur.id) scoreState('loading');
  api.renderScore(r.score);
}
const renderLegacySoon = debounce(() => renderLegacyTex(false), 500);
function updateGutter(force = false) {
  const ta = $('#tex'), n = ta.value.split('\n').length;
  if (force || n !== updateGutter.n || errLine !== updateGutter.err) {
    updateGutter.n = n; updateGutter.err = errLine;
    let s = ''; for (let i = 1; i <= n; i++) s += i === errLine ? `<span class="bad">${i}</span>\n` : `${i}\n`;
    $('#gutter').innerHTML = s;
  }
  $('#gutter').scrollTop = ta.scrollTop;
}
$('#tex').addEventListener('scroll', () => { $('#gutter').scrollTop = $('#tex').scrollTop; });
$('#tex').addEventListener('input', () => {
  if (cur?.kind !== 'tex') return;
  cur.tex = $('#tex').value;
  for (const key of ['title', 'artist']) { const inp = $(`#meta-${key}`); if (document.activeElement !== inp) { inp.value = texMeta(cur.tex, key); cur[key] = inp.value; } }
  updateGutter(); markDirty(); renderLegacySoon();
});
function goToLine(n) {
  if (!n) return;
  const ta = $('#tex'), lines = ta.value.split('\n'); n = clamp(n, 1, lines.length);
  let start = 0; for (let i = 0; i < n - 1; i++) start += lines[i].length + 1;
  ta.focus(); ta.setSelectionRange(start, start + lines[n - 1].length);
  ta.scrollTop = Math.max(0, (n - 4) * (parseFloat(getComputedStyle(ta).lineHeight) || 22)); updateGutter();
}
$('#score-error-goto').onclick = () => goToLine(errLine);
$('#stale-goto').onclick = () => goToLine(errLine);
$('#btn-to-visual').onclick = () => {
  if (cur?.kind !== 'tex' || !upgradeTex(cur)) return toast('Fix the problem shown first');
  renderedId = null; editor.load(cur.song); buildFretboard(); setMode('edit'); compileNow(); markDirty(); editor.focus();
};

/* sheet view tools */
$('#view-seg').onclick = e => {
  const b = e.target.closest('[data-v]'); if (!b || !api) return;
  $$('#view-seg button').forEach(x => x.classList.toggle('on', x === b));
  api.settings.display.staveProfile = b.dataset.v === 'both' ? alphaTab.StaveProfile.ScoreTab : alphaTab.StaveProfile.Tab;
  api.updateSettings(); api.render();
};
function setZoom(z) {
  zoom = clamp(Math.round(z * 10) / 10, 0.6, 2);
  $('#zoom-val').textContent = Math.round(zoom * 100) + '%';
  localStorage.setItem('fl-zoom', zoom);
  if (!api) return; api.settings.display.scale = zoom; api.updateSettings(); api.render();
}
$('#zoom-in').onclick = () => setZoom(zoom + 0.1);
$('#zoom-out').onclick = () => setZoom(zoom - 0.1);
$('#btn-layout').onclick = () => {
  if (!api) return;
  const horiz = api.settings.display.layoutMode !== alphaTab.LayoutMode.Horizontal;
  api.settings.display.layoutMode = horiz ? alphaTab.LayoutMode.Horizontal : alphaTab.LayoutMode.Page;
  $('#btn-layout').textContent = horiz ? 'Page view' : 'Single line';
  api.updateSettings(); api.render();
};
$('#track-sel').onchange = () => {
  const i = +$('#track-sel').value, t = api.score.tracks[i];
  api.renderTracks([t]);
  if ($('#track-solo').checked) soloTrack(t);
  if (cur?.kind === 'file') { cur.track = i; markDirty(); }
};
$('#track-solo').onchange = () => soloTrack($('#track-solo').checked ? api.score.tracks[+$('#track-sel').value] : null);
function soloTrack(t) { api.changeTrackSolo(api.score.tracks, false); if (t) api.changeTrackSolo([t], true); }
$('#btn-edit-track').onclick = async () => {
  if (!api?.score || cur?.kind !== 'file') return;
  const { song, lossy } = M.fromScore(api.score, +$('#track-sel').value || 0), now = Date.now();
  song.title = `${cur.title} (editable)`; song.artist = cur.artist || song.artist;
  const tab = { id: uid(), kind: 'song', song, title: song.title, artist: song.artist, fav: false, created: now, updated: now, backing: cur.backing || null };
  await DB.put('tabs', tab);
  localStorage.setItem('fl-mode', 'edit');
  go(`/tab/${tab.id}`);
  toast(lossy ? 'Editable copy created. A few details (second voices, grace notes…) were left out.' : 'Editable copy created. The original file is untouched.', 5000);
};

/* ───────── player ───────── */
function setPlayIcon() { const b = $('#pl-play'); b.innerHTML = P.playing ? IC.pause : IC.play; b.setAttribute('aria-label', P.playing ? 'Pause' : 'Play'); }
function applyPlayerSettings() {
  if (!api) return;
  api.playbackSpeed = +$('#speed').value / 100;
  api.isLooping = $('#pl-loop').classList.contains('on');
  api.metronomeVolume = $('#pl-metro').classList.contains('on') ? 1 : 0;
  api.countInVolume = $('#pl-countin').classList.contains('on') ? 1 : 0;
  api.masterVolume = ($('#bk-mute').checked && Backing.active()) ? 0 : +$('#vol').value / 100;
  updateLoopRange();
}
function updateLoopRange() {
  if (!api || !P.ready || mode !== 'edit' || cur?.kind !== 'song') return;
  try {
    const r = editor.sel ? editor.range() : [];
    if ($('#pl-loop').classList.contains('on') && r.length) {
      const [a, z] = [r[0], r.at(-1)], song = cur.song;
      api.playbackRange = { startTick: M.tickOf(song, a[0], a[1]), endTick: M.tickOf(song, z[0], z[1]) + M.beatTicks(song.bars[z[0]].beats[z[1]]) };
    } else api.playbackRange = null;
  } catch { /* engine not ready */ }
}
function onSpeedInput(save = true) {
  const v = +$('#speed').value;
  $('#speed-val').textContent = v + '%';
  if (api) api.playbackSpeed = v / 100;
  if (Backing.active() && Backing.sync()) Backing.rate(v / 100);
  if (save && cur) { cur.speed = v; markDirty(); }
}
const nudgeSpeed = d => { $('#speed').value = +$('#speed').value + d; onSpeedInput(); };
const toggleChip = sel => { $(sel).classList.toggle('on'); applyPlayerSettings(); };
$('#pl-play').onclick = () => api?.playPause();
$('#pl-stop').onclick = () => api?.stop();
$('#pl-progress').onclick = e => {
  if (!api || !P.pos.endTime) return;
  const r = e.currentTarget.getBoundingClientRect();
  api.timePosition = ((e.clientX - r.left) / r.width) * P.pos.endTime;
};
$('#speed').oninput = () => onSpeedInput();
$$('[data-sp]').forEach(b => b.onclick = () => { $('#speed').value = b.dataset.sp; onSpeedInput(); });
['#pl-loop', '#pl-metro', '#pl-countin'].forEach(s => $(s).onclick = () => toggleChip(s));
$('#vol').oninput = applyPlayerSettings;
$('#pl-backing').onclick = () => showBacking($('#backing').hidden);
function showBacking(on) { $('#backing').hidden = !on; $('#pl-backing').classList.toggle('on', on); }

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (view === 'studio' && cur) saveCurrent().then(() => toast('Saved')); return; }
  if (view !== 'studio' || !api || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  const ae = document.activeElement, inEditor = ae === $('#tab-editor');
  if (!inEditor && /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(ae?.tagName || '')) return;
  if (e.code === 'Space') { e.preventDefault(); api.playPause(); return; }
  if (inEditor) return;
  if (e.key === 'l' || e.key === 'L') toggleChip('#pl-loop');
  else if (e.key === '-') nudgeSpeed(-5);
  else if (e.key === '=' || e.key === '+') nudgeSpeed(5);
});

/* ───────── backing track (YouTube or audio file) ───────── */
let ytApiPromise = null;
function loadYTApi() {
  if (window.YT?.Player) return Promise.resolve();
  return ytApiPromise ??= new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); res(); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytApiPromise = null; rej(new Error('YouTube could not be loaded')); };
    document.head.appendChild(s);
  });
}
const ytId = u => (u.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/) || [])[1] || (/^[\w-]{11}$/.test(u) ? u : null);
const Backing = {
  kind: null, yt: null, ytReady: false, pendingId: null, lastFix: 0,
  audio: () => $('#bk-audio'),
  active() { return !!this.kind && (this.kind !== 'yt' || this.ytReady); },
  sync: () => $('#bk-sync').checked,
  offset: () => parseFloat($('#bk-offset').value) || 0,
  time() { return this.kind === 'yt' ? (this.yt?.getCurrentTime?.() || 0) : this.kind === 'audio' ? this.audio().currentTime : 0; },
  seek(s) { s = Math.max(0, s); if (this.kind === 'yt') this.yt?.seekTo?.(s, true); else if (this.kind === 'audio') this.audio().currentTime = s; },
  play() { if (this.kind === 'yt') this.yt?.playVideo?.(); else if (this.kind === 'audio') this.audio().play().catch(() => {}); },
  pause() { if (this.kind === 'yt') this.yt?.pauseVideo?.(); else if (this.kind === 'audio') this.audio().pause(); },
  rate(r) { if (this.kind === 'yt') this.yt?.setPlaybackRate?.(Number(r)); else if (this.kind === 'audio') this.audio().playbackRate = r; },
  expected() { return this.offset() + (P.pos.currentTime || 0) / 1000; },
  onTabState(playing, stopped) {
    if (!this.active() || !this.sync()) return;
    if (playing) { this.rate(+$('#speed').value / 100); this.seek(this.expected()); this.play(); this.lastFix = performance.now(); }
    else { this.pause(); if (stopped) this.seek(this.offset()); }
  },
  onTabTick() {
    if (!P.playing || !this.active() || !this.sync()) return;
    const now = performance.now(); if (now - this.lastFix < 2000) return; this.lastFix = now;
    if (Math.abs(this.time() - this.expected()) > 0.3) this.seek(this.expected());
  },
  async loadYouTube(url, save) {
    if (!url) return toast('Paste a YouTube link first');
    if (/spotify\.com|^spotify:/.test(url)) return toast("Spotify doesn't let other sites control its speed or sync. Use a YouTube link or an audio file.", 6000);
    const id = ytId(url); if (!id) return toast("That doesn't look like a YouTube link");
    this.stopAudio();
    try { await loadYTApi(); } catch (e) { return toast(e.message); }
    $('#yt-wrap').hidden = false;
    if (this.yt && this.ytReady) this.yt.cueVideoById(id);
    else if (this.yt) this.pendingId = id;
    else this.yt = new YT.Player('yt-player', {
      videoId: id, playerVars: { playsinline: 1, rel: 0 },
      events: {
        onReady: () => { this.ytReady = true; if (this.pendingId) { this.yt.cueVideoById(this.pendingId); this.pendingId = null; } applyPlayerSettings(); },
        onError: e => toast(`YouTube error ${e.data}: the owner may have blocked playback on other sites`, 6000),
      },
    });
    this.kind = 'yt';
    if (save && cur) { cur.backing = { yt: url, offset: this.offset() }; markDirty(); toast('Video saved with this tab'); }
    applyPlayerSettings();
  },
  loadAudio(file) {
    if (this.ytReady) this.yt.pauseVideo();
    $('#yt-wrap').hidden = true;
    const a = this.audio(); if (a.src) URL.revokeObjectURL(a.src);
    a.src = URL.createObjectURL(file); a.hidden = false; a.preservesPitch = true;
    this.kind = 'audio'; showBacking(true); applyPlayerSettings();
  },
  stopAudio() { const a = this.audio(); a.pause(); a.hidden = true; },
  clear(save) {
    if (this.ytReady) this.yt.pauseVideo();
    this.stopAudio(); $('#yt-wrap').hidden = true; this.kind = null;
    if (save && cur) { cur.backing = null; $('#yt-url').value = ''; markDirty(); }
    applyPlayerSettings();
  },
};
$('#yt-load').onclick = () => Backing.loadYouTube($('#yt-url').value.trim(), true);
$('#yt-url').onkeydown = e => { if (e.key === 'Enter') $('#yt-load').click(); };
$('#bk-file').onchange = e => { const f = e.target.files[0]; if (f) { Backing.loadAudio(f); toast('Audio loaded (not stored; add it again next time)'); } e.target.value = ''; };
$('#bk-clear').onclick = () => Backing.clear(true);
$('#bk-mute').onchange = applyPlayerSettings;
$('#bk-offset').onchange = () => { if (!cur) return; cur.backing = { ...(cur.backing || {}), offset: parseFloat($('#bk-offset').value) || 0 }; markDirty(); };
$('#bk-now').onclick = () => {
  if (!Backing.active()) return toast('Load a video or audio file first');
  $('#bk-offset').value = Backing.time().toFixed(2);
  $('#bk-offset').dispatchEvent(new Event('change'));
  toast('Bar 1 now lines up with that moment');
};

/* ───────── share & export ───────── */
$('#btn-share').onclick = async () => {
  if (!cur) return;
  if (cur.kind === 'file') return toast('Press "Edit this track" first. Share links work for tabs made in Fretlab.', 4500);
  const payload = cur.kind === 'song' ? { v: 2, song: cur.song } : { t: cur.tex };
  payload.y = cur.backing?.yt || ''; payload.o = cur.backing?.offset || 0;
  const url = `${location.origin}${location.pathname}#s=${await pack(JSON.stringify(payload))}`;
  if (url.length > 30000) toast('This tab is big. The link may not work in every app; consider downloading it instead.', 5000);
  try { await navigator.clipboard.writeText(url); toast('Share link copied! Anyone with it can open this tab.'); }
  catch { prompt('Copy this link:', url); }
};
async function openShareCode(code) {
  try {
    const d = JSON.parse(await unpack(code));
    const backing = d.y ? { yt: d.y, offset: d.o || 0 } : null;
    sharedTab = d.v === 2 && d.song
      ? { id: uid(), kind: 'song', song: d.song, title: d.song.title || 'Shared tab', artist: d.song.artist || '', fav: false, backing }
      : { id: uid(), kind: 'tex', tex: d.t, title: texMeta(d.t, 'title') || 'Shared tab', artist: texMeta(d.t, 'artist'), fav: false, backing };
    go('/shared', { replace: true });
  } catch { toast('That share link looks broken'); go('/library', { replace: true }); }
}
$('#btn-export').onclick = e => { e.stopPropagation(); $('#export-menu').classList.toggle('open'); };
$('#export-menu').onclick = e => { const b = e.target.closest('[data-exp]'); if (b) doExport(b.dataset.exp); };
function doExport(kind) {
  if (!cur) return;
  const name = safeName(cur.title);
  try {
    if (kind === 'atex') {
      let tex = cur.kind === 'song' ? (compiled?.tex || M.serialize(cur.song).tex) : cur.kind === 'tex' ? cur.tex : null;
      if (!tex) { const Exp = alphaTab.exporter?.AlphaTexExporter; if (!Exp || !api?.score) return toast('Not available'); tex = new Exp().exportToString(api.score, api.settings); }
      return download(`${name}.atex`, tex, 'text/plain');
    }
    if (!api?.score || renderedId !== cur.id) return toast('Still preparing. Try again in a second.');
    if (kind === 'gp') {
      const Exp = alphaTab.exporter?.Gp7Exporter; if (!Exp) return toast('Not available');
      download(`${name}.gp`, new Exp().export(api.score, api.settings));
    } else if (kind === 'midi') {
      if (typeof api.downloadMidi !== 'function') return toast('Not available');
      api.downloadMidi();
    } else if (kind === 'print') api.print();
  } catch (e) { toast('Export failed: ' + e.message, 5000); }
}

/* ───────── setlists ───────── */
async function renderSetlists() {
  const lists = (await DB.all('lists')).sort((a, b) => a.created - b.created);
  const tabs = new Map((await DB.all('tabs')).map(t => [t.id, t]));
  if (!lists.find(l => l.id === selList)) selList = lists[0]?.id || null;
  $('#sl-side').innerHTML = lists.length
    ? lists.map(l => `<a class="sl-item ${l.id === selList ? 'on' : ''}" href="#/setlists/${encodeURIComponent(l.id)}"><span>${esc(l.name)}</span><span class="muted small">${l.items.length}</span></a>`).join('')
    : '<p class="muted small">No setlists yet.</p>';
  const l = lists.find(x => x.id === selList), main = $('#sl-main');
  if (!l) { main.innerHTML = '<div class="empty">Create a setlist, then add songs from the Library or the Studio.</div>'; return; }
  main.innerHTML = `
    <div class="row wrap-row">
      <input class="input title-in grow" id="sl-name" value="${esc(l.name)}" aria-label="Setlist name">
      <button class="btn ghost sm danger" id="sl-del">Delete list</button>
      ${l.items.length ? `<a class="btn primary" href="#/play/${encodeURIComponent(l.id)}/0">${IC.play} Play setlist</a>` : ''}
    </div>
    <ol class="sl-songs">${l.items.map((id, i) => {
      const t = tabs.get(id);
      return `<li data-i="${i}"><span class="num">${i + 1}</span>
        <div class="grow"><b>${esc(t?.title || 'Missing tab')}</b><div class="muted small">${esc(t?.artist || '')}</div></div>
        <button class="icon-btn ghost sm" data-act="up" ${i === 0 ? 'disabled' : ''} title="Move up" aria-label="Move up">↑</button>
        <button class="icon-btn ghost sm" data-act="down" ${i === l.items.length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move down">↓</button>
        <a class="icon-btn ghost sm" href="#/play/${encodeURIComponent(l.id)}/${i}" title="Play from here" aria-label="Play from here">${IC.play}</a>
        <button class="icon-btn ghost sm danger" data-act="rm" title="Remove from setlist" aria-label="Remove">${IC.trash}</button></li>`;
    }).join('')}</ol>
    ${l.items.length ? '' : '<p class="muted">Empty. Open a tab and press “Setlist”, or use the list icon on a Library card.</p>'}`;
  if (pending.focusListName) { pending.focusListName = false; $('#sl-name').select(); }
}
$('#btn-newlist').onclick = async () => {
  const l = { id: uid(), name: 'New setlist', items: [], created: Date.now() };
  await DB.put('lists', l); pending.focusListName = true; go(`/setlists/${l.id}`);
};
$('#sl-main').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const l = await DB.get('lists', selList); if (!l) return;
  if (b.id === 'sl-del') {
    if (confirm(`Delete setlist "${l.name}"? Your tabs stay in the library.`)) { await DB.del('lists', l.id); selList = null; go('/setlists', { replace: true }); }
    return;
  }
  const li = b.closest('li'); if (!li) return;
  const i = +li.dataset.i, act = b.dataset.act;
  if (act === 'rm') l.items.splice(i, 1);
  if (act === 'up' && i > 0) [l.items[i - 1], l.items[i]] = [l.items[i], l.items[i - 1]];
  if (act === 'down' && i < l.items.length - 1) [l.items[i + 1], l.items[i]] = [l.items[i], l.items[i + 1]];
  await DB.put('lists', l); renderSetlists();
});
$('#sl-main').addEventListener('change', async e => {
  if (e.target.id !== 'sl-name') return;
  const l = await DB.get('lists', selList); if (!l) return;
  l.name = e.target.value.trim() || l.name; await DB.put('lists', l); renderSetlists();
});
function setGo(delta, autoplay) {
  if (!PL.list) return;
  const n = PL.i + delta;
  if (n < 0) return toast('Start of setlist');
  if (autoplay) pending.autoplay = true;
  go(`/play/${PL.list.id}/${n}`);
}
function playWhenLoaded() {
  const play = () => setTimeout(() => api.play(), 400);
  if (api.midiLoaded?.on) { const h = () => { api.midiLoaded.off(h); play(); }; api.midiLoaded.on(h); }
  else setTimeout(() => api.play(), 2000);
}
function updateSetNav() {
  $('#setnav').hidden = !PL.list;
  if (PL.list) $('#set-pos').textContent = `${PL.i + 1}/${PL.list.items.length} · ${PL.list.name}`;
}
$('#set-prev').onclick = () => setGo(-1, P.playing);
$('#set-next').onclick = () => setGo(1, P.playing);
async function openAddToList(tabId) {
  if (cur?.id === tabId && !curSaved) await saveCurrent();
  const lists = (await DB.all('lists')).sort((a, b) => a.created - b.created);
  $('#dlg-list-items').innerHTML = lists.length
    ? lists.map(l => `<button type="button" class="sl-item" data-id="${esc(l.id)}"><span>${esc(l.name)}</span><span class="muted small">${l.items.includes(tabId) ? 'added ✓' : `${l.items.length} songs`}</span></button>`).join('')
    : '<p class="muted small">No setlists yet. Name one below.</p>';
  const dlg = $('#dlg-list'); dlg.dataset.tab = tabId; $('#dlg-new-name').value = ''; dlg.showModal();
}
$('#dlg-list-items').onclick = async e => {
  const b = e.target.closest('[data-id]'); if (!b) return;
  const l = await DB.get('lists', b.dataset.id), id = $('#dlg-list').dataset.tab;
  if (!l.items.includes(id)) { l.items.push(id); await DB.put('lists', l); }
  $('#dlg-list').close(); toast(`Added to "${l.name}"`);
};
$('#dlg-new-btn').onclick = async () => {
  const name = $('#dlg-new-name').value.trim(); if (!name) return $('#dlg-new-name').focus();
  await DB.put('lists', { id: uid(), name, items: [$('#dlg-list').dataset.tab], created: Date.now() });
  $('#dlg-list').close(); toast(`Created "${name}"`);
};
$('#dlg-new-name').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#dlg-new-btn').click(); } };
$('#dlg-close').onclick = () => $('#dlg-list').close();

/* ───────── audio → tab page ───────── */
const TR = { file: null, taps: [], result: null, busy: false };
function setTrFile(f) {
  TR.file = f; TR.result = null; $('#tr-result').hidden = true; $('#tr-prog').hidden = true;
  $('#tr-file-name').textContent = `🎵 ${f.name}`;
  $('#tr-drop').classList.add('has'); $('#tr-go').disabled = false;
  const a = $('#tr-audio'); if (a.src) URL.revokeObjectURL(a.src);
  a.src = URL.createObjectURL(f); a.hidden = false;
}
$('#tr-file').onchange = e => { if (e.target.files[0]) setTrFile(e.target.files[0]); e.target.value = ''; };
$('#tr-auto').onchange = () => { const auto = $('#tr-auto').checked; $('#tr-bpm').disabled = auto; $('#tr-tap').disabled = auto; };
$('#tr-tap').onclick = () => {
  const now = performance.now();
  TR.taps = TR.taps.filter(t => now - t < 3000); TR.taps.push(now);
  if (TR.taps.length >= 3) $('#tr-bpm').value = Math.round(60000 / ((TR.taps.at(-1) - TR.taps[0]) / (TR.taps.length - 1)));
};
$('#tr-go').onclick = async () => {
  if (!TR.file || TR.busy) return;
  TR.busy = true; $('#tr-go').disabled = true; $('#tr-result').hidden = true;
  const prog = (txt, p) => { $('#tr-prog').hidden = false; $('#tr-prog-txt').textContent = txt; $('#tr-prog-fill').style.width = Math.round(p * 100) + '%'; };
  try {
    const res = await transcribe(TR.file, {
      autoBpm: $('#tr-auto').checked, bpm: clamp(+$('#tr-bpm').value || 100, 40, 240), grid: +$('#tr-grid').value,
      pos: $('#tr-pos').value, lead: $('#tr-lead').checked, simplify: $('#tr-simplify').checked, fx: $('#tr-fx').checked,
      transpose: +$('#tr-transpose').value || 0, sens: +$('#tr-sens').value, title: TR.file.name.replace(/\.[^.]+$/, ''),
    }, prog);
    TR.result = res;
    $('#tr-bpm').value = res.bpm;
    $('#tr-summary').textContent = `${res.notes} notes · ${res.bars} bars · ${res.bpm} BPM${res.autoBpm ? ' (detected)' : ''}`;
    $('#tr-sub').textContent = res.autoBpm ? 'Tempo wrong? Untick “Detect automatically”, tap or type the tempo, and generate again.' : 'Using your tempo.';
    $('#tr-result').hidden = false;
    prog('Done!', 1);
  } catch (e) {
    console.error(e); $('#tr-prog').hidden = true;
    toast('Transcription failed: ' + e.message, 7000);
  } finally { TR.busy = false; $('#tr-go').disabled = false; }
};
$('#tr-open').onclick = async () => {
  const r = TR.result; if (!r) return;
  const now = Date.now();
  const tab = { id: uid(), kind: 'song', song: r.song, title: r.song.title, artist: r.song.artist, fav: false, created: now, updated: now,
    backing: { offset: +r.startSec.toFixed(2) } };
  await DB.put('tabs', tab);
  pending.backingFile = TR.file;
  localStorage.setItem('fl-mode', 'edit');
  go(`/tab/${tab.id}`);
};

/* ───────── boot ───────── */
(async function boot() {
  navigator.storage?.persist?.().catch(() => {});
  $$('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', IC[el.dataset.icon] || ''));
  setPlayIcon(); updateFav(); buildToolbar(); buildFretboard();
  $('#lib-sort').value = localStorage.getItem('fl-sort') || 'recent';
  await seed();
  route();
})();
