/* Fretlab · free guitar tab studio · MIT License
   Tab rendering & playback: alphaTab (MPL-2.0) · Audio→Tab: Spotify Basic Pitch (Apache-2.0) */

const AT_VER = '1.9.0';
const AT_CDN = `https://cdn.jsdelivr.net/npm/@coderline/alphatab@${AT_VER}/dist/`;
const BP_PKG = '@spotify/basic-pitch@1';

/* ───────── helpers ───────── */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const safeName = s => (s || 'tab').replace(/[^\p{L}\p{N} _.-]+/gu, '').trim() || 'tab';
const isTyping = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');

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

/* alphaTex \title / \artist helpers */
const metaRe = key => new RegExp(String.raw`^[ \t]*\\${key}[ \t]+"([^"\n]*)"[ \t]*$`, 'mi');
const texMeta = (tex, key) => ((tex || '').match(metaRe(key)) || [])[1] || '';
function setTexMeta(tex, key, val) {
  const line = `\\${key} "${String(val).replace(/"/g, "'")}"`;
  return metaRe(key).test(tex) ? tex.replace(metaRe(key), line) : `${line}\n${tex}`;
}

/* ───────── storage (IndexedDB) ───────── */
const DB = (() => {
  let dbp;
  const open = () => dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('fretlab', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('tabs', { keyPath: 'id' });
      r.result.createObjectStore('lists', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = async (store, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode); const req = fn(t.objectStore(store));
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

/* ───────── starter content (original / public domain) ───────── */
const DEMO_TOUR = String.raw`\title "Technique Tour"
\artist "Fretlab"
\tempo 90
\track "Lead"
\tuning E4 B3 G3 D3 A2 E2
\instrument 29
// 1 · hammer-ons, pull-offs and a bend & release
:8 5.3{h} 7.3 5.2 8.2{h} 5.2 5.3 :4 7.3{b (0 4 0)} |
// 2 · pull-offs, a legato slide and vibrato
:8 8.1{h} 5.1 8.2{h} 5.2 5.3 7.3{sl} :4 9.3{v} |
// 3 · palm-muted chug
:8 7.4{pm} 7.4{pm} 5.4{pm} 5.4{pm} 7.5{pm} 7.5{pm} 5.5{pm} 5.5{pm} |
// 4 · full bend, pre-bend release, dead note, half bend
:4 8.2{b (0 4)} 8.2{b (4 0)} :8 5.1 x.1 :4 7.3{b (0 2)} |
// 5 · natural harmonics and wide vibrato
:2 (12.4{nh} 12.3{nh} 12.2{nh}) 5.1{vw} |`;

const DEMO_ODE = String.raw`\title "Ode to Joy"
\artist "Beethoven (public domain)"
\tempo 110
\track "Melody"
\tuning E4 B3 G3 D3 A2 E2
\instrument 29
:4 0.1 0.1 1.1 3.1 | 3.1 1.1 0.1 3.2 | 1.2 1.2 3.2 0.1 | 0.1{d} :8 3.2 :2 3.2 |
:4 0.1 0.1 1.1 3.1 | 3.1 1.1 0.1 3.2 | 1.2 1.2 3.2 0.1 | 3.2{d} :8 1.2 :2 1.2{v} |`;

const NEW_TEX = String.raw`\title "Untitled"
\tempo 100
\track "Lead"
\tuning E4 B3 G3 D3 A2 E2
\instrument 29
:4 r r r r`;

async function seed() {
  if (localStorage.getItem('fl-seeded')) return;
  const now = Date.now();
  await DB.put('tabs', { id: uid(), kind: 'tex', title: 'Technique Tour', artist: 'Fretlab', tex: DEMO_TOUR, fav: true, created: now, updated: now });
  await DB.put('tabs', { id: uid(), kind: 'tex', title: 'Ode to Joy', artist: 'Beethoven (public domain)', tex: DEMO_ODE, fav: false, created: now - 1, updated: now - 1 });
  localStorage.setItem('fl-seeded', '1');
}

/* ───────── state ───────── */
let cur = null, curSaved = false, dirty = false, view = 'library', libFilter = 'all', opening = false;
let editorCollapsed = false, zoom = +localStorage.getItem('fl-zoom') || 1, texErr = false;
const PL = { list: null, i: 0 };                       // active setlist
const P = { ready: false, playing: false, pos: { currentTime: 0, endTime: 0 } };
let api = null;

/* ───────── navigation ───────── */
async function showView(v) {
  if (v === 'studio' && !cur) {
    const tabs = (await DB.all('tabs')).sort((a, b) => (b.updated || 0) - (a.updated || 0));
    return tabs[0] ? openTab(tabs[0]) : newTab();
  }
  view = v;
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  $$('#nav button').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  if (v === 'library') renderLibrary();
  if (v === 'setlists') renderSetlists();
  if (v === 'studio' && api?.score && !opening) requestAnimationFrame(() => api.render());
}
$('#nav').onclick = e => { const b = e.target.closest('[data-view]'); if (b) showView(b.dataset.view); };
$('.brand').onclick = e => { e.preventDefault(); showView('library'); };

/* ───────── library ───────── */
async function renderLibrary() {
  const tabs = (await DB.all('tabs')).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const q = $('#lib-search').value.trim().toLowerCase();
  const list = tabs.filter(t => (libFilter !== 'fav' || t.fav) && (!q || `${t.title} ${t.artist}`.toLowerCase().includes(q)));
  const grid = $('#lib-grid');
  if (!list.length) {
    grid.innerHTML = `<div class="empty">${tabs.length ? 'Nothing matches.' : 'No tabs yet. Create one or drop a file here.'}</div>`;
    return;
  }
  grid.innerHTML = list.map(t => `
    <article class="card tab-card" data-id="${t.id}">
      <div class="tc-top">
        <span class="badge ${t.kind}">${t.kind === 'tex' ? 'Text tab' : esc((t.fileName || '').split('.').pop().toUpperCase() || 'File')}</span>
        <button class="star ${t.fav ? 'on' : ''}" data-act="fav" title="Favorite">${t.fav ? '★' : '☆'}</button>
      </div>
      <h3>${esc(t.title || 'Untitled')}</h3>
      <p class="muted">${esc(t.artist || '—')}</p>
      <div class="tc-foot">
        <span class="small muted">${new Date(t.updated || t.created || Date.now()).toLocaleDateString()}</span>
        <span class="grow"></span>
        <button class="btn xs ghost" data-act="list" title="Add to setlist">+ List</button>
        <button class="btn xs ghost danger" data-act="del">Delete</button>
        <button class="btn xs primary" data-act="open">Open</button>
      </div>
    </article>`).join('');
}
$('#lib-grid').addEventListener('click', async e => {
  const card = e.target.closest('.tab-card'); if (!card) return;
  const id = card.dataset.id, act = e.target.closest('[data-act]')?.dataset.act || 'open';
  const tab = await DB.get('tabs', id); if (!tab) return;
  if (act === 'open') return openTab(tab);
  if (act === 'list') return openAddToList(id);
  if (act === 'fav') {
    tab.fav = !tab.fav; await DB.put('tabs', tab);
    if (cur?.id === id) { cur.fav = tab.fav; updateFav(); }
    return renderLibrary();
  }
  if (act === 'del') {
    if (!confirm(`Delete "${tab.title}"? This can't be undone.`)) return;
    await DB.del('tabs', id);
    for (const l of await DB.all('lists')) if (l.items.includes(id)) { l.items = l.items.filter(x => x !== id); await DB.put('lists', l); }
    if (cur?.id === id) cur = null;
    renderLibrary(); toast('Deleted');
  }
});
$('#lib-filter').onclick = e => {
  const b = e.target.closest('[data-f]'); if (!b) return;
  libFilter = b.dataset.f; $$('#lib-filter button').forEach(x => x.classList.toggle('on', x === b)); renderLibrary();
};
$('#lib-search').oninput = debounce(renderLibrary, 150);
$('#btn-new').onclick = () => newTab();
$('#file-upload').onchange = e => { importFiles([...e.target.files]); e.target.value = ''; };

async function newTab() {
  const now = Date.now();
  const tab = { id: uid(), kind: 'tex', title: 'Untitled', artist: '', tex: NEW_TEX, fav: false, created: now, updated: now };
  await DB.put('tabs', tab);
  await openTab(tab);
  const ta = $('#tex'), at = ta.value.indexOf(':4 r r r r');
  ta.focus(); if (at >= 0) ta.setSelectionRange(at, ta.value.length);
  toast('New tab: click the fretboard to add notes');
}

const SCORE_EXT = /^(gp|gp3|gp4|gp5|gpx|xml|musicxml|mxl|capx)$/;
async function importFiles(files) {
  let last = null, added = 0;
  for (const f of files) {
    const ext = f.name.split('.').pop().toLowerCase(), base = f.name.replace(/\.[^.]+$/, ''), now = Date.now();
    let tab;
    if (['atex', 'tex', 'txt'].includes(ext)) {
      const tex = await f.text();
      tab = { id: uid(), kind: 'tex', tex, title: texMeta(tex, 'title') || base, artist: texMeta(tex, 'artist'), fav: false, created: now, updated: now };
    } else if (SCORE_EXT.test(ext)) {
      tab = { id: uid(), kind: 'file', file: await f.arrayBuffer(), fileName: f.name, title: base, artist: '', needsMeta: true, fav: false, created: now, updated: now };
    } else if (f.type.startsWith('audio/')) {
      showView('transcribe'); setTrFile(f); toast('Audio file: turn it into a tab here'); continue;
    } else { toast(`Skipped ${f.name}: unsupported file type`); continue; }
    await DB.put('tabs', tab); last = tab; added++;
  }
  if (added === 1) openTab(last);
  else if (added > 1) { renderLibrary(); toast(`Added ${added} tabs`); }
}

/* drag & drop anywhere */
let dragDepth = 0;
document.addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; $('#dropzone').hidden = false; } });
document.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#dropzone').hidden = true; } });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => {
  e.preventDefault(); dragDepth = 0; $('#dropzone').hidden = true;
  const files = [...(e.dataTransfer?.files || [])]; if (!files.length) return;
  if (view === 'transcribe' && files[0].type.startsWith('audio/')) setTrFile(files[0]); else importFiles(files);
});

/* backup / restore */
$('#btn-backup').onclick = async () => {
  const tabs = await DB.all('tabs'), lists = await DB.all('lists');
  const data = { app: 'fretlab', v: 1, at: new Date().toISOString(), lists,
    tabs: tabs.map(t => t.file ? { ...t, file: bufToB64(t.file), fileB64: true } : t) };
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
  } catch (err) { toast('That backup file could not be read'); }
};

/* ───────── studio: alphaTab ───────── */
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
  api.soundFontLoad.on(e => { $('#sf-pct').textContent = Math.round(e.loaded / e.total * 100) + '%'; });
  api.playerReady.on(() => { P.ready = true; $('#sf-load').hidden = true; $('#pl-play').disabled = false; applyPlayerSettings(); });
  api.playerStateChanged.on(e => {
    P.playing = e.state === 1;
    $('#pl-play').textContent = P.playing ? '❚❚' : '▶';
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
  api.playerFinished.on(() => { if (PL.list && $('#set-auto').checked) setTimeout(() => setGo(1, true), 1500); });
  api.scoreLoaded.on(onScoreLoaded);
  api.renderFinished.on(() => { if (cur?.kind === 'tex' && !texErr) setStatus('ok', '✓ Up to date'); });
  api.error.on(err => {
    const msg = err?.message || String(err);
    if (cur?.kind === 'tex') { texErr = true; setStatus('err', msg); } else toast('Problem: ' + msg, 5000);
  });
  return api;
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
    $('#meta-title').value = cur.title; $('#meta-artist').value = cur.artist; markDirty();
  }
}
function pickGuitarTrack(score) {
  const ok = t => !t.staves?.some(s => s.isPercussion) && t.staves?.some(s => (s.tuning?.length || 0) >= 6);
  let i = score.tracks.findIndex(t => ok(t) && /lead|solo|guit/i.test(t.name || ''));
  if (i < 0) i = score.tracks.findIndex(ok);
  return Math.max(0, i);
}

async function openTab(tab, { keepSet = false, unsaved = false } = {}) {
  await flushSave();
  if (!keepSet) { PL.list = null; updateSetNav(); }
  cur = { ...tab }; curSaved = !unsaved; dirty = false;
  opening = true; await showView('studio'); opening = false;
  ensureApi();
  if (P.playing) api.stop();
  $('#meta-title').value = cur.title || ''; $('#meta-artist').value = cur.artist || '';
  $('#pl-fill').style.width = '0%'; $('#pl-cur').textContent = '0:00';
  updateFav(); updateSaveBtn();
  const isTex = cur.kind === 'tex';
  $('#btn-edit-text').hidden = isTex; $('#btn-toggle-editor').hidden = !isTex;
  setEditorVisible(isTex && !editorCollapsed);
  if (isTex) { $('#tex').value = cur.tex || ''; renderTexNow(); }
  else { setStatus('', ''); api.load(new Uint8Array(cur.file.slice(0))); }
  $('#speed').value = cur.speed || 100; onSpeedInput(false);
  Backing.clear(false);
  $('#bk-offset').value = cur.backing?.offset ?? 0;
  $('#yt-url').value = cur.backing?.yt || '';
  if (cur.backing?.yt) { showBacking(true); Backing.loadYouTube(cur.backing.yt, false); }
}

/* saving */
let saveTimer;
function markDirty() {
  dirty = true; updateSaveBtn();
  if (curSaved) { clearTimeout(saveTimer); saveTimer = setTimeout(saveCurrent, 1200); }
}
async function saveCurrent() {
  if (!cur) return;
  clearTimeout(saveTimer);
  cur.updated = Date.now(); cur.created ||= cur.updated;
  await DB.put('tabs', cur);
  curSaved = true; dirty = false; updateSaveBtn();
}
async function flushSave() { if (cur && dirty && curSaved) await saveCurrent(); }
function updateSaveBtn() {
  const b = $('#btn-save');
  b.textContent = !curSaved ? 'Save to library' : dirty ? 'Saving…' : 'Saved ✓';
  b.classList.toggle('primary', !curSaved);
}
function updateFav() { const b = $('#btn-fav'); b.textContent = cur?.fav ? '★' : '☆'; b.classList.toggle('on', !!cur?.fav); }
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });

$('#btn-save').onclick = async () => { await saveCurrent(); toast('Saved to your library'); };
$('#btn-fav').onclick = () => { if (!cur) return; cur.fav = !cur.fav; updateFav(); markDirty(); };
$('#btn-addlist').onclick = () => cur && openAddToList(cur.id);
for (const key of ['title', 'artist']) {
  $(`#meta-${key}`).addEventListener('input', e => {
    if (!cur) return;
    cur[key] = e.target.value;
    if (cur.kind === 'tex') { const ta = $('#tex'); ta.value = setTexMeta(ta.value, key, e.target.value); cur.tex = ta.value; renderTexSoon(); }
    markDirty();
  });
}

/* ───────── editor ───────── */
function setStatus(kind, msg) { const s = $('#tex-status'); s.className = 'status ' + kind; s.textContent = msg; }
function renderTexNow() {
  if (!api || cur?.kind !== 'tex') return;
  texErr = false; setStatus('', 'Rendering…');
  try { api.tex($('#tex').value); } catch (e) { texErr = true; setStatus('err', e.message); }
}
const renderTexSoon = debounce(renderTexNow, 600);

$('#tex').addEventListener('input', () => {
  if (!cur || cur.kind !== 'tex') return;
  cur.tex = $('#tex').value;
  for (const key of ['title', 'artist']) {
    const inp = $(`#meta-${key}`);
    if (document.activeElement !== inp) { inp.value = texMeta(cur.tex, key); cur[key] = inp.value; }
  }
  markDirty(); renderTexSoon();
});

function setEditorVisible(v) {
  $('#editor').hidden = !v;
  $('#studio-body').classList.toggle('no-editor', !v);
  $('#btn-toggle-editor').textContent = v ? 'Hide editor' : 'Show editor';
}
$('#btn-toggle-editor').onclick = () => { editorCollapsed = !editorCollapsed; setEditorVisible(!editorCollapsed); setTimeout(() => api?.render(), 60); };

const ED = { dur: 8, dot: false, chordMode: false, chord: [] };
const durSuffix = () => `.${ED.dur}${ED.dot ? '{d}' : ''}`;
function insertAtCursor(str) {
  const ta = $('#tex'); ta.focus();
  const before = ta.value.slice(0, ta.selectionStart);
  if (before && !/\s$/.test(before)) str = ' ' + str;
  // execCommand keeps native undo (Ctrl+Z) working; fall back if unsupported
  if (!document.execCommand('insertText', false, str)) {
    ta.setRangeText(str, ta.selectionStart, ta.selectionEnd, 'end');
    ta.dispatchEvent(new Event('input'));
  }
}

function buildFretboard() {
  const names = ['e', 'B', 'G', 'D', 'A', 'E'], inlay = [3, 5, 7, 9, 12, 15, 17, 19, 21];
  let html = '<div class="fb-nums"><span></span>' + Array.from({ length: 23 }, (_, f) => `<span class="${inlay.includes(f) ? 'inlay' : ''}">${f}</span>`).join('') + '</div>';
  for (let s = 1; s <= 6; s++) {
    html += `<div class="fb-row"><span class="fb-name">${names[s - 1]}</span>` +
      Array.from({ length: 23 }, (_, f) => `<button data-s="${s}" data-f="${f}" title="${names[s - 1]} string, fret ${f}" aria-label="${names[s - 1]} string fret ${f}"></button>`).join('') + '</div>';
  }
  $('#fretboard').innerHTML = html;
}
$('#fretboard').addEventListener('click', e => {
  const b = e.target.closest('button[data-s]'); if (!b) return;
  const s = +b.dataset.s, f = +b.dataset.f;
  if (ED.chordMode) { ED.chord = ED.chord.filter(n => n.s !== s); ED.chord.push({ s, f }); markChord(); return; }
  insertAtCursor(`${f}.${s}${durSuffix()} `);
});
$('#dur-seg').onclick = e => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  ED.dur = +b.dataset.d; $$('#dur-seg [data-d]').forEach(x => x.classList.toggle('on', x === b));
};
$('#dot-btn').onclick = () => { ED.dot = !ED.dot; $('#dot-btn').classList.toggle('on', ED.dot); };
$('#ins-rest').onclick = () => insertAtCursor(`r${durSuffix()} `);
$('#ins-bar').onclick = () => insertAtCursor('|\n');
$('#ins-chord').onclick = () => {
  if (!ED.chordMode) { ED.chordMode = true; ED.chord = []; return markChord(); }
  ED.chordMode = false;
  if (ED.chord.length) insertAtCursor(`(${ED.chord.sort((a, b) => a.s - b.s).map(n => `${n.f}.${n.s}`).join(' ')})${durSuffix()} `);
  ED.chord = []; markChord();
};
function markChord() {
  const b = $('#ins-chord'); b.classList.toggle('on', ED.chordMode);
  b.textContent = ED.chordMode ? (ED.chord.length ? `Insert chord (${ED.chord.length})` : 'Pick chord notes…') : 'Chord mode';
  $$('#fretboard button.sel').forEach(x => x.classList.remove('sel'));
  ED.chord.forEach(n => $(`#fretboard button[data-s="${n.s}"][data-f="${n.f}"]`)?.classList.add('sel'));
}

const FX = [
  ['Bend ½', 'b (0 2)', 'Bend up a half step'],
  ['Bend full', 'b (0 4)', 'Bend up a whole step'],
  ['Bend + release', 'b (0 4 0)', 'Bend up, then back down'],
  ['Pre-bend release', 'b (4 0)', 'Bend before picking, then release'],
  ['Hammer / pull', 'h', 'Legato into the next note on the same string'],
  ['Slide', 'sl', 'Legato slide into the next note'],
  ['Shift slide', 'ss', 'Slide and pick the next note'],
  ['Slide in', 'sib', 'Slide into the note from below'],
  ['Slide out', 'sod', 'Slide down out of the note'],
  ['Vibrato', 'v', 'Slight vibrato'],
  ['Wide vibrato', 'vw', 'Wide vibrato'],
  ['Palm mute', 'pm', 'Mute with the picking hand'],
  ['Let ring', 'lr', 'Let the note sustain'],
  ['Dead note', 'x', 'Muted, percussive hit'],
  ['Ghost note', 'g', 'Very soft note'],
  ['Natural harmonic', 'nh', 'Lightly touch the string over the fret'],
  ['Pinch harmonic', 'ph', 'Squeal with the pick'],
  ['Tap', 'tt', 'Picking-hand tap'],
  ['Accent', 'ac', 'Play it louder'],
  ['Staccato', 'st', 'Short and detached'],
];
function buildFx() {
  $('#fx').innerHTML = FX.map(([label, code, tip]) => `<button data-fx="${esc(code)}" title="${esc(tip)}">${esc(label)}</button>`).join('');
  $('#fx-cheat').innerHTML = '<tr><th>Technique</th><th>Write</th><th>Meaning</th></tr>' +
    FX.map(([label, code, tip]) => `<tr><td>${esc(label)}</td><td><code>7.3{${esc(code)}}</code></td><td>${esc(tip)}</td></tr>`).join('');
}
$('#fx').onclick = e => { const b = e.target.closest('[data-fx]'); if (b) addEffect(b.dataset.fx); };

/* Adds (or toggles off) an effect on the note/chord right before the cursor */
function addEffect(eff) {
  const ta = $('#tex'), left = ta.value.slice(0, ta.selectionEnd);
  const m = left.match(/((?:\d+|x|-)\.\d+(?:\.\d+)?|\)(?:\.\d+)?)(\{[^{}]*\})?(\s*)$/);
  if (!m) return toast('Click right after a note (like 7.3) first, then pick a technique');
  const parts = m[2] ? m[2].slice(1, -1).trim().split(/\s+(?![^()]*\))/).filter(Boolean) : [];
  const name = eff.split(' ')[0];
  const had = parts.includes(eff);
  const next = parts.filter(p => p.split(' ')[0] !== name);
  if (!had) next.push(eff);
  const start = m.index + m[1].length;
  ta.focus(); ta.setSelectionRange(start, start + (m[2]?.length || 0));
  const block = next.length ? `{${next.join(' ')}}` : '';
  if (!document.execCommand('insertText', false, block)) {
    ta.setRangeText(block, start, start + (m[2]?.length || 0), 'end'); ta.dispatchEvent(new Event('input'));
  }
  if (block === '' && !m[2]) return;
  toast(had ? 'Removed' : `Added: ${FX.find(f => f[1] === eff)?.[0] || eff}`, 1200);
}

/* view controls */
$('#view-seg').onclick = e => {
  const b = e.target.closest('[data-v]'); if (!b || !api) return;
  $$('#view-seg button').forEach(x => x.classList.toggle('on', x === b));
  api.settings.display.staveProfile = b.dataset.v === 'both' ? alphaTab.StaveProfile.ScoreTab : alphaTab.StaveProfile.Tab;
  api.updateSettings(); api.render();
};
function setZoom(z) {
  zoom = Math.min(2, Math.max(0.6, Math.round(z * 10) / 10));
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
  if (cur) { cur.track = i; markDirty(); }
};
$('#track-solo').onchange = () => soloTrack($('#track-solo').checked ? api.score.tracks[+$('#track-sel').value] : null);
function soloTrack(t) { api.changeTrackSolo(api.score.tracks, false); if (t) api.changeTrackSolo([t], true); }

/* convert an uploaded Guitar Pro / MusicXML file into an editable text tab */
$('#btn-edit-text').onclick = async () => {
  const Exp = alphaTab.exporter?.AlphaTexExporter;
  if (!Exp || !api?.score) return toast('Text conversion is not available for this file');
  try {
    const tex = new Exp().exportToString(api.score, api.settings);
    const now = Date.now();
    const tab = { id: uid(), kind: 'tex', tex, title: `${cur.title} (editable)`, artist: cur.artist, fav: false, created: now, updated: now, backing: cur.backing || null };
    await DB.put('tabs', tab); await openTab(tab);
    toast('Editable copy created. The original file is untouched.');
  } catch (e) { toast('Could not convert: ' + e.message, 5000); }
};

/* ───────── player ───────── */
function applyPlayerSettings() {
  if (!api) return;
  api.playbackSpeed = +$('#speed').value / 100;
  api.isLooping = $('#pl-loop').classList.contains('on');
  api.metronomeVolume = $('#pl-metro').classList.contains('on') ? 1 : 0;
  api.countInVolume = $('#pl-countin').classList.contains('on') ? 1 : 0;
  api.masterVolume = ($('#bk-mute').checked && Backing.active()) ? 0 : +$('#vol').value / 100;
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
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault(); if (view === 'studio' && cur) saveCurrent().then(() => toast('Saved')); return;
  }
  if (isTyping() || view !== 'studio' || !api || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space') { e.preventDefault(); api.playPause(); }
  else if (e.key === 'l' || e.key === 'L') toggleChip('#pl-loop');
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
  onTabTick() {   // gently correct drift between tab and recording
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
    else {
      this.yt = new YT.Player('yt-player', {
        videoId: id, playerVars: { playsinline: 1, rel: 0 },
        events: {
          onReady: () => { this.ytReady = true; if (this.pendingId) { this.yt.cueVideoById(this.pendingId); this.pendingId = null; } applyPlayerSettings(); },
          onError: e => toast(`YouTube error ${e.data}: the owner may have blocked playback on other sites`, 6000),
        },
      });
    }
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
$('#bk-offset').onchange = () => {
  if (!cur) return;
  cur.backing = { ...(cur.backing || {}), offset: parseFloat($('#bk-offset').value) || 0 }; markDirty();
};
$('#bk-now').onclick = () => {
  if (!Backing.active()) return toast('Load a video or audio file first');
  $('#bk-offset').value = Backing.time().toFixed(2);
  $('#bk-offset').dispatchEvent(new Event('change'));
  toast('Bar 1 now lines up with that moment');
};

/* ───────── share links, export ───────── */
$('#btn-share').onclick = async () => {
  if (!cur) return;
  if (cur.kind !== 'tex') return toast('Press "Edit as text" first. Share links work for text tabs.', 4000);
  const code = await pack(JSON.stringify({ t: cur.tex, y: cur.backing?.yt || '', o: cur.backing?.offset || 0 }));
  const url = `${location.origin}${location.pathname}#s=${code}`;
  if (url.length > 30000) toast('This tab is big. The link may not work in every app; consider downloading the .atex file.', 5000);
  try { await navigator.clipboard.writeText(url); toast('Share link copied! Anyone with it can open this tab.'); }
  catch { prompt('Copy this link:', url); }
};
async function checkShareHash() {
  const m = location.hash.match(/^#s=([\w-]+)/); if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const d = JSON.parse(await unpack(m[1]));
    await openTab({ id: uid(), kind: 'tex', tex: d.t, title: texMeta(d.t, 'title') || 'Shared tab', artist: texMeta(d.t, 'artist'), fav: false,
      backing: d.y ? { yt: d.y, offset: d.o || 0 } : null }, { unsaved: true });
    toast('Shared tab opened. Press "Save to library" to keep it.', 4500);
    return true;
  } catch { toast('That share link looks broken'); return false; }
}
window.addEventListener('hashchange', checkShareHash);

$('#btn-export').onclick = e => { e.stopPropagation(); $('#export-menu').classList.toggle('open'); };
document.addEventListener('click', () => $('#export-menu').classList.remove('open'));
$('#export-menu').onclick = e => { const b = e.target.closest('[data-exp]'); if (b) doExport(b.dataset.exp); };
function doExport(kind) {
  if (!api?.score) return toast('Nothing loaded yet');
  const name = safeName(cur?.title);
  try {
    if (kind === 'atex') {
      let tex = cur.kind === 'tex' ? cur.tex : null;
      if (!tex) { const Exp = alphaTab.exporter?.AlphaTexExporter; if (!Exp) return toast('Not available'); tex = new Exp().exportToString(api.score, api.settings); }
      download(`${name}.atex`, tex, 'text/plain');
    } else if (kind === 'gp') {
      const Exp = alphaTab.exporter?.Gp7Exporter; if (!Exp) return toast('Not available');
      download(`${name}.gp`, new Exp().export(api.score, api.settings));
    } else if (kind === 'midi') {
      if (typeof api.downloadMidi !== 'function') return toast('Not available');
      api.downloadMidi();
    } else if (kind === 'print') api.print();
  } catch (e) { toast('Export failed: ' + e.message, 5000); }
}

/* ───────── setlists ───────── */
let selList = null;
async function renderSetlists() {
  const lists = (await DB.all('lists')).sort((a, b) => a.created - b.created);
  const tabs = new Map((await DB.all('tabs')).map(t => [t.id, t]));
  if (!lists.find(l => l.id === selList)) selList = lists[0]?.id || null;
  $('#sl-side').innerHTML = lists.length
    ? lists.map(l => `<button class="sl-item ${l.id === selList ? 'on' : ''}" data-id="${l.id}"><span>${esc(l.name)}</span><span class="muted small">${l.items.length}</span></button>`).join('')
    : '<p class="muted small">No setlists yet.</p>';
  const l = lists.find(x => x.id === selList), main = $('#sl-main');
  if (!l) { main.innerHTML = '<div class="empty">Create a setlist, then add songs from the Library or the Studio.</div>'; return; }
  main.innerHTML = `
    <div class="row wrap-row">
      <input class="input title-in" id="sl-name" value="${esc(l.name)}" aria-label="Setlist name">
      <span class="grow"></span>
      <button class="btn ghost sm danger" id="sl-del">Delete list</button>
      <button class="btn primary" id="sl-play" ${l.items.length ? '' : 'disabled'}>▶ Play setlist</button>
    </div>
    <ol class="sl-songs">${l.items.map((id, i) => {
      const t = tabs.get(id);
      return `<li data-i="${i}"><span class="num">${i + 1}</span>
        <div class="grow"><b>${esc(t?.title || 'Missing tab')}</b><div class="muted small">${esc(t?.artist || '')}</div></div>
        <button class="icon-btn sm" data-act="up" ${i === 0 ? 'disabled' : ''} title="Move up">↑</button>
        <button class="icon-btn sm" data-act="down" ${i === l.items.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
        <button class="icon-btn sm" data-act="play" title="Play from here">▶</button>
        <button class="icon-btn sm" data-act="rm" title="Remove">✕</button></li>`;
    }).join('')}</ol>
    ${l.items.length ? '' : '<p class="muted">Empty. Open a tab and press “+ Setlist”, or use “+ List” in the Library.</p>'}`;
}
$('#sl-side').onclick = e => { const b = e.target.closest('[data-id]'); if (b) { selList = b.dataset.id; renderSetlists(); } };
$('#btn-newlist').onclick = async () => {
  const l = { id: uid(), name: 'New setlist', items: [], created: Date.now() };
  await DB.put('lists', l); selList = l.id; await renderSetlists();
  $('#sl-name')?.select();
};
$('#sl-main').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const l = await DB.get('lists', selList); if (!l) return;
  if (b.id === 'sl-play') return playSetlist(l.id, 0);
  if (b.id === 'sl-del') {
    if (confirm(`Delete setlist "${l.name}"? Your tabs stay in the library.`)) { await DB.del('lists', l.id); selList = null; renderSetlists(); }
    return;
  }
  const li = b.closest('li'); if (!li) return;
  const i = +li.dataset.i, act = b.dataset.act;
  if (act === 'play') return playSetlist(l.id, i);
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

async function playSetlist(id, i = 0) {
  const l = await DB.get('lists', id); if (!l?.items.length) return;
  PL.list = l; PL.i = i - 1; await setGo(1, false);
}
async function setGo(delta, autoplay) {
  if (!PL.list) return;
  for (let n = PL.i + delta; n >= 0 && n < PL.list.items.length; n += delta) {
    const tab = await DB.get('tabs', PL.list.items[n]);
    if (!tab) continue;
    PL.i = n;
    if (autoplay && api) playWhenLoaded();
    await openTab(tab, { keepSet: true }); updateSetNav();
    return;
  }
  toast(delta > 0 ? 'End of setlist 🎉' : 'Start of setlist');
}
function playWhenLoaded() {
  const go = () => setTimeout(() => api.play(), 400);
  if (api.midiLoaded?.on) { const h = () => { api.midiLoaded.off(h); go(); }; api.midiLoaded.on(h); }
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
    ? lists.map(l => `<button type="button" class="sl-item" data-id="${l.id}"><span>${esc(l.name)}</span><span class="muted small">${l.items.includes(tabId) ? 'added ✓' : `${l.items.length} songs`}</span></button>`).join('')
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

/* ───────── audio → lead tab (Basic Pitch, in-browser) ───────── */
const TR = { file: null, taps: [], result: null };
function setTrFile(f) {
  TR.file = f;
  $('#tr-file-name').textContent = `🎵 ${f.name}`;
  $('#tr-drop').classList.add('has'); $('#tr-go').disabled = false;
  const a = $('#tr-audio'); if (a.src) URL.revokeObjectURL(a.src);
  a.src = URL.createObjectURL(f); a.hidden = false;
}
$('#tr-file').onchange = e => { if (e.target.files[0]) setTrFile(e.target.files[0]); };
$('#tr-tap').onclick = () => {
  const now = performance.now();
  TR.taps = TR.taps.filter(t => now - t < 3000); TR.taps.push(now);
  if (TR.taps.length >= 3) $('#tr-bpm').value = Math.round(60000 / ((TR.taps.at(-1) - TR.taps[0]) / (TR.taps.length - 1)));
};

async function loadBasicPitch() {
  let err;
  for (const u of [`https://esm.sh/${BP_PKG}`, `https://cdn.jsdelivr.net/npm/${BP_PKG}/+esm`]) {
    try { return await import(u); } catch (e) { err = e; }
  }
  throw err;
}

$('#tr-go').onclick = async () => {
  if (!TR.file) return;
  const btn = $('#tr-go'); btn.disabled = true;
  const prog = (txt, p) => { $('#tr-prog').hidden = false; $('#tr-prog-txt').textContent = txt; $('#tr-prog-fill').style.width = Math.round(p * 100) + '%'; };
  try {
    prog('Loading the AI model (first time only)…', 0.02);
    const bp = await loadBasicPitch();
    const model = new bp.BasicPitch(`https://cdn.jsdelivr.net/npm/${BP_PKG}/model/model.json`);
    prog('Decoding audio…', 0.06);
    const ac = new AudioContext();
    const decoded = await ac.decodeAudioData(await TR.file.arrayBuffer()); ac.close();
    const SR = 22050;                                   // Basic Pitch expects 22.05 kHz mono
    const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * SR), SR);
    const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start();
    const mono = await off.startRendering();
    const frames = [], onsets = [], contours = [];
    await model.evaluateModel(mono,
      (f, o, c) => { frames.push(...f); onsets.push(...o); contours.push(...c); },
      p => prog(`Listening for notes… ${Math.round(p * 100)}%`, 0.08 + p * 0.85));
    prog('Writing the tab…', 0.95);
    const sens = +$('#tr-sens').value;
    const notes = bp.noteFramesToTime(bp.addPitchBendsToNoteEvents(contours,
      bp.outputToNotesPoly(frames, onsets, 0.75 - sens * 0.05, 0.45 - sens * 0.03, 6)));
    const res = buildLeadTab(notes, {
      bpm: Math.min(240, Math.max(40, +$('#tr-bpm').value || 100)), grid: +$('#tr-grid').value, pos: $('#tr-pos').value,
      lead: $('#tr-lead').checked, fx: $('#tr-fx').checked, transpose: +$('#tr-transpose').value || 0,
      title: TR.file.name.replace(/\.[^.]+$/, ''),
    });
    if (!res) throw new Error('No notes found. Try more sensitivity or a cleaner recording.');
    TR.result = res;
    $('#tr-result').hidden = false;
    $('#tr-summary').textContent = `${res.notes} notes · ${res.bars} bars`;
    $('#tr-preview').textContent = res.tex;
    prog('Done!', 1);
  } catch (e) {
    console.error(e); $('#tr-prog').hidden = true;
    toast('Transcription failed: ' + e.message, 6000);
  } finally { btn.disabled = false; }
};
$('#tr-open').onclick = async () => {
  const r = TR.result; if (!r) return;
  const now = Date.now();
  const tab = { id: uid(), kind: 'tex', tex: r.tex, title: texMeta(r.tex, 'title'), artist: texMeta(r.tex, 'artist'), fav: false,
    created: now, updated: now, backing: { offset: +r.startSec.toFixed(2) } };
  await DB.put('tabs', tab); await openTab(tab);
  if (TR.file) { Backing.loadAudio(TR.file); toast('Original audio loaded as backing. Press play to compare.', 4500); }
};

const OPEN_STRINGS = [64, 59, 55, 50, 45, 40];          // MIDI of strings 1 (high e) … 6 (low E)
const candidates = p => OPEN_STRINGS.map((o, i) => ({ s: i + 1, f: p - o })).filter(c => c.f >= 0 && c.f <= 22);

function buildLeadTab(raw, o) {
  const step = 60 / o.bpm / (o.grid / 4);               // seconds per grid slot
  const ns = raw.map(n => ({
    t: n.startTimeSeconds ?? 0, d: n.durationSeconds ?? 0, a: n.amplitude ?? 0.5, pb: n.pitchBends || [],
    p: Math.round(n.pitchMidi) + o.transpose,
  })).filter(n => n.d >= 0.05);
  for (const n of ns) {
    while (n.p < 40) n.p += 12; while (n.p > 86) n.p -= 12;   // fold into guitar range
    n.s = Math.round(n.t / step); n.e = Math.max(n.s + 1, Math.round((n.t + n.d) / step));
  }
  const slots = new Map();
  for (const n of ns) { if (!slots.has(n.s)) slots.set(n.s, []); slots.get(n.s).push(n); }
  let evs = [...slots.entries()].sort((a, b) => a[0] - b[0]).map(([s, arr]) => {
    arr.sort((x, y) => y.p - x.p);
    const uniq = arr.filter((n, i) => arr.findIndex(m => m.p === n.p) === i);
    const notes = o.lead ? [uniq[0]] : uniq.slice(0, 3);
    const e = Math.max(...notes.map(n => n.e));
    return { s, e, e0: e, notes, raw: notes[0] };
  });
  if (o.lead) {   // skyline: skip notes that sit under a melody note that is still ringing
    const keep = [];
    for (const ev of evs) { const prev = keep.at(-1); if (prev && prev.e0 > ev.s && prev.notes[0].p > ev.notes[0].p + 2) continue; keep.push(ev); }
    evs = keep;
  }
  if (!evs.length) return null;
  for (let i = 0; i < evs.length - 1; i++) evs[i].e = Math.min(evs[i].e, evs[i + 1].s);
  fingerEvents(evs, o.pos);
  if (o.fx) detectFx(evs, step);
  const out = emitTex(evs, o.grid);
  const title = (o.title || 'Transcription').replace(/"/g, "'");
  const head = [`\\title "${title}"`, '\\artist "Audio to Tab draft"', `\\tempo ${o.bpm}`, '\\track "Lead"', '\\tuning E4 B3 G3 D3 A2 E2', '\\instrument 29'].join('\n');
  return { tex: `${head}\n${out.body}`, bars: out.bars, notes: evs.length, startSec: out.firstSlot * step };
}

/* choose string/fret for every note with a Viterbi search that minimises hand movement */
function fingerEvents(evs, pos) {
  const center = { low: 3, mid: 8, high: 14 }[pos] ?? 8;
  const unary = c => c.f === 0 ? (pos === 'low' ? 0 : 1.2) : 0.12 * Math.abs(c.f - center);
  const trans = (a, b) => {
    if (a.f === 0 || b.f === 0) return 0.2 * Math.abs(a.s - b.s);
    const d = Math.abs(a.f - b.f);
    return 0.2 * d + Math.max(0, d - 4) * 0.8 + 0.25 * Math.abs(a.s - b.s);
  };
  const layers = evs.map(ev => candidates(ev.notes[0].p));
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
  for (const ev of evs) {                                // extra chord tones: other strings near the hand
    const used = new Set([ev.notes[0].pos.s]), hand = ev.notes[0].pos.f;
    ev.notes = ev.notes.filter((n, k) => {
      if (k === 0) return true;
      const opts = candidates(n.p).filter(c => !used.has(c.s) && (c.f === 0 || Math.abs(c.f - hand) <= 4))
        .sort((x, y) => Math.abs(x.f - hand) - Math.abs(y.f - hand));
      if (!opts.length) return false;
      n.pos = opts[0]; used.add(n.pos.s); return true;
    });
  }
}

/* heuristics: pitch-bend contour → bends / vibrato; legato same-string moves → hammer-on/pull-off */
function detectFx(evs, step) {
  const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
  evs.forEach((ev, i) => {
    if (ev.notes.length !== 1) return;
    const n = ev.notes[0]; n.fx = [];
    const pb = n.pb;                                      // contour units: 1/3 semitone
    if (pb.length > 4) {
      const max = Math.max(...pb);
      if (max / 3 >= 0.75) {
        const q = Math.min(8, Math.round((max / 3) * 2));   // alphaTex bends use quarter tones
        const tail = pb.slice(-Math.ceil(pb.length / 4));
        n.fx.push(avg(tail) < max * 0.35 ? `b (0 ${q} 0)` : `b (0 ${q})`);
      } else if ((ev.e - ev.s) * step >= 0.4) {
        const mean = avg(pb); let cross = 0;
        for (let k = 1; k < pb.length; k++) if ((pb[k - 1] - mean) * (pb[k] - mean) < 0) cross++;
        if (cross >= 4 && max - Math.min(...pb) >= 0.6) n.fx.push('v');
      }
    }
    const nx = evs[i + 1];
    if (nx && nx.notes.length === 1 && n.pos && nx.notes[0].pos) {
      const m = nx.notes[0], a = n.pos, b = m.pos;
      const legato = nx.raw.t - (n.t + n.d) < 0.04 && nx.s === ev.e;
      if (a.s === b.s && legato && a.f !== b.f && Math.abs(a.f - b.f) <= 5 && m.a < n.a * 0.9) n.fx.push('h');
    }
  });
}

/* turn timed events into alphaTex bars (4/4), splitting with ties and filling rests */
function emitTex(evs, G) {
  const DUR = [];
  for (const D of [1, 2, 4, 8, 16]) {
    const l = G / D; if (l < 1 || !Number.isInteger(l)) continue;
    DUR.push({ D, l, dot: false });
    if (Number.isInteger(l * 1.5) && l * 1.5 < G) DUR.push({ D, l: l * 1.5, dot: true });
  }
  DUR.sort((a, b) => b.l - a.l);
  const split = len => { const r = []; while (len > 0) { const d = DUR.find(x => x.l <= len); r.push(d); len -= d.l; } return r; };

  const firstSlot = Math.floor(evs[0].s / G) * G;
  const segs = []; let c = firstSlot;
  for (const ev of evs) { if (ev.s > c) segs.push({ s: c, e: ev.s }); segs.push({ s: ev.s, e: ev.e, ev }); c = ev.e; }
  const lastSlot = Math.ceil(c / G) * G; if (lastSlot > c) segs.push({ s: c, e: lastSlot });

  const token = (ev, d, isFirst, isLast, count) => {
    const fx = d.dot ? ['d'] : [];
    const tail = () => `.${d.D}${fx.length ? `{${fx.join(' ')}}` : ''}`;
    if (!ev) return `r${tail()}`;
    if (ev.notes.length > 1) return `(${ev.notes.map(n => isFirst ? `${n.pos.f}.${n.pos.s}` : `-.${n.pos.s}`).join(' ')})${tail()}`;
    const n = ev.notes[0], nfx = n.fx || [];
    if (isFirst) fx.push(...nfx.filter(f => f !== 'h'));
    if (isLast && count === 1 && nfx.includes('h')) fx.push('h');
    return `${isFirst ? `${n.pos.f}.${n.pos.s}` : `-.${n.pos.s}`}${tail()}`;
  };

  const lines = []; let line = [], bars = 0;
  for (const seg of segs) {
    const pieces = []; let p = seg.s;
    while (p < seg.e) {
      const barEnd = (Math.floor(p / G) + 1) * G, chunkEnd = Math.min(seg.e, barEnd);
      for (const d of split(chunkEnd - p)) { pieces.push({ d, endsBar: false }); p += d.l; }
      if (p === barEnd) pieces.at(-1).endsBar = true;
    }
    pieces.forEach((pc, k) => {
      line.push(token(seg.ev, pc.d, k === 0, k === pieces.length - 1, pieces.length));
      if (pc.endsBar) {
        bars++;
        if (bars % 8 === 1) lines.push(`// bar ${bars}`);
        lines.push(line.join(' ') + ' |'); line = [];
      }
    });
  }
  if (line.length) lines.push(line.join(' '));
  return { body: lines.join('\n'), bars, firstSlot };
}

/* ───────── boot ───────── */
(async function boot() {
  navigator.storage?.persist?.().catch(() => {});      // ask the browser not to evict saved tabs
  buildFretboard(); buildFx();
  await seed();
  if (!(await checkShareHash())) renderLibrary();
})();
