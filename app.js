/* Fretlab · free guitar tab studio · MIT License
   Tab engine: alphaTab (MPL-2.0) · Audio→Tab: Spotify Basic Pitch (Apache-2.0) · Icons: Lucide (ISC) */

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

/* alphaTex \title / \artist helpers */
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
};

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
let api = null, cur = null, curSaved = false, dirty = false, view = null;
let libFilter = 'all', selList = null, sharedTab = null;
let editorCollapsed = false, zoom = +localStorage.getItem('fl-zoom') || 1;
let renderedId = null, renderingId = null, errLine = null, lastTexError = null;
const PL = { list: null, i: 0 };                         // active setlist
const P = { ready: false, playing: false, pos: { currentTime: 0, endTime: 0 } };
const pending = { selectRests: false, backingFile: null, autoplay: false, focusListName: false };

/* ───────── router: every screen has its own address, so Back/Forward/refresh work ───────── */
function go(path, { replace = false } = {}) {
  const h = '#' + (path.startsWith('/') ? path : '/' + path);
  if (location.hash === h) return route();
  if (replace) { history.replaceState(null, '', h); route(); }
  else location.hash = h;                               // pushes a history entry → hashchange → route()
}
window.addEventListener('hashchange', route);

let routeSeq = 0;
async function route() {
  const seq = ++routeSeq, stale = () => seq !== routeSeq;
  const h = location.hash;
  if (h.startsWith('#s=')) return openShareCode(h.slice(3));
  const [name = 'library', a, b] = h.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);

  switch (name) {
    case 'library': case 'transcribe': case 'help':
      return showView(name);
    case 'setlists':
      if (a) selList = a;
      return showView('setlists');
    case 'studio': {
      if (cur) return go(curSaved ? `/tab/${cur.id}` : '/shared', { replace: true });
      const last = localStorage.getItem('fl-last');
      const tab = (last && await DB.get('tabs', last)) || (await allTabsSorted())[0];
      if (stale()) return;
      if (tab) return go(`/tab/${tab.id}`, { replace: true });
      return newTab({ replace: true });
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
    default:
      return go('/library', { replace: true });
  }
}

const TITLES = { library: 'Library', setlists: 'Setlists', transcribe: 'Audio → Tab', help: 'Cheat sheet' };
function showView(v) {
  if (view === 'studio' && v !== 'studio' && P.playing) api?.pause();
  view = v;
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.view === v));
  document.title = v === 'studio' ? `${cur?.title || 'Untitled'} · Fretlab` : `${TITLES[v]} · Fretlab`;
  if (v === 'library') renderLibrary();
  if (v === 'setlists') renderSetlists();
  if (v === 'studio' && api?.score && renderedId === cur?.id) requestAnimationFrame(() => api.render());
}

/* ───────── library ───────── */
const allTabsSorted = async () => (await DB.all('tabs')).sort((a, b) => (b.updated || 0) - (a.updated || 0));

async function renderLibrary() {
  const tabs = await allTabsSorted();
  const q = $('#lib-search').value.trim().toLowerCase(), sort = $('#lib-sort').value;
  const list = tabs.filter(t => (libFilter !== 'fav' || t.fav) && (!q || `${t.title} ${t.artist}`.toLowerCase().includes(q)));
  const cmp = (x, y) => (x || '').localeCompare(y || '', undefined, { sensitivity: 'base' });
  if (sort === 'title') list.sort((a, b) => cmp(a.title, b.title));
  if (sort === 'artist') list.sort((a, b) => cmp(a.artist, b.artist) || cmp(a.title, b.title));
  const grid = $('#lib-grid');
  if (!list.length) {
    grid.innerHTML = `<div class="empty">${tabs.length ? 'Nothing matches.' : 'No tabs yet. Create one or drop a file here.'}</div>`;
    return;
  }
  grid.innerHTML = list.map(t => {
    const kind = t.kind === 'tex' ? 'Text tab' : ((t.fileName || '').split('.').pop() || 'File').toUpperCase();
    return `
    <article class="card tab-card" data-id="${esc(t.id)}">
      <div class="tc-top">
        <span class="badge ${t.kind}">${esc(kind)}</span>
        <button class="icon-btn ghost sm ${t.fav ? 'on' : ''}" data-act="fav" aria-pressed="${!!t.fav}" title="${t.fav ? 'Remove from favorites' : 'Add to favorites'}" aria-label="Favorite">${t.fav ? IC.starFill : IC.star}</button>
      </div>
      <a class="tc-link" href="#/tab/${encodeURIComponent(t.id)}"><span class="tc-title">${esc(t.title || 'Untitled')}</span></a>
      <div class="tc-artist">${esc(t.artist || 'Unknown artist')}</div>
      <div class="tc-foot">
        <span class="tc-date">Edited ${esc(relTime(t.updated || t.created || Date.now()))}</span>
        <button class="icon-btn ghost sm" data-act="list" title="Add to setlist" aria-label="Add to setlist">${IC.listPlus}</button>
        <button class="icon-btn ghost sm danger" data-act="del" title="Delete" aria-label="Delete">${IC.trash}</button>
      </div>
    </article>`;
  }).join('');
}
$('#lib-grid').addEventListener('click', async e => {
  const btn = e.target.closest('[data-act]'); if (!btn) return;     // clicks elsewhere follow the card link
  e.preventDefault();
  const id = btn.closest('.tab-card').dataset.id, tab = await DB.get('tabs', id); if (!tab) return;
  const act = btn.dataset.act;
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
    if (cur?.id === id) { cur = null; renderedId = null; }
    if (localStorage.getItem('fl-last') === id) localStorage.removeItem('fl-last');
    renderLibrary(); toast('Deleted');
  }
});
$('#lib-filter').onclick = e => {
  const b = e.target.closest('[data-f]'); if (!b) return;
  libFilter = b.dataset.f; $$('#lib-filter button').forEach(x => x.classList.toggle('on', x === b)); renderLibrary();
};
$('#lib-search').oninput = debounce(renderLibrary, 150);
$('#lib-sort').onchange = () => { localStorage.setItem('fl-sort', $('#lib-sort').value); renderLibrary(); };
$('#btn-new').onclick = () => newTab();
$('#file-upload').onchange = e => { importFiles([...e.target.files]); e.target.value = ''; };

async function newTab({ replace = false } = {}) {
  const now = Date.now();
  const tab = { id: uid(), kind: 'tex', title: 'Untitled', artist: '', tex: NEW_TEX, fav: false, created: now, updated: now };
  await DB.put('tabs', tab);
  pending.selectRests = true;
  go(`/tab/${tab.id}`, { replace });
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
      go('/transcribe'); setTrFile(f); toast('Audio file: turn it into a tab here'); continue;
    } else { toast(`Skipped ${f.name}: unsupported file type`); continue; }
    await DB.put('tabs', tab); last = tab; added++;
  }
  if (added === 1) go(`/tab/${last.id}`);
  else if (added > 1) { if (view === 'library') renderLibrary(); else go('/library'); toast(`Added ${added} tabs`); }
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
  await flushSave();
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
  } catch { toast('That backup file could not be read'); }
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
  api.soundFontLoad.on(e => { $('#sf-pct').textContent = Math.round((e.loaded / e.total) * 100) + '%'; });
  api.playerReady.on(() => { P.ready = true; $('#sf-load').hidden = true; $('#pl-play').disabled = false; applyPlayerSettings(); });
  api.playerStateChanged.on(e => {
    P.playing = e.state === 1;
    setPlayIcon();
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
  api.renderFinished.on(() => {
    renderedId = renderingId ?? cur?.id;
    if (lastTexError && cur?.kind === 'tex') return;
    scoreState('ready');
    if (cur?.kind === 'tex') setStatus('ok', '✓ Up to date');
  });
  api.error.on(err => {
    if (cur?.kind === 'tex') return handleTexError(describeTexError(err), false);
    $('#score-error-title').textContent = "This file couldn't be opened";
    $('#score-error-msg').textContent = String(err?.message || err);
    $('#score-error-goto').hidden = true;
    scoreState('error');
  });
  return api;
}

function scoreState(state) {   // 'loading' | 'ready' | 'stale' | 'error'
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

async function openTab(tab, { keepSet = false, unsaved = false } = {}) {
  await flushSave();
  if (!keepSet) PL.list = null;
  updateSetNav();
  cur = unsaved ? tab : { ...tab };                     // a shared tab keeps its edits while you browse
  curSaved = !unsaved; dirty = false;
  if (curSaved) localStorage.setItem('fl-last', cur.id);
  showView('studio');
  ensureApi();
  if (P.playing) api.stop();
  resetPlayerUI();
  $('#unsaved-bar').hidden = curSaved;
  $('#meta-title').value = cur.title || ''; $('#meta-artist').value = cur.artist || '';
  updateFav(); updateSaveBtn();
  const isTex = cur.kind === 'tex';
  $('#btn-edit-text').hidden = isTex; $('#btn-toggle-editor').hidden = !isTex;
  setEditorVisible(isTex && !editorCollapsed);
  if (pending.autoplay) { pending.autoplay = false; playWhenLoaded(); }

  renderedId = null; renderingId = cur.id; errLine = null; lastTexError = null;
  if (isTex) {
    $('#tex').value = cur.tex || ''; $('#tex').scrollTop = 0; updateGutter(true);
    renderTex(true);
  } else {
    setStatus('', ''); scoreState('loading');
    api.load(new Uint8Array(cur.file.slice(0)));
  }

  $('#speed').value = cur.speed || 100; onSpeedInput(false);
  Backing.clear(false); showBacking(false);
  $('#bk-offset').value = cur.backing?.offset ?? 0;
  $('#yt-url').value = cur.backing?.yt || '';
  if (cur.backing?.yt) { showBacking(true); Backing.loadYouTube(cur.backing.yt, false); }
  if (pending.backingFile) {
    Backing.loadAudio(pending.backingFile); pending.backingFile = null;
    toast('Original audio loaded as the backing track. Press play to compare.', 4500);
  }
  if (pending.selectRests) {
    pending.selectRests = false;
    const ta = $('#tex'), at = ta.value.indexOf(':4 r r r r');
    ta.focus(); if (at >= 0) ta.setSelectionRange(at, ta.value.length);
    toast('New tab: click the fretboard to add notes');
  }
}
function resetPlayerUI() {
  P.pos = { currentTime: 0, endTime: 0 };
  $('#pl-fill').style.width = '0%'; $('#pl-cur').textContent = '0:00'; $('#pl-end').textContent = '0:00';
  setPlayIcon();
}

/* saving */
let saveTimer;
function markDirty() {
  dirty = true; updateSaveBtn();
  if (curSaved) { clearTimeout(saveTimer); saveTimer = setTimeout(saveCurrent, 1000); }
}
async function saveCurrent() {
  if (!cur) return;
  clearTimeout(saveTimer);
  const wasUnsaved = !curSaved;
  cur.updated = Date.now(); cur.created ||= cur.updated;
  await DB.put('tabs', cur);
  curSaved = true; dirty = false; updateSaveBtn();
  if (wasUnsaved) {
    sharedTab = null; cur = { ...cur };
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
    if (cur.kind === 'tex') { const ta = $('#tex'); ta.value = setTexMeta(ta.value, key, e.target.value); cur.tex = ta.value; updateGutter(); renderTexSoon(); }
    markDirty();
  });
}

/* ───────── tab text → score (validated before drawing) ───────── */
function setStatus(kind, msg) { const s = $('#tex-status'); s.className = 'status ' + kind; s.textContent = msg; }

function parseTex(tex) {
  const Imp = alphaTab.importer?.AlphaTexImporter;
  if (!Imp) return {};                                  // older engine: fall back to api.tex()
  try { const imp = new Imp(); imp.initFromString(tex, api.settings); return { score: imp.readScore() }; }
  catch (e) { return { error: describeTexError(e) }; }
}
function describeTexError(e) {
  for (const d of [e?.cause?.diagnostics, e?.diagnostics, e?.cause?.cause?.diagnostics]) {
    const list = Array.isArray(d) ? d : d?.items ?? (d && typeof d[Symbol.iterator] === 'function' ? [...d] : null);
    if (list?.length) {
      const x = list[0], line = x.start?.line ?? x.line ?? null;
      return { message: String(x.message ?? x), line: line != null ? Math.max(1, +line) : null, count: list.length };
    }
  }
  const msg = String(e?.message || e);
  const m = msg.match(/line[: ]+(\d+)/i) || msg.match(/\((\d+)[,:]\s*\d+\)/) || msg.match(/\b(\d+):\d+\b/);
  return { message: msg, line: m ? Math.max(1, +m[1]) : null, count: 1 };
}
function handleTexError(err, initial) {
  lastTexError = err; errLine = err.line; updateGutter(true);
  const where = err.line ? `Around line ${err.line}: ` : '';
  const more = err.count > 1 ? `  (+${err.count - 1} more)` : '';
  setStatus('err', where + err.message + more);
  if (!initial && renderedId === cur?.id) return scoreState('stale');
  $('#score-error-title').textContent = "This tab couldn't be drawn";
  $('#score-error-msg').textContent = where + err.message + more;
  $('#score-error-goto').hidden = !err.line;
  scoreState('error');
}
function renderTex(initial = false) {
  if (!api || cur?.kind !== 'tex') return;
  const tex = $('#tex').value, r = parseTex(tex);
  if (r.error) return handleTexError(r.error, initial);
  lastTexError = null; errLine = null; updateGutter(true);
  setStatus('', 'Drawing…');
  renderingId = cur.id;
  if (renderedId !== cur.id) scoreState('loading');
  if (r.score) api.renderScore(r.score); else api.tex(tex);
}
const renderTexSoon = debounce(() => renderTex(false), 500);

/* line-number gutter */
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
function goToLine(n) {
  if (!n) return;
  editorCollapsed = false; setEditorVisible(true);
  const ta = $('#tex'), lines = ta.value.split('\n'); n = Math.min(Math.max(1, n), lines.length);
  let start = 0; for (let i = 0; i < n - 1; i++) start += lines[i].length + 1;
  ta.focus(); ta.setSelectionRange(start, start + lines[n - 1].length);
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
  ta.scrollTop = Math.max(0, (n - 4) * lh); updateGutter();
}
$('#score-error-goto').onclick = () => goToLine(errLine);
$('#stale-goto').onclick = () => goToLine(errLine);

$('#tex').addEventListener('input', () => {
  if (!cur || cur.kind !== 'tex') return;
  cur.tex = $('#tex').value;
  for (const key of ['title', 'artist']) {
    const inp = $(`#meta-${key}`);
    if (document.activeElement !== inp) { inp.value = texMeta(cur.tex, key); cur[key] = inp.value; }
  }
  updateGutter(); markDirty(); renderTexSoon();
});

function setEditorVisible(v) {
  $('#editor').hidden = !v;
  $('#studio-body').classList.toggle('no-editor', !v);
  $('#btn-toggle-editor').textContent = v ? 'Hide editor' : 'Show editor';
}
$('#btn-toggle-editor').onclick = () => { editorCollapsed = !editorCollapsed; setEditorVisible(!editorCollapsed); setTimeout(() => api?.render(), 60); };

/* ───────── editor tools ───────── */
const ED = { dur: 8, dot: false, chordMode: false, chord: [] };
const durSuffix = () => `.${ED.dur}${ED.dot ? '{d}' : ''}`;
function insertAtCursor(str) {
  const ta = $('#tex'); ta.focus();
  const before = ta.value.slice(0, ta.selectionStart);
  if (before && !/\s$/.test(before)) str = ' ' + str;
  if (!document.execCommand('insertText', false, str)) {       // keeps Ctrl/⌘+Z working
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
  if (ED.chordMode) { ED.chord = ED.chord.filter(n => n.s !== s); ED.chord.push({ s, f }); return markChord(); }
  insertAtCursor(`${f}.${s}${durSuffix()} `);
});
$('#dur-seg').onclick = e => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  ED.dur = +b.dataset.d; $$('#dur-seg [data-d]').forEach(x => x.classList.toggle('on', x === b));
};
$('#dot-btn').onclick = () => { ED.dot = !ED.dot; $('#dot-btn').classList.toggle('on', ED.dot); $('#dot-btn').setAttribute('aria-pressed', ED.dot); };
$('#ins-rest').onclick = () => insertAtCursor(`r${durSuffix()} `);
$('#ins-bar').onclick = () => insertAtCursor('|\n');
$('#ins-chord').onclick = () => {
  if (!ED.chordMode) { ED.chordMode = true; ED.chord = []; return markChord(); }
  ED.chordMode = false;
  if (ED.chord.length) insertAtCursor(`(${ED.chord.sort((a, b) => a.s - b.s).map(n => `${n.f}.${n.s}`).join(' ')})${durSuffix()} `);
  ED.chord = []; markChord();
};
function markChord() {
  const b = $('#ins-chord'); b.classList.toggle('on', ED.chordMode); b.setAttribute('aria-pressed', ED.chordMode);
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

/* adds (or toggles off) an effect on the note/chord right before the cursor */
function addEffect(eff) {
  const ta = $('#tex'), left = ta.value.slice(0, ta.selectionEnd);
  const m = left.match(/((?:\d+|x|-)\.\d+(?:\.\d+)?|\)(?:\.\d+)?)(\{[^{}]*\})?(\s*)$/);
  if (!m) return toast('Click just after a note (like 7.3) first, then pick a technique');
  const parts = m[2] ? m[2].slice(1, -1).trim().split(/\s+(?![^()]*\))/).filter(Boolean) : [];
  const name = eff.split(' ')[0], had = parts.includes(eff);
  const next = parts.filter(p => p.split(' ')[0] !== name);
  if (!had) next.push(eff);
  const start = m.index + m[1].length, end = start + (m[2]?.length || 0);
  const block = next.length ? `{${next.join(' ')}}` : '';
  ta.focus(); ta.setSelectionRange(start, end);
  if (!document.execCommand('insertText', false, block)) { ta.setRangeText(block, start, end, 'end'); ta.dispatchEvent(new Event('input')); }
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
    const tex = new Exp().exportToString(api.score, api.settings), now = Date.now();
    const tab = { id: uid(), kind: 'tex', tex, title: `${cur.title} (editable)`, artist: cur.artist, fav: false, created: now, updated: now, backing: cur.backing || null };
    await DB.put('tabs', tab);
    go(`/tab/${tab.id}`);
    toast('Editable copy created. The original file is untouched.');
  } catch (e) { toast('Could not convert: ' + e.message, 5000); }
};

/* ───────── player ───────── */
function setPlayIcon() {
  const b = $('#pl-play'); b.innerHTML = P.playing ? IC.pause : IC.play;
  b.setAttribute('aria-label', P.playing ? 'Pause' : 'Play');
}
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
  const tag = document.activeElement?.tagName || '';
  if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(tag) || view !== 'studio' || !api || e.ctrlKey || e.metaKey || e.altKey) return;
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
  onTabTick() {                                           // gently correct drift between tab and recording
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
async function openShareCode(code) {
  try {
    const d = JSON.parse(await unpack(code));
    sharedTab = { id: uid(), kind: 'tex', tex: d.t, title: texMeta(d.t, 'title') || 'Shared tab', artist: texMeta(d.t, 'artist'), fav: false,
      backing: d.y ? { yt: d.y, offset: d.o || 0 } : null };
    go('/shared', { replace: true });
  } catch { toast('That share link looks broken'); go('/library', { replace: true }); }
}

$('#btn-export').onclick = e => { e.stopPropagation(); $('#export-menu').classList.toggle('open'); };
document.addEventListener('click', () => $('#export-menu').classList.remove('open'));
$('#export-menu').onclick = e => { const b = e.target.closest('[data-exp]'); if (b) doExport(b.dataset.exp); };
function doExport(kind) {
  if (!api?.score || renderedId !== cur?.id) return toast('Nothing to download yet');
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

/* ───────── audio → lead tab (Basic Pitch, in-browser) ───────── */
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

async function loadBasicPitch() {
  let err;
  for (const u of [`https://esm.sh/${BP_PKG}`, `https://cdn.jsdelivr.net/npm/${BP_PKG}/+esm`]) {
    try { return await import(u); } catch (e) { err = e; }
  }
  throw new Error("Couldn't download the AI model. Check your connection or ad-blocker. " + (err?.message || ''));
}

$('#tr-go').onclick = async () => {
  if (!TR.file || TR.busy) return;
  TR.busy = true; const btn = $('#tr-go'); btn.disabled = true; $('#tr-result').hidden = true;
  const prog = (txt, p) => { $('#tr-prog').hidden = false; $('#tr-prog-txt').textContent = txt; $('#tr-prog-fill').style.width = Math.round(p * 100) + '%'; };
  try {
    prog('Loading the AI model (first time only)…', 0.02);
    const bp = await loadBasicPitch();
    const model = new bp.BasicPitch(`https://cdn.jsdelivr.net/npm/${BP_PKG}/model/model.json`);
    prog('Decoding audio…', 0.06);
    const ac = new AudioContext();
    const decoded = await ac.decodeAudioData(await TR.file.arrayBuffer()); ac.close();
    const SR = 22050;                                     // Basic Pitch works on 22.05 kHz mono
    const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * SR), SR);
    const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start();
    const mono = await off.startRendering();
    const frames = [], onsets = [], contours = [];
    await model.evaluateModel(mono,
      (f, o, c) => { frames.push(...f); onsets.push(...o); contours.push(...c); },
      p => prog(`Listening for notes… ${Math.round(p * 100)}%`, 0.08 + p * 0.84));
    prog('Finding the beat and writing the tab…', 0.95);
    await new Promise(r => setTimeout(r, 30));          // let the progress bar repaint
    const sens = +$('#tr-sens').value;
    const notes = bp.noteFramesToTime(bp.addPitchBendsToNoteEvents(contours,
      bp.outputToNotesPoly(frames, onsets, 0.75 - sens * 0.05, 0.45 - sens * 0.03, 6)));
    const res = buildTab(notes, {
      autoBpm: $('#tr-auto').checked, bpm: Math.min(240, Math.max(40, +$('#tr-bpm').value || 100)),
      grid: +$('#tr-grid').value, pos: $('#tr-pos').value, lead: $('#tr-lead').checked,
      simplify: $('#tr-simplify').checked, fx: $('#tr-fx').checked, transpose: +$('#tr-transpose').value || 0,
      title: TR.file.name.replace(/\.[^.]+$/, ''),
    });
    if (!res) throw new Error('No clear notes found. Try more sensitivity or a cleaner recording.');
    TR.result = res;
    $('#tr-bpm').value = res.bpm;
    $('#tr-summary').textContent = `${res.notes} notes · ${res.bars} bars · ${res.bpm} BPM${res.autoBpm ? ' (detected)' : ''}`;
    $('#tr-sub').textContent = res.autoBpm
      ? 'Tempo wrong? Untick “Detect automatically”, tap or type the tempo, and generate again.'
      : 'Using your tempo.';
    $('#tr-preview').textContent = res.tex;
    $('#tr-result').hidden = false;
    prog('Done!', 1);
  } catch (e) {
    console.error(e); $('#tr-prog').hidden = true;
    toast('Transcription failed: ' + e.message, 7000);
  } finally { TR.busy = false; btn.disabled = false; }
};
$('#tr-open').onclick = async () => {
  const r = TR.result; if (!r) return;
  const now = Date.now();
  const tab = { id: uid(), kind: 'tex', tex: r.tex, title: texMeta(r.tex, 'title') || 'Transcription', artist: texMeta(r.tex, 'artist'), fav: false,
    created: now, updated: now, backing: { offset: +r.startSec.toFixed(2) } };
  await DB.put('tabs', tab);
  pending.backingFile = TR.file;
  go(`/tab/${tab.id}`);
};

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

  const groups = [];                                     // onsets within 35 ms count as one beat
  for (const n of ns) { const g = groups.at(-1); if (g && n.t - g.t < 0.035) g.notes.push(n); else groups.push({ t: n.t, notes: [n] }); }
  groups.forEach(g => g.notes.sort((a, b) => b.p - a.p));
  if (!o.lead) return groups;

  const line = [];
  for (const g of groups) {                              // skyline: skip notes under a still-ringing melody note
    const n = g.notes[0], prev = line.at(-1);
    if (prev && prev.t + prev.d > n.t + 0.03 && prev.p > n.p + 2) continue;
    line.push(n);
  }
  for (let i = 1; i < line.length - 1; i++) {            // octave-error repair
    const p = line[i - 1].p, q = line[i].p, r = line[i + 1].p;
    for (const sh of [12, -12]) {
      if (Math.abs(q + sh - p) + Math.abs(q + sh - r) + 6 < Math.abs(q - p) + Math.abs(q - r)) { line[i].p = q + sh; fold(line[i]); break; }
    }
  }
  const out = [];
  for (const n of line) {                                // join a held note that was split into pieces
    const last = out.at(-1);
    if (last && last.p === n.p && n.t - (last.t + last.d) < 0.06 && n.a <= last.a * 1.1) { last.d = n.t + n.d - last.t; last.pb = last.pb.concat(n.pb); continue; }
    out.push(n);
  }
  return out.map(n => ({ t: n.t, notes: [n] }));
}

/* tempo from note onsets: autocorrelation with a gentle preference for 70–160 BPM */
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

/* where the beats fall, then which beat is most likely "1" */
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

function buildTab(raw, o) {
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
    if (gap > 0 && gap <= fill) evs[i].e = nx.s;          // close tiny gaps instead of writing 16th rests
  }
  fingerEvents(evs, o.pos);
  if (o.fx) detectFx(evs, step);
  const out = emitTex(evs, o.grid);
  const title = (o.title || 'Transcription').replace(/"/g, "'");
  const head = [`\\title "${title}"`, '\\artist "Audio to Tab draft"', `\\tempo ${bpm}`, '\\track "Lead"', '\\tuning E4 B3 G3 D3 A2 E2', '\\instrument 29',
    `// Draft from Fretlab Audio → Tab · ${bpm} BPM${detected ? ' (detected)' : ''} · check it by ear and fix what's off`].join('\n');
  return { tex: `${head}\n${out.body}`, bars: out.bars, notes: evs.length, startSec: Math.max(0, origin + out.firstSlot * step), bpm, autoBpm: !!detected };
}

/* choose string/fret for every note (Viterbi search that keeps the hand in one area) */
const OPEN_STRINGS = [64, 59, 55, 50, 45, 40];            // MIDI of strings 1 (high e) … 6 (low E)
const candidates = p => OPEN_STRINGS.map((o, i) => ({ s: i + 1, f: p - o })).filter(c => c.f >= 0 && c.f <= 22);
function fingerEvents(evs, pos) {
  const center = { low: 3, mid: 8, high: 14 }[pos] ?? 8;
  const unary = c => c.f === 0 ? (pos === 'low' ? 0 : 3) : 0.1 * Math.abs(c.f - center) + Math.max(0, c.f - 17) * 0.3;
  const trans = (a, b) => {
    if (a.f === 0 || b.f === 0) return 0.6 + 0.2 * Math.abs(a.s - b.s);
    const d = Math.abs(a.f - b.f);
    return 0.15 * d + Math.max(0, d - 4) * 0.9 + 0.3 * Math.abs(a.s - b.s);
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
  for (const ev of evs) {                                 // chord tones on other strings near the hand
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

/* bends / vibrato from the pitch contour; hammer-ons from smooth same-string moves */
function detectFx(evs, step) {
  const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
  evs.forEach((ev, i) => {
    if (ev.notes.length !== 1) return;
    const n = ev.notes[0], len = (ev.e - ev.s) * step; n.fx = [];
    const pb = n.pb;                                      // contour units: 1/3 semitone
    if (pb.length >= 8 && len >= 0.15) {
      const max = Math.max(...pb), semis = max / 3;
      if (semis >= 0.75) {
        const q = semis < 1.4 ? 2 : semis < 2.4 ? 4 : 6;    // ½, full or 1½ bend (quarter-tone units)
        const tail = pb.slice(-Math.ceil(pb.length / 4));
        n.fx.push(len >= 0.3 && avg(tail) < max * 0.35 ? `b (0 ${q} 0)` : `b (0 ${q})`);
      } else if (len >= 0.35) {
        const mean = avg(pb); let cross = 0;
        for (let k = 1; k < pb.length; k++) if ((pb[k - 1] - mean) * (pb[k] - mean) < 0) cross++;
        if (cross >= 4 && max - Math.min(...pb) >= 0.6) n.fx.push('v');
      }
    }
    const nx = evs[i + 1];
    if (nx && nx.notes.length === 1 && n.pos && nx.notes[0].pos && !n.fx.length) {
      const m = nx.notes[0], a = n.pos, b = m.pos;
      const legato = nx.raw.t - (n.t + n.d) < 0.03 && nx.s === ev.e;
      if (a.s === b.s && legato && a.f !== b.f && Math.abs(a.f - b.f) <= 4 && m.a < n.a * 0.9) n.fx.push('h');
    }
  });
}

/* timed events → alphaTex bars in 4/4, splitting with ties and filling rests */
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
  navigator.storage?.persist?.().catch(() => {});        // ask the browser not to evict saved tabs
  $$('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', IC[el.dataset.icon] || ''));
  setPlayIcon(); updateFav();
  $('#lib-sort').value = localStorage.getItem('fl-sort') || 'recent';
  buildFretboard(); buildFx();
  await seed();
  route();
})();
