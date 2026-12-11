/* ==========================================================================
   UpZe web — screens
   ========================================================================== */

const View = { homeState: 'idle', exploreState: 'idle', exploreData: null, searchToken: 0 };

/* ---------------------------------------------------------------- helpers */

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Still up?';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Good night';
}

function bridgeBannerIfDown() {
  const ok = State.ui.providerOk;
  if (!ok) return '';
  const any = Object.values(ok).some(Boolean);
  return any ? '' : bannerOffline();
}

/* ------------------------------------------------------------------ home */

function screenHome() {
  if (!Feed.homeCache && View.homeState === 'idle') {
    View.homeState = 'loading';
    Feed.home()
      .then(() => {
        View.homeState = 'done';
        render();
      })
      .catch(() => {
        View.homeState = 'error';
        render();
      });
  }

  const cache = Feed.homeCache;
  const chips = CURATED.moods.slice(0, 6);

  if (!cache) {
    const settled = View.homeState === 'done' || View.homeState === 'error';
    return `
      <div class="page">
        <div class="greeting">${greeting()}</div>
        <div class="greeting-sub">${settled ? 'The catalogue could not be reached' : 'Tuning your home feed…'}</div>
        ${bridgeBannerIfDown()}
        ${
          settled
            ? emptyHTML(
                'wifi-off',
                'Nothing to show yet',
                'The public catalogue servers refused or timed out. Open Settings › Sources to test them and switch to a working one.',
                `<button class="btn primary" data-act="retry-home">${icon('refresh')} Retry</button>`
              )
            : skeletonShelf(5) + skeletonShelf(5)
        }
      </div>`;
  }

  const hero = cache.shelves.find((s) => (s.tracks && s.tracks.length) || (s.items && s.items.length));
  const heroItem = hero ? (hero.tracks ? hero.tracks[0] : hero.items[0]) : null;
  const rest = cache.shelves.filter((s) => s !== hero);

  return `
    <div class="page">
      <div class="greeting">${greeting()}</div>
      <div class="greeting-sub">${cache.shelves.length} shelves · ${Router.order().length} sources on</div>
      ${bridgeBannerIfDown()}

      <div class="chips" style="margin-bottom:6px">
        ${chips.map((c) => `<button class="chip" data-act="mood-search" data-q="${esc(c.q)}">${esc(c.title)}</button>`).join('')}
        <button class="chip" data-act="tab" data-tab="library">${icon('heart', 'sm')} Liked</button>
      </div>

      ${
        heroItem
          ? `<div class="spotlight" data-act="${hero.tracks ? 'play-hero' : 'open-coll'}" ${
              hero.tracks
                ? `data-track="${esc(heroItem.id)}"`
                : `data-coll="${esc(encodeURIComponent(JSON.stringify({ id: heroItem.id, kind: heroItem.kind, source: heroItem.source, title: heroItem.title })))}"`
            }>
              ${imgUrl(heroItem.art) ? `<img class="bg" src="${esc(imgUrl(heroItem.art))}" alt="">` : ''}
              <div>
                <div class="eyebrow">${esc(hero.title)}</div>
                <h3>${esc(heroItem.title)}</h3>
                <p>${esc(heroItem.artist || heroItem.subtitle || 'Picked for you')}</p>
                <div class="row">
                  <button class="btn primary" data-act="${hero.tracks ? 'play-hero' : 'open-coll'}" ${
                    hero.tracks ? `data-track="${esc(heroItem.id)}"` : `data-coll="${esc(encodeURIComponent(JSON.stringify({ id: heroItem.id, kind: heroItem.kind, source: heroItem.source, title: heroItem.title })))}"`
                  }>${icon('play')} Play</button>
                  ${hero.tracks ? `<button class="btn ghost" style="color:#fff;border-color:rgba(255,255,255,.3)" data-act="shuffle-list" data-list="${ListReg.add(hero.tracks)}">Shuffle</button>` : ''}
                </div>
              </div>
            </div>`
          : ''
      }

      ${rest.map(shelfHTML).join('')}

      <section class="section">
        <div class="section-head"><h2>Start something</h2></div>
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr))">
          ${CURATED.moods
            .map(
              (m) => `<div class="tile" style="background:${m.color}" data-act="mood-search" data-q="${esc(m.q)}"><span>${esc(m.title)}</span></div>`
            )
            .join('')}
        </div>
      </section>
    </div>`;
}

/* --------------------------------------------------------------- explore */

function screenExplore() {
  if (!View.exploreData && View.exploreState === 'idle') {
    View.exploreState = 'loading';
    Feed.explore()
      .then((d) => {
        View.exploreData = d;
        View.exploreState = 'done';
        render();
      })
      .catch(() => {
        View.exploreState = 'error';
        render();
      });
  }
  const d = View.exploreData;
  return `
    <div class="page">
      ${bridgeBannerIfDown()}
      <div class="section">
        <div class="section-head"><h2>Moods & genres</h2></div>
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr))">
          ${CURATED.moods
            .map(
              (m) => `<div class="tile" style="background:${m.color}" data-act="mood-search" data-q="${esc(m.q)}"><span>${esc(m.title)}</span></div>`
            )
            .join('')}
        </div>
      </div>
      ${!d && View.exploreState === 'loading' ? skeletonShelf(6) : ''}
      ${d && d.newReleases.length ? shelfHTML({ title: 'New releases', tracks: d.newReleases, kind: 'tracks' }) : ''}
      ${
        d && d.stations.length
          ? `<section class="section">
              <div class="section-head"><h2>Live radio</h2><button class="more" data-act="tab" data-tab="library">Library</button></div>
              <div class="grid">
                ${d.stations
                  .map(
                    (s) => `<div class="card" data-act="card-play" data-track="${esc(s.id)}">
                      <div class="art">
                        ${s.art ? `<img src="${esc(imgUrl(s.art))}" alt="">` : `<div style="display:grid;place-items:center;height:100%;color:var(--text-3)">${icon('radio', 'lg')}</div>`}
                        <span class="badge-kind">Live</span>
                        <button class="play" data-act="card-play">${icon('play')}</button>
                      </div>
                      <div class="title">${esc(s.title)}</div>
                      <div class="meta">${esc(s.artist || '')}</div>
                    </div>`
                  )
                  .join('')}
              </div>
            </section>`
          : ''
      }
      ${!d && View.exploreState === 'error' ? emptyHTML('explore', 'Nothing to explore yet', 'Start the bridge to browse catalogues.') : ''}
    </div>`;
}

/* ---------------------------------------------------------------- search */

function screenSearch() {
  const q = State.ui.searchQuery;
  return `
    <div class="page">
      <div class="searchbox" style="margin:8px 0 14px">
        ${icon('search')}
        <input id="search-input" placeholder="Songs, artists, albums…" value="${esc(q)}" autocomplete="off" spellcheck="false">
        ${q ? `<button class="ibtn sm" data-act="search-clear">${icon('x')}</button>` : ''}
        <button class="ibtn sm" data-act="identify" title="What's playing">${icon('mic')}</button>
      </div>
      <div id="search-results">${searchResultsHTML()}</div>
    </div>`;
}

function searchResultsHTML() {
  const q = State.ui.searchQuery.trim();
  if (!q) {
    const recent = State.lib.history.slice(0, 8);
    return `
      ${bridgeBannerIfDown()}
      <div class="section">
        <div class="section-head"><h2>Recent searches</h2></div>
        <div class="chips">${(LS.get('upze.searches.v1', []) || [])
          .slice(0, 8)
          .map((s) => `<button class="chip" data-act="search-term" data-q="${esc(s)}">${icon('clock', 'sm')} ${esc(s)}</button>`)
          .join('')}</div>
        ${!(LS.get('upze.searches.v1', []) || []).length ? '<p class="small muted">Search JioSaavn and YouTube Music at once. Results are merged and de-duplicated.</p>' : ''}
      </div>
      ${recent.length ? `<div class="section"><div class="section-head"><h2>Recently played</h2></div>${trackListHTML(recent)}</div>` : ''}`;
  }
  const res = View.searchData;
  if (!res) return skeletonShelf(6);
  const songs = res.tracks || [];
  const items = res.items || [];
  const albums = items.filter((i) => i.kind === 'album' || i.kind === 'playlist');
  const artists = items.filter((i) => i.kind === 'artist');
  const failed = (res.results || []).filter((r) => !r.ok);
  return `
    ${failed.length ? `<p class="small muted" style="margin:0 0 10px">${failed.map((f) => `${esc(sourceLabel(f.id))}: ${esc(f.error || 'failed')}`).join(' · ')}</p>` : ''}
    ${!songs.length && !items.length ? emptyHTML('search', 'No results', 'Try a different spelling or another artist.') : ''}
    ${songs.length ? `<div class="section"><div class="section-head"><h2>Songs</h2><span class="more">${songs.length}</span></div>${trackListHTML(songs.slice(0, 30))}</div>` : ''}
    ${artists.length ? `<div class="section"><div class="section-head"><h2>Artists</h2></div><div class="shelf">${artists.slice(0, 10).map((a) => cardHTML(a)).join('')}</div></div>` : ''}
    ${albums.length ? `<div class="section"><div class="section-head"><h2>Albums & playlists</h2></div><div class="shelf">${albums.slice(0, 16).map((a) => cardHTML(a)).join('')}</div></div>` : ''}`;
}

async function runSearch(q) {
  const token = ++View.searchToken;
  State.ui.searchQuery = q;
  if (!q.trim()) {
    View.searchData = null;
    const box = $('#search-results');
    if (box) box.innerHTML = searchResultsHTML();
    return;
  }
  View.searchData = null;
  const box = $('#search-results');
  if (box) box.innerHTML = skeletonShelf(4);
  try {
    const res = await Router.searchAll(q);
    if (token !== View.searchToken) return;
    View.searchData = res;
    const searches = LS.get('upze.searches.v1', []) || [];
    const next = [q, ...searches.filter((s) => s.toLowerCase() !== q.toLowerCase())].slice(0, 12);
    LS.set('upze.searches.v1', next);
  } catch (e) {
    if (token !== View.searchToken) return;
    View.searchData = { tracks: [], items: [], results: [{ id: 'bridge', ok: false, error: String(e.message || e) }] };
  }
  const box2 = $('#search-results');
  if (box2) box2.innerHTML = searchResultsHTML();
}

/* --------------------------------------------------------------- library */

function screenLibrary() {
  const lib = State.lib;
  const playlists = lib.playlists;
  const liked = lib.liked;
  const downloads = lib.downloads;
  const local = lib.local;
  const history = lib.history;
  const queues = State.queues.list;

  const quick = [
    { act: 'route', route: { name: 'liked' }, icon: 'heart', label: 'Liked songs', sub: `${liked.length} songs`, color: '#8a4a5a' },
    { act: 'route', route: { name: 'history' }, icon: 'clock', label: 'History', sub: `${history.length} played`, color: '#4a5a8a' },
    { act: 'route', route: { name: 'downloads' }, icon: 'download', label: 'Downloads', sub: `${downloads.length} offline`, color: '#4a7a5a' },
    { act: 'route', route: { name: 'local' }, icon: 'folder', label: 'On this device', sub: `${local.length} files`, color: '#7a6a3a' },
    { act: 'route', route: { name: 'stats' }, icon: 'activity', label: 'Your stats', sub: 'Most played', color: '#5a4a7a' },
    { act: 'route', route: { name: 'queues' }, icon: 'queue', label: 'Queues', sub: `${queues.length} saved`, color: '#3a6a6a' },
  ];

  return `
    <div class="page">
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-top:8px">
        ${quick
          .map(
            (q) => `<div class="card" data-act="${q.act}" data-route="${esc(encodeURIComponent(JSON.stringify(q.route)))}">
              <div class="art" style="background:${q.color};display:grid;place-items:center;color:#fff">
                ${icon(q.icon, 'lg')}
              </div>
              <div class="title">${esc(q.label)}</div>
              <div class="meta">${esc(q.sub)}</div>
            </div>`
          )
          .join('')}
      </div>

      <section class="section">
        <div class="section-head"><h2>Playlists</h2><button class="more" data-act="new-playlist">${icon('plus', 'sm')} New</button></div>
        ${
          playlists.length
            ? `<div class="shelf">${playlists
                .map(
                  (p) => `<div class="card" data-act="open-playlist" data-id="${esc(p.id)}">
                    <div class="art">
                      ${p.tracks[0] && p.tracks[0].art ? `<img src="${esc(imgUrl(p.tracks[0].art))}" alt="">` : `<div style="display:grid;place-items:center;height:100%;color:var(--text-3)">${icon('list-music', 'lg')}</div>`}
                      <button class="play" data-act="play-playlist" data-id="${esc(p.id)}">${icon('play')}</button>
                    </div>
                    <div class="title">${esc(p.name)}</div>
                    <div class="meta">${p.tracks.length} songs</div>
                  </div>`
                )
                .join('')}</div>`
            : `<p class="small muted">No playlists yet. Create one, or save the current queue.</p>`
        }
      </section>

      ${
        liked.length
          ? `<section class="section">
              <div class="section-head"><h2>Liked songs</h2><button class="more" data-act="route" data-route="${esc(encodeURIComponent(JSON.stringify({ name: 'liked' })))}">See all</button></div>
              ${trackListHTML(liked.slice(0, 6))}
            </section>`
          : ''
      }

      ${
        local.length
          ? `<section class="section">
              <div class="section-head"><h2>On this device</h2><button class="more" data-act="route" data-route="${esc(encodeURIComponent(JSON.stringify({ name: 'local' })))}">See all</button></div>
              ${trackListHTML(local.slice(0, 5))}
            </section>`
          : ''
      }
    </div>`;
}

/* ---------------------------------------------------------- collections */

function screenCollection(route) {
  const key = route.source + ':' + route.id + ':' + route.kind;
  if (!View.collData || View.collKey !== key) {
    if (!View.collLoading || View.collLoading !== key) {
      View.collLoading = key;
      View.collData = null;
      loadCollection(route, key);
    }
    return `<div class="page">${skeletonShelf(6)}<div class="stack" style="margin-top:20px">${Array.from({ length: 8 })
      .map(() => '<div class="skeleton" style="height:56px"></div>')
      .join('')}</div></div>`;
  }
  const d = View.collData;
  const tracks = d.tracks || [];
  const albums = d.albums || [];
  const listKey = ListReg.add(tracks);
  return `
    <div class="page">
      ${pageHead({
        art: d.collection.art || (tracks[0] && tracks[0].art),
        round: route.kind === 'artist',
        kind: (route.kind || 'collection').toUpperCase(),
        title: d.collection.title || route.title || 'Collection',
        meta: `${tracks.length} songs · ${fmtDur(durationSum(tracks))}${d.collection.subtitle ? ' · ' + esc(d.collection.subtitle) : ''}`,
        actions: `
          <button class="btn primary" data-act="play-list" data-list="${listKey}">${icon('play')} Play</button>
          <button class="btn ghost" data-act="shuffle-list" data-list="${listKey}">${icon('shuffle')} Shuffle</button>
          <button class="btn ghost" data-act="like-all" data-list="${listKey}">${icon('heart')} Like all</button>
          <button class="btn ghost" data-act="queue-list" data-list="${listKey}">${icon('queue')} Queue</button>`,
      })}
      ${trackListHTML(tracks, { showIndex: true })}
      ${
        albums.length
          ? `<section class="section"><div class="section-head"><h2>Appears on</h2></div><div class="shelf">${albums.map((a) => cardHTML(a)).join('')}</div></section>`
          : ''
      }
    </div>`;
}

async function loadCollection(route, key) {
  try {
    const src = SOURCES[route.source];
    if (!src || !src.collection) throw new Error('Unknown source');
    const native = String(route.id).replace(/^[a-z]+:/, '');
    const d = await src.collection(native);
    if (View.collLoading !== key) return;
    View.collData = d;
    View.collKey = key;
  } catch (e) {
    if (View.collLoading !== key) return;
    View.collData = { collection: { title: route.title || 'Unavailable', subtitle: String(e.message || e) }, tracks: [], albums: [] };
    View.collKey = key;
  }
  render();
}

/* ------------------------------------------------------------- liked etc */

function screenLiked() {
  const tracks = State.lib.liked;
  if (!tracks.length)
    return `<div class="page">${emptyHTML('heart', 'No liked songs yet', 'Tap the heart on any song and it lands here.', `<button class="btn primary" data-act="tab" data-tab="home">Find music</button>`)}</div>`;
  const listKey = ListReg.add(tracks);
  return `<div class="page">
    ${pageHead({
      art: tracks[0].art,
      kind: 'PLAYLIST',
      title: 'Liked songs',
      meta: `${tracks.length} songs · ${fmtDur(durationSum(tracks))}`,
      actions: `<button class="btn primary" data-act="play-list" data-list="${listKey}">${icon('play')} Play</button>
                <button class="btn ghost" data-act="shuffle-list" data-list="${listKey}">${icon('shuffle')} Shuffle</button>
                <button class="btn ghost" data-act="download-list" data-list="${listKey}">${icon('download')} Download all</button>`,
    })}
    ${trackListHTML(tracks, { showIndex: true })}
  </div>`;
}

function screenHistory() {
  const tracks = State.lib.history;
  if (!tracks.length) return `<div class="page">${emptyHTML('clock', 'Nothing played yet', 'Your listening history shows up here.')}</div>`;
  const listKey = ListReg.add(tracks);
  return `<div class="page">
    ${pageHead({
      kind: 'HISTORY',
      title: 'Recently played',
      meta: `${tracks.length} songs`,
      actions: `<button class="btn primary" data-act="play-list" data-list="${listKey}">${icon('play')} Play</button>
                <button class="btn ghost" data-act="clear-history">${icon('trash')} Clear</button>`,
    })}
    ${trackListHTML(tracks)}
  </div>`;
}

function screenDownloads() {
  const tracks = State.lib.downloads;
  return `<div class="page">
    ${pageHead({
      kind: 'OFFLINE',
      title: 'Downloads',
      meta: `${tracks.length} songs${tracks.length ? ' · ' + (tracks.reduce((a, t) => a + (t.bytes || 0), 0) / 1048576).toFixed(1) + ' MB' : ''}`,
      actions: tracks.length ? `<button class="btn primary" data-act="play-list" data-list="${ListReg.add(tracks)}">${icon('play')} Play</button>` : '',
    })}
    ${tracks.length ? trackListHTML(tracks) : emptyHTML('download', 'No downloads', 'Downloaded songs are stored in this browser and play without the bridge.')}
    <p class="small muted" style="margin-top:16px">Downloads are kept in IndexedDB. Clearing site data removes them.</p>
  </div>`;
}

function screenLocal() {
  const tracks = State.lib.local;
  return `<div class="page">
    ${pageHead({
      kind: 'ON THIS DEVICE',
      title: 'Your files',
      meta: `${tracks.length} files`,
      actions: `<button class="btn primary" data-act="pick-files">${icon('folder')} Add files</button>
                ${tracks.length ? `<button class="btn ghost" data-act="play-list" data-list="${ListReg.add(tracks)}">${icon('play')} Play</button>` : ''}`,
    })}
    ${tracks.length ? trackListHTML(tracks) : emptyHTML('folder', 'No local files', 'Pick FLAC, MP3, M4A, WAV or OGG files from this device. They never leave your browser.')}
    <div class="banner" style="margin-top:18px">${icon('info')}<div>Local files are read directly by the browser. Album art and tags are parsed from the file; nothing is uploaded.</div></div>
  </div>`;
}

function screenPlaylist(route) {
  const p = Lib.playlist(route.id);
  if (!p) return `<div class="page">${emptyHTML('list-music', 'Playlist not found', 'It may have been deleted.')}</div>`;
  const listKey = ListReg.add(p.tracks);
  return `<div class="page">
    ${pageHead({
      art: p.tracks[0] && p.tracks[0].art,
      kind: 'PLAYLIST',
      title: p.name,
      meta: `${p.tracks.length} songs · ${fmtDur(durationSum(p.tracks))}`,
      actions: `<button class="btn primary" data-act="play-list" data-list="${listKey}">${icon('play')} Play</button>
                <button class="btn ghost" data-act="shuffle-list" data-list="${listKey}">${icon('shuffle')} Shuffle</button>
                <button class="btn ghost" data-act="rename-playlist" data-id="${esc(p.id)}">${icon('sliders')} Rename</button>
                <button class="btn ghost danger" data-act="delete-playlist" data-id="${esc(p.id)}">${icon('trash')} Delete</button>`,
    })}
    ${p.tracks.length ? trackListHTML(p.tracks, { showIndex: true }) : emptyHTML('plus', 'Empty playlist', 'Use the ⋯ menu on any song to add it here.')}
  </div>`;
}

function screenQueues() {
  return `<div class="page">
    ${pageHead({ kind: 'QUEUES', title: 'Your queues', meta: `${State.queues.list.length} queues`, actions: `<button class="btn primary" data-act="new-queue">${icon('plus')} New queue</button>` })}
    <div class="set-card">
      ${State.queues.list
        .map(
          (q) => `<div class="set-row" data-act="switch-queue" data-id="${esc(q.id)}">
            <span class="icon">${icon(q.id === State.queues.active ? 'play' : 'queue')}</span>
            <div class="t"><b>${esc(q.name)}</b><small>${q.tracks.length} songs · ${q.shuffle ? 'shuffle' : 'in order'} · repeat ${q.repeat}</small></div>
            ${q.id === State.queues.active ? '<span class="val">Active</span>' : ''}
            <button class="ibtn sm" data-act="rename-queue" data-id="${esc(q.id)}">${icon('sliders')}</button>
            ${State.queues.list.length > 1 ? `<button class="ibtn sm" data-act="delete-queue" data-id="${esc(q.id)}">${icon('trash')}</button>` : ''}
          </div>`
        )
        .join('')}
    </div>
  </div>`;
}

function screenStats() {
  const plays = State.stats.plays || {};
  const entries = Object.entries(plays).sort((a, b) => b[1] - a[1]);
  const all = [...State.lib.history, ...State.lib.liked, ...State.lib.downloads];
  const findTrack = (id) => all.find((t) => t.id === id) || State.queues.list.flatMap((q) => q.tracks).find((t) => t.id === id);
  const top = entries.slice(0, 10).map(([id, n]) => ({ track: findTrack(id), n })).filter((x) => x.track);
  const artists = {};
  for (const { track, n } of top) {
    const a = track.artist || 'Unknown';
    artists[a] = (artists[a] || 0) + n;
  }
  const artistRows = Object.entries(artists).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = artistRows.length ? artistRows[0][1] : 1;
  const totalPlays = entries.reduce((a, [, n]) => a + n, 0);
  const since = State.stats.since ? new Date(State.stats.since) : new Date();
  return `<div class="page">
    ${pageHead({ kind: 'YOUR STATS', title: 'Listening', meta: `Since ${since.toLocaleDateString()}` })}
    <div class="stat-grid">
      <div class="stat"><b>${totalPlays}</b><small>Songs played</small></div>
      <div class="stat"><b>${State.lib.liked.length}</b><small>Liked</small></div>
      <div class="stat"><b>${Object.keys(artists).length}</b><small>Artists</small></div>
      <div class="stat"><b>${State.lib.downloads.length}</b><small>Downloaded</small></div>
    </div>
    ${artistRows.length ? `<div class="section"><div class="section-head"><h2>Top artists</h2></div>
      <div class="set-card pad">${artistRows
        .map(
          ([a, n]) => `<div class="bar-row"><span style="width:34%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a)}</span><span class="b"><i style="width:${(n / max) * 100}%"></i></span><span class="muted">${n}</span></div>`
        )
        .join('')}</div></div>` : ''}
    ${top.length ? `<div class="section"><div class="section-head"><h2>Most played</h2></div>${trackListHTML(top.map((x) => x.track), { showIndex: true })}</div>` : emptyHTML('activity', 'No plays recorded yet', 'Play a few songs and your stats build up here.')}
  </div>`;
}
