/* ==========================================================================
   UpZe web — shell, router glue, actions, sheets, boot
   ========================================================================== */

const View2 = { scroll: {}, lastKey: '' };

/* ----------------------------------------------------------------- theme */

function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(v || 'b9c3ff', 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function luminance({ r, g, b }) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function applyTheme() {
  const s = State.settings;
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.dataset.motion = s.reduceMotion ? 'reduced' : 'full';
  const root = document.documentElement.style;
  if (s.accent) {
    root.setProperty('--accent', s.accent);
    const lum = luminance(hexToRgb(s.accent));
    root.setProperty('--on-accent', lum > 0.45 ? '#111a4a' : '#ffffff');
  } else {
    root.removeProperty('--accent');
    root.removeProperty('--on-accent');
  }
  root.setProperty('--corner', String(s.cornerScale));
  root.setProperty('--type', String(s.typeScale));
}

/* ----------------------------------------------------------------- shell */

function buildShell() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <aside class="rail">
      <div class="brand"><div class="logo">${icon('music-note')}</div> UpZe</div>
      ${TABS.map(
        (t) => `<button data-act="tab" data-tab="${t.id}" class="rail-tab" data-rail="${t.id}">${icon(t.icon)}<span>${t.label}</span></button>`
      ).join('')}
      <div class="rail-foot">
        <div class="rowflex" style="gap:6px"><span class="status-dot ${railDot()}" id="rail-dot"></span><span id="rail-status">${railText()}</span></div>
        <div style="margin-top:6px;opacity:.7">v1.23.1 · web</div>
      </div>
    </aside>
    <main class="main">
      <div class="topbar" id="topbar"></div>
      <div class="scroller" id="scroller"></div>
    </main>
    <div class="dock">
      <nav class="tabpill" id="tabpill">
        ${TABS.map(
          (t) => `<button data-act="tab" data-tab="${t.id}" data-pill="${t.id}">${icon(t.icon)}<span>${t.label}</span></button>`
        ).join('')}
      </nav>
      <button class="orb idle" id="orb" data-act="player-open" title="Now playing">
        <svg class="ring" viewBox="0 0 58 58">
          <circle class="track" cx="29" cy="29" r="${RING_R}"/>
          <circle class="bar" id="orb-bar" cx="29" cy="29" r="${RING_R}" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}"/>
        </svg>
        <img id="orb-img" alt="" style="display:none">
        <div class="ph" id="orb-ph">${icon('music-note')}</div>
        <span class="badge" id="orb-badge" data-act="toggle">${icon('play')}</span>
        <span class="spinner"></span>
      </button>
    </div>
    <div id="file-input-holder"></div>
  `;
  PlayerUI.mount();
  PlayerUI.render();
}

function railDot() {
  const ok = State.ui.providerOk;
  if (!ok) return 'warn';
  const n = Object.values(ok).filter(Boolean).length;
  return n >= 2 ? 'ok' : n === 1 ? 'warn' : 'bad';
}

function railText() {
  const ok = State.ui.providerOk;
  if (!ok) return 'Checking…';
  const n = Object.values(ok).filter(Boolean).length;
  return n === 0 ? 'Catalogue offline' : `${n} source${n === 1 ? '' : 's'} ready`;
}

/* ----------------------------------------------------------------- render */

function currentScreenKey() {
  const r = Nav.current;
  return `${Nav.tab}/${Nav.depth}/${r.name}/${r.id || ''}`;
}

function screenFor(route) {
  switch (route.name) {
    case 'home':
      return screenHome();
    case 'explore':
      return screenExplore();
    case 'search':
      return screenSearch();
    case 'library':
      return screenLibrary();
    case 'settings':
      return screenSettings();
    case 'settingsPage':
      return screenSettingsPage(route);
    case 'collection':
      return screenCollection(route);
    case 'liked':
      return screenLiked();
    case 'history':
      return screenHistory();
    case 'downloads':
      return screenDownloads();
    case 'local':
      return screenLocal();
    case 'playlist':
      return screenPlaylist(route);
    case 'stats':
      return screenStats();
    case 'queues':
      return screenQueues();
    default:
      return screenHome();
  }
}

const TITLES = {
  home: 'Home',
  explore: 'Explore',
  search: 'Search',
  library: 'Library',
  settings: 'Settings',
  liked: 'Liked songs',
  history: 'Recently played',
  downloads: 'Downloads',
  local: 'On this device',
  stats: 'Your stats',
  queues: 'Queues',
  collection: 'Collection',
  playlist: 'Playlist',
  settingsPage: 'Settings',
};

function render() {
  const route = Nav.current;
  const key = currentScreenKey();
  const scroller = $('#scroller');
  if (View2.lastKey && scroller) View2.scroll[View2.lastKey] = scroller.scrollTop;

  // topbar
  const isRoot = Nav.depth === 0;
  const title = route.name === 'collection' ? route.title || 'Collection' : TITLES[route.name] || 'UpZe';
  const topbar = $('#topbar');
  topbar.innerHTML = `
    ${isRoot ? '' : `<button class="ibtn" data-act="back" title="Back">${icon('chevron-left')}</button>`}
    <div style="min-width:0;flex:1">
      <h1 style="font-size:${isRoot ? '1.55rem' : '1.15rem'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(title)}</h1>
      ${isRoot && route.name === 'home' ? `<div class="sub">${Router.order().length} sources · ${State.lib.liked.length} liked</div>` : ''}
    </div>
    ${route.name === 'home' ? `<button class="ibtn" data-act="refresh-home" title="Refresh">${icon('refresh')}</button>` : ''}
    ${isRoot && route.name === 'settings' ? '' : isRoot ? `<div class="avatar">${avatarLetter()}</div>` : ''}
  `;

  // rail source status (shell is built once, so refresh it here)
  const railStatus = $('#rail-status');
  if (railStatus) railStatus.textContent = railText();
  const railDotEl = $('#rail-dot');
  if (railDotEl) railDotEl.className = 'status-dot ' + railDot();

  // tab highlight
  $$('[data-pill]').forEach((b) => b.classList.toggle('active', b.dataset.pill === Nav.tab));
  $$('[data-rail]').forEach((b) => b.classList.toggle('active', b.dataset.rail === Nav.tab));

  // body
  const html = screenFor(route);
  scroller.innerHTML = html;
  const saved = View2.scroll[key];
  scroller.scrollTop = saved || 0;
  View2.lastKey = key;

  PlayerUI.render();

  // mount extras
  if (route.name === 'search') {
    const inp = $('#search-input');
    if (inp && document.activeElement !== inp && State.ui.searchQuery) {
      inp.focus({ preventScroll: true });
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  }
  if (route.name === 'settingsPage' && route.page === 'sound') mountEq();
  if (route.name === 'settingsPage' && route.page === 'appearance') {
    const c = $('#accent-custom');
    if (c) c.addEventListener('input', (e) => setAccent(e.target.value));
  }
  syncRangeFills();
}

function syncRangeFills() {
  $$('input[type=range]').forEach((r) => {
    const pct = ((Number(r.value) - Number(r.min)) / (Number(r.max) - Number(r.min))) * 100;
    r.style.setProperty('--pct', pct + '%');
  });
}

/* ------------------------------------------------------------- actions */

const Actions = {
  tab: (d) => Nav.tabTo(d.tab),
  back: () => Nav.back(),
  route: (d) => {
    const r = JSON.parse(decodeURIComponent(d.route));
    Nav.push(r);
  },
  'settings-page': (d) => {
    Nav.push({ name: 'settingsPage', page: d.page || 'playback' });
  },

  /* player */
  'player-open': () => PlayerUI.show(),
  'player-close': () => PlayerUI.close(),
  'player-menu': () => {
    const t = Player.current();
    if (!t) return;
    trackMenu(t, { x: window.innerWidth - 240, y: 80 });
  },
  toggle: () => Player.toggle(),
  next: () => Player.next(),
  prev: () => Player.prev(),
  shuffle: () => Player.setShuffle(!Player.q().shuffle),
  repeat: () => Player.cycleRepeat(),
  'like-current': () => {
    const t = Player.current();
    if (!t) return;
    const on = Lib.toggleLike(t);
    toast(on ? 'Added to Liked songs' : 'Removed from Liked songs', on ? 'ok' : '');
    PlayerUI.render();
    render();
  },
  'add-queue-current': () => {
    const t = Player.current();
    if (t) Player.addToQueue(t);
  },
  'download-current': () => {
    const t = Player.current();
    if (t) Downloads.start(t);
  },
  'radio-current': () => {
    const t = Player.current();
    if (t) Player.startRadio(t);
  },
  pane: (d) => PlayerUI.setPane(d.pane),
  'lyric-seek': (d) => Player.seek(Number(d.t)),

  /* queue sheet */
  'queue-sheet': () => openQueueSheet(),
  'queue-play': (d) => {
    const i = Number(d.qi);
    const q = Player.q();
    q.index = i;
    saveQueues();
    Player.loadCurrent();
    render();
  },
  'queue-remove': (d) => {
    Player.removeFromQueue(Number(d.qi));
    openQueueSheet();
  },
  'queue-clear': () => {
    Player.q().tracks = [];
    Player.q().index = 0;
    saveQueues();
    closeSheet();
    PlayerUI.render();
    render();
  },
  'queue-save': () => {
    Player.saveQueueAsPlaylist();
    closeSheet();
  },

  /* sleep / speed / volume / eq */
  'sleep-sheet': () => openSleepSheet(),
  'speed-sheet': () => openSpeedSheet(),
  'vol-sheet': () => openVolumeSheet(),
  'eq-sheet': () => openEqSheet(),

  /* cards and rows */
  'card-play': (d, el) => {
    const id = el.closest('[data-track]') ? el.closest('[data-track]').dataset.track : d.track;
    const track = findTrack(id);
    if (!track) return;
    if (isCurrent(track)) Player.toggle();
    else Player.playTrack(track);
  },
  'row-play': (d, el) => {
    const row = el.closest('.row');
    const listKey = row ? row.dataset.list : '';
    const list = ListReg.get(listKey);
    const idx = Number(row ? row.dataset.idx : 0);
    if (list.length) Player.playList(list, idx);
    else {
      const t = findTrack(row.dataset.track);
      if (t) Player.playTrack(t);
    }
  },
  'row-menu': (d, el) => {
    const row = el.closest('.row');
    const list = ListReg.get(row.dataset.list);
    const idx = Number(row.dataset.idx);
    const t = list[idx] || findTrack(row.dataset.track);
    if (!t) return;
    const r = el.getBoundingClientRect();
    trackMenu(t, { x: r.left - 180, y: r.bottom + 6, list, idx });
  },
  'play-shelf': (d) => {
    const list = ListReg.get(d.list);
    if (list.length) Player.playList(list, 0);
  },
  'play-list': (d) => {
    const list = ListReg.get(d.list);
    if (list.length) Player.playList(list, 0);
  },
  'shuffle-list': (d) => {
    const list = ListReg.get(d.list);
    if (!list.length) return;
    Player.setShuffle(true);
    const start = Math.floor(Math.random() * list.length);
    Player.playList(list, start);
  },
  'like-all': (d) => {
    const list = ListReg.get(d.list);
    let n = 0;
    for (const t of list) {
      if (!Lib.isLiked(t)) {
        Lib.toggleLike(t);
        n++;
      }
    }
    toast(`${n} songs added to Liked`, 'ok');
    render();
  },
  'queue-list': (d) => {
    const list = ListReg.get(d.list);
    for (const t of list) Player.q().tracks.push(stripTrack(t));
    saveQueues();
    toast(`${list.length} songs queued`, 'ok');
    render();
  },
  'download-list': async (d) => {
    const list = ListReg.get(d.list);
    toast(`Downloading ${list.length} songs…`);
    for (const t of list) await Downloads.start(t).catch(() => {});
    toast('Downloads finished', 'ok');
  },
  'play-hero': (d, el) => {
    const id = el.closest('[data-track]').dataset.track;
    const t = findTrack(id);
    if (t) Player.playTrack(t);
  },
  'open-coll': (d, el) => {
    const raw = (el.closest('[data-coll]') || el).dataset.coll;
    if (!raw) return;
    const c = JSON.parse(decodeURIComponent(raw));
    const native = String(c.id).replace(/^[a-z]+:/, '');
    Nav.push({ name: 'collection', id: native, source: c.source, kind: c.kind || 'album', title: c.title });
  },
  'mood-search': (d) => {
    State.ui.searchQuery = d.q;
    Nav.tabTo('search');
    const inp = $('#search-input');
    if (inp) inp.value = d.q;
    runSearch(d.q);
  },
  'search-term': (d) => {
    State.ui.searchQuery = d.q;
    const inp = $('#search-input');
    if (inp) inp.value = d.q;
    runSearch(d.q);
  },
  'search-clear': () => {
    State.ui.searchQuery = '';
    const inp = $('#search-input');
    if (inp) {
      inp.value = '';
      inp.focus();
    }
    runSearch('');
  },
  identify: () => {
    openSheet(`<h3>What's playing</h3>
      <div class="body pad">
        <p class="small muted">The Android app fingerprints audio from the mic with a keyless service. A browser cannot capture the system's audio output, and UpZe web has no fingerprint service, so this button is a stub rather than a fake result.</p>
        <p class="small muted">Use the search box — it queries every enabled catalogue at once.</p>
        <button class="btn primary" data-act="close-sheet">Got it</button>
      </div>`);
  },
  'retry-home': () => {
    Feed.homeCache = null;
    View.homeState = 'idle';
    render();
  },
  'refresh-home': () => {
    Feed.homeCache = null;
    View.homeState = 'idle';
    toast('Refreshing home');
    render();
  },
  'browse-kind': (d) => {
    State.ui.browseKind = d.kind;
    render();
  },

  /* playlists */
  'open-playlist': (d) => Nav.push({ name: 'playlist', id: d.id }),
  'play-playlist': (d, el) => {
    el.stopPropagation && el.stopPropagation();
    const p = Lib.playlist(d.id);
    if (p && p.tracks.length) Player.playList(p.tracks, 0);
  },
  'new-playlist': async () => {
    const name = await dialog({ title: 'New playlist', body: '', input: '', ok: 'Create', placeholder: 'Playlist name' });
    if (name === null) return;
    const p = Lib.createPlaylist(name || 'New playlist');
    Nav.push({ name: 'playlist', id: p.id });
  },
  'rename-playlist': async (d) => {
    const p = Lib.playlist(d.id);
    if (!p) return;
    const name = await dialog({ title: 'Rename playlist', input: p.name, ok: 'Save' });
    if (name === null) return;
    p.name = name || p.name;
    saveLib();
    render();
  },
  'delete-playlist': async (d) => {
    const p = Lib.playlist(d.id);
    if (!p) return;
    const ok = await dialog({ title: `Delete "${p.name}"?`, body: 'This cannot be undone.', ok: 'Delete', danger: true });
    if (!ok) return;
    Lib.deletePlaylist(d.id);
    Nav.back();
  },

  /* queues */
  'new-queue': async () => {
    const name = await dialog({ title: 'New queue', input: '', ok: 'Create', placeholder: 'Queue name' });
    if (name === null) return;
    Player.newQueue(name || undefined);
    render();
  },
  'switch-queue': (d) => {
    Player.switchQueue(d.id);
  },
  'rename-queue': async (d) => {
    const q = State.queues.list.find((x) => x.id === d.id);
    if (!q) return;
    const name = await dialog({ title: 'Rename queue', input: q.name, ok: 'Save' });
    if (name === null) return;
    q.name = name || q.name;
    saveQueues();
    render();
  },
  'delete-queue': async (d) => {
    if (State.queues.list.length <= 1) return;
    State.queues.list = State.queues.list.filter((q) => q.id !== d.id);
    if (!State.queues.list.some((q) => q.id === State.queues.active)) State.queues.active = State.queues.list[0].id;
    saveQueues();
    render();
  },

  /* library ops */
  'clear-history': async () => {
    const ok = await dialog({ title: 'Clear history?', body: 'Your play history will be emptied.', ok: 'Clear', danger: true });
    if (!ok) return;
    State.lib.history = [];
    saveLib();
    render();
  },
  'pick-files': () => pickLocalFiles(),
  'clear-downloads': async () => {
    const ok = await dialog({ title: 'Remove all downloads?', body: 'The songs stay in your library but will need the bridge to play.', ok: 'Remove', danger: true });
    if (!ok) return;
    for (const d of State.lib.downloads) await Files.del(d.id).catch(() => {});
    State.lib.downloads = [];
    saveLib();
    render();
  },
  'clear-art': () => {
    Aura.cache.clear();
    toast('Artwork cache cleared');
  },
  'clear-lyrics': () => {
    Lyrics.cache.clear();
    toast('Lyric cache cleared');
  },
  'clear-all': async () => {
    const ok = await dialog({ title: 'Delete everything?', body: 'Liked songs, playlists, queues, history, downloads and settings are removed from this browser.', ok: 'Delete', danger: true });
    if (!ok) return;
    localStorage.clear();
    indexedDB.deleteDatabase('upze-files');
    location.reload();
  },
  'clear-stats': async () => {
    State.stats = { plays: {}, seconds: {}, since: Date.now(), days: {} };
    saveStats();
    toast('Stats cleared');
    render();
  },

  /* backup */
  'export-backup': () => {
    const data = {
      app: 'UpZe',
      version: '1.23.1-web',
      exported: new Date().toISOString(),
      settings: State.settings,
      library: State.lib,
      queues: State.queues,
      stats: State.stats,
    };
    downloadFile(`upze-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
    toast('Backup saved', 'ok');
  },
  'import-backup': () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (d.settings) State.settings = deepMerge(DEFAULT_SETTINGS, d.settings);
        if (d.library) State.lib = deepMerge(State.lib, d.library);
        if (d.queues) State.queues = d.queues;
        if (d.stats) State.stats = d.stats;
        saveSettings();
        saveLib();
        saveQueues();
        saveStats();
        applyTheme();
        toast('Backup restored', 'ok');
        render();
      } catch (e) {
        toast('That file could not be read', 'err');
      }
    };
    inp.click();
  },
  'export-m3u': () => {
    const lines = ['#EXTM3U'];
    for (const p of State.lib.playlists) {
      for (const t of p.tracks) lines.push(`#EXTINF:${Math.round((t.durationMs || 0) / 1000)},${t.artist} - ${t.title}`);
      lines.push(`# ${p.name}`, '');
    }
    downloadFile('upze-playlists.m3u', lines.join('\n'), 'audio/x-mpegurl');
  },

  /* settings */
  'toggle-gapless': () => {
    State.settings.gapless = !State.settings.gapless;
    saveSettings();
    render();
  },
  'toggle-autoplay': () => {
    State.settings.autoplaySimilar = !State.settings.autoplaySimilar;
    saveSettings();
    render();
  },
  'toggle-normalize': () => {
    State.settings.normalize = !State.settings.normalize;
    saveSettings();
    if (State.settings.normalize) Engine.startLevelMeter();
    else Engine.stopLevelMeter();
    render();
  },
  'toggle-explicit': () => {
    State.settings.explicit = !State.settings.explicit;
    saveSettings();
    render();
  },
  'toggle-motion': () => {
    State.settings.reduceMotion = !State.settings.reduceMotion;
    saveSettings();
    applyTheme();
    render();
  },
  'toggle-incognito': () => {
    State.settings.incognito = !State.settings.incognito;
    saveSettings();
    render();
  },
  'set-quality': (d) => {
    State.settings.quality = d.q;
    saveSettings();
    render();
  },
  'set-theme': (d) => {
    State.settings.theme = d.themeId;
    saveSettings();
    applyTheme();
    render();
  },
  'set-accent': (d) => setAccent(d.c),
  'reset-accent': () => setAccent(''),
  'toggle-source': (d) => {
    State.settings.sources[d.id] = !State.settings.sources[d.id];
    saveSettings();
    Feed.homeCache = null;
    View.homeState = 'idle';
    render();
  },
  'move-source': (d, el) => {
    el.stopPropagation && el.stopPropagation();
    const p = State.settings.priority;
    const i = p.indexOf(d.id);
    const j = i + Number(d.dir);
    if (i < 0 || j < 0 || j >= p.length) return;
    [p[i], p[j]] = [p[j], p[i]];
    saveSettings();
    render();
  },
  'save-providers': async () => {
    const inv = (($('#invidious-field') || {}).value || '')
      .split('\n')
      .map((x) => x.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    const js = (($('#jiosaavn-field') || {}).value || '')
      .split('\n')
      .map((x) => x.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    State.settings.providers = { invidious: inv, jiosaavn: js };
    saveSettings();
    Net.cache.clear();
    Net.cors.clear();
    Net.badHosts.clear();
    Feed.homeCache = null;
    View.homeState = 'idle';
    toast('Saved — testing…');
    await Actions['run-diag']();
  },
  'reset-providers': () => {
    State.settings.providers = {
      invidious: [...DEFAULT_PROVIDERS.invidious],
      jiosaavn: [...DEFAULT_PROVIDERS.jiosaavn],
    };
    saveSettings();
    Net.badHosts.clear();
    Net.cache.clear();
    toast('Default server list restored', 'ok');
    render();
  },
  'clear-bad-hosts': () => {
    Net.badHosts.clear();
    Net.cache.clear();
    toast('Failures forgotten — servers will be retried', 'ok');
  },
  'open-sources': () => Nav.push({ name: 'settingsPage', page: 'sources' }),
  'save-lastfm': () => {
    State.settings.lastfmUser = (($('#lastfm-field') || {}).value || '').trim();
    saveSettings();
    toast('Saved');
  },
  'toggle-eq': () => {
    State.settings.eq.enabled = !State.settings.eq.enabled;
    saveSettings();
    Engine.applyEq();
    remountEq();
    render();
  },
  'eq-preset': (d) => {
    State.settings.eq.preset = d.p;
    State.settings.eq.bands = [...EQ_PRESETS[d.p]];
    State.settings.eq.enabled = true;
    saveSettings();
    Engine.applyEq();
    remountEq();
    render();
  },
  'eq-reset': () => {
    State.settings.eq = { enabled: true, preamp: 0, bands: EQ_FREQS.map(() => 0), bass: 0, width: 0, preset: 'Flat' };
    saveSettings();
    Engine.applyEq();
    remountEq();
    render();
  },
  'eq-flat': () => {
    State.settings.eq.bands = EQ_FREQS.map(() => 0);
    State.settings.eq.preset = 'Flat';
    saveSettings();
    Engine.applyEq();
    remountEq();
    render();
  },
  'autoeq-search': async () => {
    const q = (($('#autoeq-q') || {}).value || '').trim();
    const box = $('#autoeq-results');
    if (!box) return;
    box.innerHTML = '<p class="small muted">Loading the AutoEq index (first search only)…</p>';
    try {
      const list = await AutoEqIndex.load();
      const term = q.toLowerCase();
      const hits = term ? list.filter((x) => x.name.toLowerCase().includes(term)) : list;
      if (!hits.length) {
        box.innerHTML = `<p class="small muted">No profile matched "${esc(q)}". Try the model number only, e.g. "HD 600".</p>`;
        return;
      }
      box.innerHTML = `<div class="rows">${hits
        .slice(0, 14)
        .map(
          (r) => `<div class="row" data-act="autoeq-apply" data-u="${esc(r.url)}" data-name="${esc(r.name)}">
            <div class="r-main"><div class="r-title">${esc(r.name)}</div><div class="r-sub">ParametricEQ.txt</div></div>
            ${icon('download', 'sm')}
          </div>`
        )
        .join('')}</div><p class="small muted">${list.length} profiles indexed.</p>`;
    } catch (e) {
      box.innerHTML = `<p class="small muted">AutoEq index unavailable (${esc(String(e.message || e))}). You can still import a ParametricEQ.txt below.</p>`;
    }
  },
  'autoeq-apply': async (d) => {
    try {
      const r = await fetch(d.u, { mode: 'cors' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      applyParametricEq(await r.text(), d.name);
    } catch (e) {
      toast('Could not load that profile', 'err');
    }
  },
  'autoeq-file': () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.txt,text/plain';
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      applyParametricEq(await f.text(), f.name.replace(/\.txt$/i, ''));
    };
    inp.click();
  },
  'run-diag': async () => {
    const out = $('#diag-out');
    if (out) out.innerHTML = '<div class="settings-group"><div class="set-card pad"><p class="small muted">Testing servers…</p></div></div>';
    const rows = await Health.run();
    State.ui.diag = rows;
    const host = $('#diag-out');
    if (host) host.innerHTML = diagHTML(rows);
    render();
  },
  'close-sheet': () => closeSheet(),
  'goto-artist': () => {
    const t = Player.current();
    if (!t || !t.artist) return;
    PlayerUI.close();
    Nav.tabTo('search');
    State.ui.searchQuery = t.artist;
    runSearch(t.artist);
  },
};

function setAccent(hex) {
  State.settings.accent = hex || '';
  saveSettings();
  applyTheme();
  if (Nav.current.name === 'settingsPage') render();
  else render();
}

function remountEq() {
  if (Nav.current.name === 'settingsPage' && Nav.current.page === 'sound') {
    const host = $('#eq-bands');
    if (host) mountEq();
  }
}

function findTrack(id) {
  if (!id) return null;
  const pools = [
    Player.q().tracks,
    State.lib.liked,
    State.lib.history,
    State.lib.downloads,
    State.lib.local,
    ...State.lib.playlists.map((p) => p.tracks),
    ...State.queues.list.map((q) => q.tracks),
    ...(Feed.homeCache ? Feed.homeCache.shelves.flatMap((s) => s.tracks || s.items || []) : []),
    View.searchData ? View.searchData.tracks : [],
    View.collData ? View.collData.tracks : [],
    View.exploreData ? View.exploreData.stations : [],
  ];
  for (const p of pools) {
    const hit = (p || []).find((t) => t && t.id === id);
    if (hit) return hit;
  }
  return null;
}

/* -------------------------------------------------------------- menus */

function trackMenu(track, pos = {}) {
  const liked = Lib.isLiked(track);
  const items = [
    { id: 'play', label: 'Play now', icon: 'play', run: () => Player.playTrack(track) },
    { id: 'next', label: 'Play next', icon: 'skip-forward', run: () => Player.playNext(track) },
    { id: 'queue', label: 'Add to queue', icon: 'queue', run: () => Player.addToQueue(track) },
    { id: 'like', label: liked ? 'Remove from Liked' : 'Add to Liked', icon: liked ? 'heart-fill' : 'heart', run: () => {
        const on = Lib.toggleLike(track);
        toast(on ? 'Added to Liked songs' : 'Removed from Liked songs', on ? 'ok' : '');
        render();
      } },
    '-',
    { id: 'playlist', label: 'Add to playlist…', icon: 'plus', run: () => playlistPicker(track) },
    { id: 'radio', label: 'Start radio', icon: 'radio', run: () => Player.startRadio(track) },
    { id: 'artist', label: 'Go to artist', icon: 'user', run: () => {
        Nav.tabTo('search');
        State.ui.searchQuery = track.artist || '';
        runSearch(track.artist || track.title);
      } },
    { id: 'download', label: Lib.isDownloaded(track.id) ? 'Downloaded' : 'Download', icon: 'download', run: () => Downloads.start(track) },
    '-',
    { id: 'copy', label: 'Copy song details', icon: 'scissors', run: () => {
        const text = `${track.title} — ${track.artist}`;
        navigator.clipboard && navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Could not copy', 'err'));
      } },
  ];
  if (pos.list && pos.idx >= 0 && pos.list === Player.q().tracks) {
    items.push({ id: 'removeq', label: 'Remove from queue', icon: 'trash', danger: true, run: () => Player.removeFromQueue(pos.idx) });
  }
  openMenu(items, pos.x || window.innerWidth / 2, pos.y || window.innerHeight / 2);
}

async function playlistPicker(track) {
  const pls = State.lib.playlists;
  openSheet(`<h3>Add to playlist</h3>
    <div class="body">
      <button class="sheet-item" data-act="pl-new-and-add"><span class="icon">${icon('plus')}</span><div class="t"><b>New playlist</b><small>Create and add this song</small></div></button>
      ${pls
        .map(
          (p) => `<button class="sheet-item" data-act="pl-add" data-id="${esc(p.id)}"><span class="icon">${icon('list-music')}</span><div class="t"><b>${esc(p.name)}</b><small>${p.tracks.length} songs</small></div></button>`
        )
        .join('')}
    </div>`);
  SheetCtx.track = track;
}

const SheetCtx = { track: null };

/* --------------------------------------------------------------- sheets */

function openQueueSheet() {
  openSheet(`<h3>Up next</h3><div class="body">${queueHTML(false)}</div>`);
  mountQueueDrag();
}

function mountQueueDrag() {
  const list = $('#queue-list');
  if (!list) return;
  let from = null;
  list.querySelectorAll('.qrow').forEach((row) => {
    row.addEventListener('dragstart', (e) => {
      from = Number(row.dataset.qi);
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', String(from));
      } catch {
        /* firefox needs this */
      }
    });
    row.addEventListener('dragend', () => {
      row.classList.remove('dragging');
      $$('#queue-list .qrow').forEach((r) => r.classList.remove('drag-over'));
    });
    row.addEventListener('dragover', (e) => {
      e.preventDefault();
      row.classList.add('drag-over');
    });
    row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      const to = Number(row.dataset.qi);
      if (from !== null && from !== to) {
        Player.moveInQueue(from, to);
        openQueueSheet();
      }
    });
  });
}

function openSleepSheet() {
  const cur = Engine.sleepAt ? Math.ceil((Engine.sleepAt - Date.now()) / 60000) : 0;
  openSheet(`<h3>Sleep timer${cur ? ` · ${cur} min left` : ''}</h3>
    <div class="body">
      ${[15, 30, 45, 60, 90]
        .map((m) => `<button class="sheet-item" data-act="sleep-set" data-m="${m}"><span class="icon">${icon('timer')}</span><div class="t"><b>${m} minutes</b></div></button>`)
        .join('')}
      <button class="sheet-item" data-act="sleep-set" data-m="0"><span class="icon">${icon('x')}</span><div class="t"><b>Turn off</b></div></button>
      <p class="small muted" style="padding:8px 12px 0">Playback fades out over 12 seconds when the timer ends.</p>
    </div>`);
}

function openSpeedSheet() {
  openSheet(`<h3>Playback speed</h3>
    <div class="body">
      ${[0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]
        .map(
          (r) => `<button class="sheet-item" data-act="speed-set" data-r="${r}"><span class="icon">${icon('gauge')}</span><div class="t"><b>${r}×</b></div>${Player.rate === r ? icon('check') : ''}</button>`
        )
        .join('')}
      <p class="small muted" style="padding:8px 12px 0">Pitch is preserved.</p>
    </div>`);
}

function openVolumeSheet() {
  openSheet(`<h3>Volume</h3>
    <div class="body pad">
      <div class="rowflex">${icon('volume')}<input type="range" min="0" max="1" step="0.01" value="${State.settings.volume}" data-set="volume" style="--pct:${State.settings.volume * 100}%">${icon('volume')}</div>
      <div class="rowflex" style="margin-top:14px">
        <button class="btn sm ghost" data-act="mute-toggle">${State.settings.volume > 0 ? 'Mute' : 'Unmute'}</button>
        <span class="small muted">${Math.round(State.settings.volume * 100)}%</span>
      </div>
    </div>`);
}

function openEqSheet() {
  openSheet(`<h3>Equaliser</h3><div class="body pad">${eqPanelHTML()}</div>`);
  mountEq();
}

/* ------------------------------------------------------------------- EQ */

function mountEq() {
  const host = $('#eq-bands');
  if (!host) return;
  const e = State.settings.eq;
  const paintBand = (i, db) => {
    const fill = $(`#eq-fill-${i}`);
    const knob = $(`#eq-knob-${i}`);
    const lab = $(`#eq-db-${i}`);
    if (!fill || !knob || !lab) return;
    const pct = (db + 12) / 24;
    if (db >= 0) {
      fill.style.top = (1 - pct) * 100 + '%';
      fill.style.height = (pct - 0.5) * 100 + '%';
    } else {
      fill.style.top = '50%';
      fill.style.height = (0.5 - pct) * 100 + '%';
    }
    knob.style.top = (1 - pct) * 100 + '%';
    lab.textContent = (db > 0 ? '+' : '') + db;
  };

  const setBand = (i, db) => {
    db = clamp(Math.round(db), -12, 12);
    e.bands[i] = db;
    e.preset = 'Custom';
    State.settings.eq.enabled = true;
    saveSettings();
    Engine.applyEq();
    paintBand(i, db);
    const presetRow = document.querySelector('.preset-row');
    if (presetRow) $$('.chip', presetRow).forEach((c) => c.classList.toggle('active', c.dataset.p === e.preset));
  };

  host.querySelectorAll('.eq-band .track').forEach((track) => {
    const i = Number(track.dataset.band);
    const rect = () => track.getBoundingClientRect();
    const fromY = (y) => {
      const r = rect();
      const k = 1 - clamp((y - r.top) / r.height, 0, 1);
      return k * 24 - 12;
    };
    const down = (ev) => {
      ev.preventDefault();
      setBand(i, fromY(ev.clientY));
      const move = (e2) => setBand(i, fromY(e2.clientY));
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    };
    track.addEventListener('pointerdown', down);
  });

  // paint initial positions without touching the preset name
  for (let i = 0; i < EQ_FREQS.length; i++) paintBand(i, e.bands[i] || 0);
}

/** Approximate a parametric profile onto the 10 graphic bands. */
function applyParametricEq(text, name) {
  const preampMatch = /Preamp:\s*(-?[\d.]+)\s*dB/i.exec(text);
  const preamp = preampMatch ? Number(preampMatch[1]) : 0;
  const filters = [];
  const re = /Filter\s*\d+:\s*ON\s+(\w+)\s+Fc\s+([\d.]+)\s*Hz\s+Gain\s+(-?[\d.]+)\s*dB(?:\s+Q\s+([\d.]+))?/gi;
  let m;
  while ((m = re.exec(text))) {
    filters.push({ type: m[1].toUpperCase(), fc: Number(m[2]), gain: Number(m[3]), q: m[4] ? Number(m[4]) : 0.707 });
  }
  if (!filters.length) {
    toast('No filters found in that file', 'err');
    return;
  }
  const bands = EQ_FREQS.map((f) => {
    let db = 0;
    for (const flt of filters) {
      if (flt.type === 'PK' || flt.type === 'PEAK') {
        const oct = Math.log2(f / flt.fc);
        const bw = 1 / Math.max(flt.q, 0.1);
        db += flt.gain * Math.exp(-Math.pow(oct / bw, 2) * 1.6);
      } else if (flt.type === 'LS' || flt.type === 'LSC') {
        if (f < flt.fc * 1.6) db += flt.gain;
      } else if (flt.type === 'HS' || flt.type === 'HSC') {
        if (f > flt.fc / 1.6) db += flt.gain;
      }
    }
    return clamp(Math.round(db), -12, 12);
  });
  State.settings.eq.bands = bands;
  State.settings.eq.preamp = clamp(Math.round(preamp), -12, 12);
  State.settings.eq.preset = name ? name.slice(0, 22) : 'AutoEq';
  State.settings.eq.enabled = true;
  saveSettings();
  Engine.applyEq();
  toast(`Applied ${name || 'AutoEq profile'}`, 'ok');
  render();
  const host = $('#eq-bands');
  if (host) mountEq();
}

/* ------------------------------------------------------- local files */

async function pickLocalFiles() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'audio/*,.flac,.mp3,.m4a,.wav,.ogg,.opus';
  inp.multiple = true;
  inp.onchange = async () => {
    const files = Array.from(inp.files || []);
    if (!files.length) return;
    toast(`Reading ${files.length} files…`);
    let added = 0;
    for (const f of files) {
      try {
        const meta = await readAudioTags(f);
        const id = 'local:' + uid('f');
        await Files.put(id, f);
        const track = {
          id,
          source: 'local',
          nativeId: id,
          title: meta.title || f.name.replace(/\.[^.]+$/, ''),
          artist: meta.artist || 'Unknown artist',
          album: meta.album || '',
          durationMs: meta.durationMs || 0,
          art: meta.art || null,
          stream: false,
        };
        if (!State.lib.local.some((t) => t.title === track.title && t.artist === track.artist)) {
          State.lib.local.push(track);
          added++;
        }
      } catch {
        /* skip unreadable file */
      }
    }
    saveLib();
    toast(`${added} files added`, 'ok');
    if (!Nav.current.name || Nav.current.name !== 'local') Nav.push({ name: 'local' });
    else render();
  };
  inp.click();
}

async function readAudioTags(file) {
  const out = { title: '', artist: '', album: '', art: null, durationMs: 0 };
  const buf = new Uint8Array(await file.slice(0, Math.min(file.size, 1024 * 1024 * 2)).arrayBuffer());
  const dec = new TextDecoder('utf-8');

  // duration via the media element
  const duration = await new Promise((res) => {
    const a = document.createElement('audio');
    a.preload = 'metadata';
    a.src = URL.createObjectURL(file);
    const done = (v) => {
      URL.revokeObjectURL(a.src);
      res(v);
    };
    a.onloadedmetadata = () => done((a.duration || 0) * 1000);
    a.onerror = () => done(0);
    setTimeout(() => done((a.duration || 0) * 1000), 2500);
  });
  out.durationMs = duration;

  // ID3v2
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    const ver = buf[3];
    const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
    let p = 10;
    const end = Math.min(10 + size, buf.length);
    while (p + 10 < end) {
      const id = dec.decode(buf.subarray(p, p + 4));
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const fsize = ver === 4
        ? ((buf[p + 4] & 0x7f) << 21) | ((buf[p + 5] & 0x7f) << 14) | ((buf[p + 6] & 0x7f) << 7) | (buf[p + 7] & 0x7f)
        : (buf[p + 4] << 24) | (buf[p + 5] << 16) | (buf[p + 6] << 8) | buf[p + 7];
      const body = buf.subarray(p + 10, p + 10 + fsize);
      if (id === 'TIT2') out.title = decodeId3Text(body);
      else if (id === 'TPE1') out.artist = decodeId3Text(body);
      else if (id === 'TALB') out.album = decodeId3Text(body);
      else if (id === 'APIC' && !out.art) {
        const mimeEnd = body.indexOf(0);
        const mime = dec.decode(body.subarray(0, mimeEnd));
        const pic = body.subarray(mimeEnd + 2);
        if (pic.length > 100) out.art = `data:${mime || 'image/jpeg'};base64,${toBase64(pic)}`;
      }
      p += 10 + fsize;
    }
  }

  // FLAC
  if (buf[0] === 0x66 && buf[1] === 0x4c && buf[2] === 0x61 && buf[3] === 0x43) {
    let p = 4;
    while (p + 4 < buf.length) {
      const header = buf[p];
      const type = header & 0x7f;
      const last = (header & 0x80) !== 0;
      const len = (buf[p + 1] << 16) | (buf[p + 2] << 8) | buf[p + 3];
      const body = buf.subarray(p + 4, p + 4 + len);
      if (type === 4) {
        let q = 0;
        const vendorLen = body[0] | (body[1] << 8) | (body[2] << 16) | (body[3] << 24);
        q = 4 + vendorLen;
        const count = body[q] | (body[q + 1] << 8) | (body[q + 2] << 16) | (body[q + 3] << 24);
        q += 4;
        for (let i = 0; i < count && q + 4 < body.length; i++) {
          const l = body[q] | (body[q + 1] << 8) | (body[q + 2] << 16) | (body[q + 3] << 24);
          const str = dec.decode(body.subarray(q + 4, q + 4 + l));
          const eq = str.indexOf('=');
          if (eq > 0) {
            const k = str.slice(0, eq).toUpperCase();
            const v = str.slice(eq + 1);
            if (k === 'TITLE') out.title = v;
            if (k === 'ARTIST') out.artist = v;
            if (k === 'ALBUM') out.album = v;
          }
          q += 4 + l;
        }
      } else if (type === 6 && !out.art) {
        let q = 4;
        const mimeLen = (body[q] << 24) | (body[q + 1] << 16) | (body[q + 2] << 8) | body[q + 3];
        const mime = dec.decode(body.subarray(q + 4, q + 4 + mimeLen));
        q += 4 + mimeLen;
        const descLen = (body[q] << 24) | (body[q + 1] << 16) | (body[q + 2] << 8) | body[q + 3];
        q += 4 + descLen + 16;
        const dataLen = (body[q] << 24) | (body[q + 1] << 16) | (body[q + 2] << 8) | body[q + 3];
        const pic = body.subarray(q + 4, q + 4 + dataLen);
        if (pic.length > 100) out.art = `data:${mime};base64,${toBase64(pic)}`;
      }
      p += 4 + len;
      if (last) break;
    }
  }

  // M4A / MP4 atoms (©nam, ©ART, ©alb, covr)
  if (!out.title) {
    const asStr = dec.decode(buf.subarray(0, Math.min(buf.length, 400000)));
    for (const [key, field] of [['\u00a9nam', 'title'], ['\u00a9ART', 'artist'], ['\u00a9alb', 'album']]) {
      const i = asStr.indexOf(key);
      if (i >= 0) {
        const chunk = asStr.slice(i + 4, i + 200);
        const cleaned = chunk.replace(/^[\x00-\x20]+/, '').replace(/[^\x20-\x7E\u00A0-\uFFFF]+$/, '').trim();
        const m2 = /^(.{1,120}?)(?:\x00|data|----)/.exec(cleaned);
        if (m2 && m2[1].trim()) out[field] = m2[1].trim();
      }
    }
  }

  return out;
}

function decodeId3Text(bytes) {
  if (!bytes.length) return '';
  const enc = bytes[0];
  const body = bytes.subarray(1);
  try {
    if (enc === 0) return new TextDecoder('iso-8859-1').decode(body).replace(/\x00+$/, '').trim();
    if (enc === 3) return new TextDecoder('utf-8').decode(body).replace(/\x00+$/, '').trim();
    return new TextDecoder('utf-16').decode(body).replace(/\x00+$/, '').trim();
  } catch {
    return '';
  }
}

function toBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ------------------------------------------------------------ delegation */

function handleAction(act, el, ev) {
  const fn = Actions[act];
  if (!fn) return false;
  const d = { ...el.dataset };
  try {
    fn(d, el, ev);
  } catch (e) {
    console.error('action failed', act, e);
    toast(String(e.message || e), 'err');
  }
  return true;
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const act = el.dataset.act;
  if (act === 'pl-add' || act === 'pl-new-and-add') return; // handled below
  if (act === 'sleep-set' || act === 'speed-set' || act === 'mute-toggle' || act === 'autoeq-apply') return;
  if (handleAction(act, el, e)) {
    if (el.closest('.menu') || el.closest('.sheet')) {
      if (act !== 'pane' && act !== 'lyric-seek') closeSheet();
    }
  }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'search-input') {
    State.ui.searchQuery = t.value;
    const clear = document.querySelector('[data-act="search-clear"]');
    if (!t.value && clear) clear.style.display = 'none';
    searchDebounced(t.value);
    return;
  }
  if (t.dataset && t.dataset.set) {
    const key = t.dataset.set;
    const v = Number(t.value);
    if (key === 'volume') Engine.setVolume(v);
    else if (key === 'crossfadeSec') {
      State.settings.crossfadeSec = v;
      saveSettings();
      const label = t.parentElement.querySelector('.val');
      if (label) label.textContent = v + 's';
    } else if (key === 'preamp') {
      State.settings.eq.preamp = v;
      saveSettings();
      Engine.applyEq();
      const el = $('#preamp-val');
      if (el) el.textContent = (v > 0 ? '+' : '') + v + ' dB';
    } else if (key === 'bass') {
      State.settings.eq.bass = v;
      State.settings.eq.enabled = true;
      saveSettings();
      Engine.applyEq();
      const el = $('#bass-val');
      if (el) el.textContent = (v > 0 ? '+' : '') + v + ' dB';
    } else if (key === 'spatial') {
      State.settings.eq.spatial = v;
      State.settings.eq.enabled = true;
      saveSettings();
      Engine.applyEq();
      const el = $('#spatial-val');
      if (el) el.textContent = v.toFixed(2);
    } else if (key === 'width') {
      State.settings.eq.width = v;
      State.settings.eq.enabled = true;
      saveSettings();
      Engine.applyEq();
      const el = $('#width-val');
      if (el) el.textContent = v.toFixed(2);
    } else if (key === 'cornerScale') {
      State.settings.cornerScale = v;
      saveSettings();
      applyTheme();
      const el = t.parentElement.querySelector('.val');
      if (el) el.textContent = v.toFixed(2) + '×';
    } else if (key === 'typeScale') {
      State.settings.typeScale = v;
      saveSettings();
      applyTheme();
      const el = t.parentElement.querySelector('.val');
      if (el) el.textContent = v.toFixed(2) + '×';
    } else if (key === 'rate') {
      Player.setRate(v);
      const el = t.parentElement.querySelector('.val');
      if (el) el.textContent = v.toFixed(2) + '×';
    }
    syncRangeFills();
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'accent-custom') setAccent(t.value);
});

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'sleep-set') {
    Engine.sleepIn(Number(el.dataset.m));
    closeSheet();
  } else if (act === 'speed-set') {
    Player.setRate(Number(el.dataset.r));
    closeSheet();
  } else if (act === 'mute-toggle') {
    Engine.setVolume(State.settings.volume > 0 ? 0 : 0.85);
    openVolumeSheet();
  } else if (act === 'autoeq-apply') {
    Actions['autoeq-apply'](el.dataset, el);
  } else if (act === 'pl-add') {
    const track = SheetCtx.track;
    if (track && Lib.addToPlaylist(el.dataset.id, track)) toast('Added to playlist', 'ok');
    else toast('Already in that playlist');
    closeSheet();
  } else if (act === 'pl-new-and-add') {
    const track = SheetCtx.track;
    const name = await0('New playlist');
    if (track) {
      const p = Lib.createPlaylist(name, [track]);
      toast(`Added to ${p.name}`, 'ok');
    }
    closeSheet();
    render();
  }
});

function await0(name) {
  return window.prompt('Playlist name', name) || 'New playlist';
}

/* right click / long press for track menus */
document.addEventListener('contextmenu', (e) => {
  const row = e.target.closest('[data-track]');
  if (!row) return;
  const t = findTrack(row.dataset.track);
  if (!t) return;
  e.preventDefault();
  trackMenu(t, { x: e.clientX, y: e.clientY, list: row.dataset.list ? ListReg.get(row.dataset.list) : null, idx: Number(row.dataset.idx || 0) });
});

let pressTimer = null;
document.addEventListener('pointerdown', (e) => {
  const row = e.target.closest('[data-track]');
  if (!row || e.pointerType === 'mouse') return;
  pressTimer = setTimeout(() => {
    const t = findTrack(row.dataset.track);
    if (t) trackMenu(t, { x: 40, y: window.innerHeight / 2, list: row.dataset.list ? ListReg.get(row.dataset.list) : null, idx: Number(row.dataset.idx || 0) });
  }, 520);
});
['pointerup', 'pointermove', 'pointercancel'].forEach((ev) =>
  document.addEventListener(ev, () => clearTimeout(pressTimer))
);

/* ------------------------------------------------------------- keyboard */

document.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
  if (e.key === 'Escape') {
    if (UI.menuEl && UI.menuEl.classList.contains('show')) return closeMenu();
    if (UI.sheetEl && UI.sheetEl.classList.contains('show')) return closeSheet();
    if (PlayerUI.open) return PlayerUI.close();
    return Nav.back();
  }
  if (typing) {
    if (e.key === 'Enter' && e.target.id === 'search-input') runSearch(e.target.value);
    return;
  }
  if (e.key === '/') {
    e.preventDefault();
    Nav.tabTo('search');
    setTimeout(() => {
      const inp = $('#search-input');
      if (inp) inp.focus();
    }, 60);
    return;
  }
  switch (e.key) {
    case ' ':
      e.preventDefault();
      Player.toggle();
      break;
    case 'ArrowRight':
      e.preventDefault();
      if (e.shiftKey) Player.next();
      else Player.seek(Engine.currentTime + 5000);
      break;
    case 'ArrowLeft':
      e.preventDefault();
      if (e.shiftKey) Player.prev();
      else Player.seek(Engine.currentTime - 5000);
      break;
    case 'ArrowUp':
      e.preventDefault();
      Engine.setVolume(State.settings.volume + 0.05);
      break;
    case 'ArrowDown':
      e.preventDefault();
      Engine.setVolume(State.settings.volume - 0.05);
      break;
    case 's':
    case 'S':
      Player.setShuffle(!Player.q().shuffle);
      break;
    case 'r':
    case 'R':
      Player.cycleRepeat();
      break;
    case 'l':
    case 'L':
      Actions['like-current']();
      break;
    case 'q':
    case 'Q':
      openQueueSheet();
      break;
    case 'm':
    case 'M':
      Engine.setVolume(State.settings.volume > 0 ? 0 : 0.85);
      break;
    default:
      break;
  }
});

const searchDebounced = debounce((q) => runSearch(q), 420);

/* ---------------------------------------------------------------- boot */

async function boot() {
  applyTheme();
  buildShell();
  render();

  // Catalogue health in the background; the shell is usable before it answers.
  Health.refresh().then(() => {
    if (State.ui.providerOk && Object.values(State.ui.providerOk).some(Boolean)) {
      Feed.homeCache = null;
      View.homeState = 'idle';
    }
    render();
  });

  setInterval(() => {
    if (document.visibilityState === 'visible') Health.refresh().then(() => render());
  }, 90000);

  if (!LS.available) {
    setTimeout(
      () =>
        toast(
          'This browser blocks storage on file:// pages — your library will not persist. Open UpZe.html from a local server (python3 -m http.server) to keep it.',
          'err',
          9000
        ),
      1200
    );
  }

  if ('mediaSession' in navigator) MediaSession.setHandlers();

  // Offline app shell. Only over http(s): file:// cannot register a worker.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then((reg) => reg.update()).catch(() => {
        /* private mode or blocked storage: the app still works */
      });
    });
    // New deploy took control: reload once to pick up fresh assets.
    let swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (swReloaded || sessionStorage.getItem('upze-sw-reloaded')) return;
      swReloaded = true;
      sessionStorage.setItem('upze-sw-reloaded', '1');
      location.reload();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') PlayerUI.onTick();
  });
}

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
window.addEventListener('beforeunload', () => {
  LS.set('upze.settings.v1', State.settings);
  LS.set('upze.library.v1', State.lib);
  LS.set('upze.queues.v1', State.queues);
  LS.set('upze.stats.v1', State.stats);
});

/* A small handle for the console and for automated checks. */
window.UpZe = {
  State, Player, Router, Actions, Nav, Lib, Engine, PlayerUI, Feed, SOURCES, Files, Downloads,
  queue, saveLib, saveQueues, render, openQueueSheet, closeSheet, runSearch, applyTheme, theme: applyTheme,
  Health, Net, Invidious, JioSaavn, diagHTML, View, Lyrics, Aura,
  openEqSheet, openSleepSheet, openSpeedSheet, openVolumeSheet, trackMenu, mountEq,
  version: '1.23.1-web',
};
