/* ==========================================================================
   UpZe web — core: utils, icons, storage, state, router, UI primitives
   ========================================================================== */
'use strict';

/* ------------------------------------------------------------------ utils */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const fmtTime = (ms) => {
  if (!ms || !isFinite(ms) || ms < 0) return '0:00';
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

const fmtCount = (n) => {
  if (n == null) return '';
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
};

const fmtDur = (ms) => {
  if (!ms) return '';
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.round((total % 3600) / 60);
  if (h) return `${h} hr ${m} min`;
  return `${m} min`;
};

const uid = (p = 'x') => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);

const debounce = (fn, ms = 250) => {
  let t;
  const wrapped = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  wrapped.cancel = () => clearTimeout(t);
  return wrapped;
};

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/\b(feat|ft|featuring|remaster(ed)?|version|official|audio|video|lyrics?)\b/g, '')
    .replace(/[^a-z0-9\u0900-\u097f\u0b80-\u0bff\u0c00-\u0c7f\u0980-\u09ff\u0a00-\u0a7f\u0a80-\u0aff\u0d00-\u0d7f\u0600-\u06ff]+/g, ' ')
    .trim();

/* ------------------------------------------------------------------ icons */

const ICON_PATHS = {
  home: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5M9.5 21v-6h5v6',
  explore: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M15.5 8.5l-2 5-5 2 2-5 5-2Z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z M21 21l-4.3-4.3',
  library: 'M4 5v14M9 5v14M14 5.5l5.5 13M3 3h3M8 3h3M13 3.5l3.5-.9',
  settings:
    'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z',
  play: 'M8 5.5v13l11-6.5-11-6.5Z',
  pause: 'M9 5v14M15 5v14',
  next: 'M6 5l9 7-9 7V5ZM18 5v14',
  prev: 'M18 5l-9 7 9 7V5ZM6 5v14',
  shuffle: 'M17 4l3 3-3 3M21 7h-4.5c-2 0-3 1-4 3l-3 5c-1 2-2 3-4 3H3M17 20l3-3-3-3M21 17h-4.5c-2 0-3-1-4-3M3 7h2.5c2 0 3 1 4 3',
  repeat: 'M17 3l4 4-4 4M21 7H8a4 4 0 0 0-4 4v1M7 21l-4-4 4-4M3 17h13a4 4 0 0 0 4-4v-1',
  'repeat-one': 'M17 3l4 4-4 4M21 7H8a4 4 0 0 0-4 4v1M7 21l-4-4 4-4M3 17h13a4 4 0 0 0 4-4v-1M12 10.5v3.5M11 11l1-.5',
  heart: 'M12 20s-7-4.35-7-9a4 4 0 0 1 7-2.65A4 4 0 0 1 19 11c0 4.65-7 9-7 9Z',
  'heart-fill': 'M12 20s-7-4.35-7-9a4 4 0 0 1 7-2.65A4 4 0 0 1 19 11c0 4.65-7 9-7 9Z',
  more: 'M12 6.5h.01M12 12h.01M12 17.5h.01',
  queue: 'M4 6h11M4 12h11M4 18h7M17 12v7M17 12l4-2v7',
  lyrics: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6',
  volume: 'M11 5 6 9H3v6h3l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
  'volume-x': 'M11 5 6 9H3v6h3l5 4V5ZM16 9.5l5 5M21 9.5l-5 5',
  download: 'M12 3v12M7 11l5 5 5-5M4 20h16',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  plus: 'M12 5v14M5 12h14',
  check: 'M4 12.5l5 5L20 6.5',
  'chevron-left': 'M15 5l-7 7 7 7',
  'chevron-right': 'M9 5l7 7-7 7',
  'chevron-down': 'M5 9l7 7 7-7',
  'chevron-up': 'M5 15l7-7 7 7',
  x: 'M6 6l12 12M18 6L6 18',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.5 2',
  sliders: 'M4 8h10M18 8h2M4 16h4M12 16h8M14 5v6M8 13v6',
  'list-music': 'M4 6h10M4 11h10M4 16h6M18 8v10.5a2 2 0 1 1-2-2h2',
  disc: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 21a7.5 7.5 0 0 1 15 0',
  radio: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  palette:
    'M12 21a9 9 0 1 1 0-18c4.5 0 8 3 8 6.5 0 2-1.5 3.5-3.5 3.5H15a2 2 0 0 0-1.4 3.4A1.8 1.8 0 0 1 12 21Z M7.5 10.5h.01M10 7.5h.01M14 7.5h.01',
  database: 'M12 8c4.4 0 8-1.1 8-2.5S16.4 3 12 3 4 4.1 4 5.5 7.6 8 12 8ZM4 5.5v13c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-13M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6l8-3Z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v6M12 7.5h.01',
  activity: 'M3 12h4l3 8 4-16 3 8h4',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',
  'file-music': 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M11 12.5v5M11 17.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM11 12.5l4-1v5M15 16.5a1.5 1.5 0 1 1-3 0',
  sparkles: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9L18 15Z',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 9v4l2.5 2M9 2h6',
  gauge: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18ZM12 12l4-3',
  headphones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 1 2 2v2a2 2 0 0 1-4 0v-2a2 2 0 0 1 2-2ZM20 15a2 2 0 0 1 2 2v2a2 2 0 0 1-4 0v-2a2 2 0 0 1 2-2Z',
  wifi: 'M5 12.5a10 10 0 0 1 14 0M8 16a6 6 0 0 1 8 0M12 19.5h.01M2 9a14 14 0 0 1 20 0',
  'wifi-off': 'M2 3l19 19M8.5 16a6 6 0 0 1 7 0M5 12.5a10 10 0 0 1 5-2.7M19 12.5a10 10 0 0 0-3-2.1M12 19.5h.01',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
  'external-link': 'M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  mic: 'M12 4a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0v-5A2.5 2.5 0 0 1 12 4ZM7 11a5 5 0 0 0 10 0M12 16v4',
  'arrow-up-right': 'M7 17 17 7M9 7h8v8',
  'arrow-down': 'M12 5v14M6 13l6 6 6-6',
  cast: 'M4 18h.01M4 14a4 4 0 0 1 4 4M4 10a8 8 0 0 1 8 8M4 5h16a1 1 0 0 1 1 1v12',
  grid: 'M4 4h6v6H4V4ZM14 4h6v6h-6V4ZM4 14h6v6H4v-6ZM14 14h6v6h-6v-6Z',
  'music-note': 'M9 18V5l10-2v13M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  'eye-off': 'M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.3 3.9M6.5 7.9C3.9 9.6 2 12 2 12s3.6 6.5 10 6.5c1.3 0 2.4-.2 3.4-.6',
  scissors: 'M6 6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM6 13a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8.2 10.7 20 20M8.2 13.3 20 4',
  filter: 'M3 5h18l-7 8v6l-4 2v-8L3 5Z',
  'log-out': 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h9',
  'skip-forward': 'M5 5l9 7-9 7V5ZM19 5v14',
  star: 'M12 4l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.7l5.4-.8L12 4Z',
};

function icon(name, cls = '') {
  const d = ICON_PATHS[name] || ICON_PATHS.info;
  const fill = name === 'heart-fill' || name === 'play' ? 'fill' : '';
  return `<svg class="icon ${cls} ${fill}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
}

/* ------------------------------------------------------------------ store */

const LS = {
  mem: {},
  available: true,
  get(key, fallback) {
    if (!LS.available) return key in LS.mem ? LS.mem[key] : fallback;
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return key in LS.mem ? LS.mem[key] : fallback;
    }
  },
  set(key, value) {
    LS.mem[key] = value;
    if (!LS.available) return false;
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      // Safari blocks storage on file:// origins. Keep working in memory for this session.
      LS.available = false;
      return false;
    }
  },
};

const DEFAULT_SETTINGS = {
  theme: 'dark',
  accent: '',
  reduceMotion: false,
  cornerScale: 1,
  typeScale: 1,
  density: 'comfortable',
  sources: { jiosaavn: true, youtube: true, radio: true },
  priority: ['jiosaavn', 'youtube', 'radio'],
  quality: 'high',
  crossfadeSec: 0,
  gapless: true,
  normalize: false,
  autoplaySimilar: true,
  incognito: false,
  explicit: true,
  providers: {
    invidious: [
      'https://yt.chocolatemoo53.com',
      'https://inv.nadeko.net',
      'https://invidious.nerdvpn.de',
      'https://yewtu.be',
      'https://iv.melmac.space',
      'https://invidious.f5.si',
      'https://invidious.privacyredirect.com',
      'https://inv.tux.pizza',
      'https://invidious.jing.rocks',
    ],
    jiosaavn: ['https://saavnx.vercel.app', 'https://saavn.sumit.co'],
  },
  eq: {
    enabled: true,
    preamp: 0,
    bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bass: 0,
    width: 0,
    spatial: 0,
    preset: 'Flat',
  },
  volume: 0.85,
  lastfmUser: '',
  sleepDefault: 30,
  discover: true,
};

function deepMerge(base, over) {
  if (Array.isArray(base)) return Array.isArray(over) ? over : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (over && typeof over === 'object') {
      for (const k of Object.keys(over)) {
        out[k] = k in base ? deepMerge(base[k], over[k]) : over[k];
      }
    }
    return out;
  }
  return over === undefined ? base : over;
}

const State = {
  settings: deepMerge(DEFAULT_SETTINGS, LS.get('upze.settings.v1', {})),
  lib: LS.get('upze.library.v1', { liked: [], playlists: [], history: [], artists: [], albums: [], downloads: [], local: [] }),
  queues: LS.get('upze.queues.v1', null),
  stats: LS.get('upze.stats.v1', { plays: {}, seconds: {}, since: Date.now(), days: {} }),
  ui: {
    tab: 'home',
    stacks: { home: [], explore: [], search: [], library: [], settings: [] },
    providerOk: null,
    loading: {},
    searchQuery: '',
    browseKind: 'all',
  },
};

if (!State.lib.liked) State.lib.liked = [];
if (!State.lib.playlists) State.lib.playlists = [];
if (!State.lib.history) State.lib.history = [];
if (!State.lib.downloads) State.lib.downloads = [];
if (!State.lib.local) State.lib.local = [];
if (!State.lib.albums) State.lib.albums = [];
if (!State.lib.artists) State.lib.artists = [];

if (!State.queues) {
  State.queues = { active: 'default', list: [{ id: 'default', name: 'Default queue', tracks: [], index: 0, shuffle: false, repeat: 'off' }] };
}
const queue = () => State.queues.list.find((q) => q.id === State.queues.active) || State.queues.list[0];

const saveSettings = debounce(() => LS.set('upze.settings.v1', State.settings), 200);
const saveLib = debounce(() => LS.set('upze.library.v1', State.lib), 250);
const saveQueues = debounce(() => LS.set('upze.queues.v1', State.queues), 200);
const saveStats = debounce(() => LS.set('upze.stats.v1', State.stats), 1200);

/* ------------------------------------------------------- library helpers */

const Lib = {
  isLiked: (t) => State.lib.liked.some((x) => x.id === t.id),
  toggleLike(t) {
    const i = State.lib.liked.findIndex((x) => x.id === t.id);
    if (i >= 0) {
      State.lib.liked.splice(i, 1);
      saveLib();
      return false;
    }
    State.lib.liked.unshift(stripTrack(t));
    saveLib();
    return true;
  },
  addHistory(t) {
    if (State.settings.incognito) return;
    const list = State.lib.history;
    const i = list.findIndex((x) => x.id === t.id);
    if (i >= 0) list.splice(i, 1);
    list.unshift({ ...stripTrack(t), at: Date.now() });
    if (list.length > 400) list.length = 400;
    saveLib();
  },
  playlist(id) {
    return State.lib.playlists.find((p) => p.id === id);
  },
  createPlaylist(name, tracks = []) {
    const p = { id: uid('pl'), name: name || 'New playlist', tracks: tracks.map(stripTrack), created: Date.now() };
    State.lib.playlists.unshift(p);
    saveLib();
    return p;
  },
  deletePlaylist(id) {
    State.lib.playlists = State.lib.playlists.filter((p) => p.id !== id);
    saveLib();
  },
  addToPlaylist(id, track) {
    const p = Lib.playlist(id);
    if (!p) return false;
    if (p.tracks.some((x) => x.id === track.id)) return false;
    p.tracks.push(stripTrack(track));
    saveLib();
    return true;
  },
  downloads() {
    return State.lib.downloads;
  },
  isDownloaded: (id) => State.lib.downloads.some((x) => x.id === id),
};

/** Tracks are stored slim: no blobs, no volatile fields. */
function stripTrack(t) {
  return {
    id: t.id,
    source: t.source,
    nativeId: t.nativeId,
    title: t.title,
    artist: t.artist,
    album: t.album,
    durationMs: t.durationMs || 0,
    art: t.art || null,
    isrc: t.isrc || null,
    stream: t.stream || false,
  };
}

/* -------------------------------------------------------------- artwork */

function imgUrl(url) {
  if (!url) return '';
  const s = String(url);
  if (s.startsWith('data:') || s.startsWith('blob:')) return s;
  // Invidious sometimes returns protocol-relative thumbnails.
  return s.replace(/^\/\//, 'https://');
}

function artImg(track, cls = '', size = 500) {
  const url = track && track.art ? imgUrl(track.art, size) : '';
  if (!url) {
    return `<div class="${cls} ph" style="display:grid;place-items:center;background:var(--s2);color:var(--text-3)">${icon('music-note')}</div>`;
  }
  return `<img class="${cls}" src="${esc(url)}" alt="" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'">`;
}

/* ---------------------------------------------------------------- toast */

const ToastState = { last: '', at: 0 };

function toast(msg, kind = '', ms = 2600) {
  // identical messages within 3 s are one message, not a pile
  if (msg === ToastState.last && Date.now() - ToastState.at < 3000) return;
  ToastState.last = msg;
  ToastState.at = Date.now();
  let wrap = $('.toast-wrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.className = 'toast-wrap';
    document.body.appendChild(wrap);
  }
  while (wrap.children.length >= 2) wrap.firstElementChild.remove();
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  const ic = kind === 'err' ? 'info' : kind === 'ok' ? 'check' : 'sparkles';
  t.innerHTML = icon(ic) + `<span>${esc(msg)}</span>`;
  wrap.appendChild(t);
  setTimeout(() => {
    t.style.transition = 'opacity .25s, transform .25s';
    t.style.opacity = '0';
    t.style.transform = 'translateY(8px)';
    setTimeout(() => t.remove(), 260);
  }, ms);
}

/* ---------------------------------------------------------------- sheets */

const UI = { sheetEl: null, scrimEl: null, menuEl: null, dialogEl: null };

function ensureOverlays() {
  if (!UI.scrimEl) {
    UI.scrimEl = document.createElement('div');
    UI.scrimEl.className = 'scrim';
    UI.scrimEl.addEventListener('click', () => {
      closeSheet();
      closeMenu();
    });
    document.body.appendChild(UI.scrimEl);
  }
  if (!UI.sheetEl) {
    UI.sheetEl = document.createElement('div');
    UI.sheetEl.className = 'sheet';
    document.body.appendChild(UI.sheetEl);
  }
  if (!UI.menuEl) {
    UI.menuEl = document.createElement('div');
    UI.menuEl.className = 'menu';
    document.body.appendChild(UI.menuEl);
  }
}

function openSheet(html, opts = {}) {
  ensureOverlays();
  UI.sheetEl.innerHTML = `<div class="grab"></div>${html}`;
  UI.sheetEl.classList.add('show');
  UI.scrimEl.classList.add('show');
  UI.sheetEl.style.zIndex = opts.z || 95;
  UI.scrimEl.style.zIndex = (opts.z || 95) - 5;
  if (opts.mount) opts.mount(UI.sheetEl);
}

function closeSheet() {
  if (!UI.sheetEl) return;
  UI.sheetEl.classList.remove('show');
  if (!UI.menuEl || !UI.menuEl.classList.contains('show')) UI.scrimEl.classList.remove('show');
}

function closeMenu() {
  if (UI.menuEl) UI.menuEl.classList.remove('show');
  if (UI.scrimEl) UI.scrimEl.classList.remove('show');
}

function openMenu(items, x, y) {
  ensureOverlays();
  UI.menuEl.innerHTML = items
    .map((it) => {
      if (it === '-') return '<hr>';
      return `<button data-mi="${it.id}" class="${it.danger ? 'danger' : ''}">${icon(it.icon || 'chevron-right')}<span>${esc(it.label)}</span></button>`;
    })
    .join('');
  UI.menuEl.classList.add('show');
  const r = UI.menuEl.getBoundingClientRect();
  const left = clamp(x, 8, window.innerWidth - r.width - 8);
  const top = clamp(y, 8, window.innerHeight - r.height - 8);
  UI.menuEl.style.left = left + 'px';
  UI.menuEl.style.top = top + 'px';
  const handler = (e) => {
    const b = e.target.closest('[data-mi]');
    if (!b) return;
    const item = items.find((i) => i !== '-' && i.id === b.dataset.mi);
    closeMenu();
    UI.menuEl.removeEventListener('click', handler);
    if (item && item.run) item.run();
  };
  UI.menuEl.addEventListener('click', handler);
}

function dialog({ title, body, ok = 'OK', cancel = 'Cancel', danger = false, input = null, placeholder = '' }) {
  return new Promise((resolve) => {
    ensureOverlays();
    const id = uid('dlg');
    const html = `
      <div class="pad">
        <h3 style="margin:0 0 8px;font-size:1.05rem">${esc(title)}</h3>
        ${body ? `<p class="small muted" style="margin:0 0 14px">${body}</p>` : ''}
        ${input !== null ? `<input class="field" id="${id}-in" value="${esc(input || '')}" placeholder="${esc(placeholder)}">` : ''}
        <div class="rowflex" style="justify-content:flex-end;margin-top:16px;gap:8px">
          <button class="btn ghost" data-dlg="cancel">${esc(cancel)}</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" data-dlg="ok">${esc(ok)}</button>
        </div>
      </div>`;
    openSheet(html, { z: 140 });
    const el = UI.sheetEl;
    const inp = input !== null ? $(`#${id}-in`, el) : null;
    if (inp) setTimeout(() => inp.focus(), 120);
    el.querySelector('[data-dlg="cancel"]').onclick = () => {
      closeSheet();
      resolve(null);
    };
    el.querySelector('[data-dlg="ok"]').onclick = () => {
      closeSheet();
      resolve(inp ? inp.value.trim() : true);
    };
    if (inp)
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          closeSheet();
          resolve(inp.value.trim());
        }
      });
  });
}

/* --------------------------------------------------------------- router */

const TABS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'explore', label: 'Explore', icon: 'explore' },
  { id: 'search', label: 'Search', icon: 'search' },
  { id: 'library', label: 'Library', icon: 'library' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

const Nav = {
  get tab() {
    return State.ui.tab;
  },
  stack(t = State.ui.tab) {
    return State.ui.stacks[t];
  },
  get current() {
    const st = Nav.stack();
    return st.length ? st[st.length - 1] : { name: State.ui.tab };
  },
  get depth() {
    return Nav.stack().length;
  },
  tabTo(t) {
    if (t === State.ui.tab) {
      State.ui.stacks[t] = [];
    } else {
      State.ui.tab = t;
    }
    render();
  },
  push(route) {
    Nav.stack().push(route);
    render();
  },
  replace(route) {
    const st = Nav.stack();
    if (st.length) st[st.length - 1] = route;
    else st.push(route);
    render();
  },
  back() {
    const st = Nav.stack();
    if (st.length) {
      st.pop();
      render();
      return true;
    }
    if (State.ui.tab !== 'home') {
      State.ui.tab = 'home';
      render();
      return true;
    }
    return false;
  },
  open(t, route) {
    State.ui.tab = t;
    State.ui.stacks[t] = [route];
    render();
  },
};

/* --------------------------------------------------------------- helpers */

function durationSum(tracks) {
  return tracks.reduce((a, t) => a + (t.durationMs || 0), 0);
}

function sourceLabel(src) {
  return { jiosaavn: 'JioSaavn', youtube: 'YouTube Music', radio: 'Radio', local: 'On this device', audius: 'Audius' }[src] || src;
}

function qualityLabel(kbps, codec) {
  if (!kbps) return '';
  return `${codec || ''} ${kbps} kbps`.trim();
}

function avatarLetter() {
  return 'R';
}

/* progress ring for the orb */
const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;
