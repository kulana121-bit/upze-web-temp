/* ==========================================================================
   UpZe web — shared view components
   ========================================================================== */

const ListReg = {
  map: new Map(),
  order: [],
  add(tracks) {
    const key = uid('L');
    this.map.set(key, tracks);
    this.order.push(key);
    while (this.order.length > 60) {
      const old = this.order.shift();
      this.map.delete(old);
    }
    return key;
  },
  get(key) {
    return this.map.get(key) || [];
  },
};

function isCurrent(track) {
  const c = Player.current();
  return Boolean(c && track && c.id === track.id);
}

function playingNow(track) {
  return isCurrent(track) && !Engine.paused;
}

/* ---------------------------------------------------------------- cards */

function cardHTML(item, opts = {}) {
  if (!item) return '';
  const isTrack = item.kind === 'track' || (!item.kind && item.durationMs !== undefined && !item.items);
  const art = imgUrl(item.art);
  const title = item.title || item.name || 'Untitled';
  const sub = isTrack ? item.artist || sourceLabel(item.source) : item.subtitle || sourceLabel(item.source);
  const round = item.kind === 'artist';
  const playing = isTrack && isCurrent(item);
  const badge = item.kind === 'album' ? 'Album' : item.kind === 'playlist' ? 'Playlist' : item.kind === 'artist' ? 'Artist' : '';
  return `
    <div class="card ${round ? 'round' : ''} ${playing ? 'playing' : ''}"
         ${isTrack ? `data-track="${esc(item.id)}" data-act="card-play"` : `data-act="open-coll" data-coll="${esc(encodeURIComponent(JSON.stringify({ id: item.id, kind: item.kind, source: item.source, title: item.title })))}"`}>
      <div class="art">
        ${art ? `<img src="${esc(art)}" alt="" loading="lazy" decoding="async">` : `<div style="display:grid;place-items:center;height:100%;color:var(--text-3)">${icon(item.kind === 'artist' ? 'user' : 'music-note', 'lg')}</div>`}
        ${badge ? `<span class="badge-kind">${badge}</span>` : ''}
        <button class="play" data-act="${isTrack ? 'card-play' : 'open-coll'}" title="Play">${icon(playing ? 'pause' : 'play')}</button>
      </div>
      <div class="title">${esc(title)}</div>
      <div class="meta">${esc(sub || '')}</div>
    </div>`;
}

/* ----------------------------------------------------------------- rows */

function trackRow(t, i, opts = {}) {
  const cur = isCurrent(t);
  const nowPlaying = cur && !Engine.paused;
  const art = imgUrl(t.art);
  const listKey = opts.listKey || '';
  return `
    <div class="row ${cur ? 'active' : ''} ${cur && !nowPlaying ? 'paused' : ''}"
         data-track="${esc(t.id)}" data-idx="${i}" data-list="${esc(listKey)}" data-act="row-play" data-ctx="track">
      ${opts.showIndex ? `<div class="idx">${cur ? `<span class="eq"><i></i><i></i><i></i></span>` : i + 1}</div>` : ''}
      ${opts.showArt ? (art ? `<img class="r-art" src="${esc(art)}" alt="" loading="lazy">` : `<div class="r-art" style="display:grid;place-items:center;color:var(--text-3)">${icon('music-note', 'sm')}</div>`) : ''}
      <div class="r-main">
        <div class="r-title">${esc(t.title || 'Unknown')}${t.explicit && State.settings.explicit ? ' <span class="small muted">E</span>' : ''}</div>
        <div class="r-sub">${esc(t.artist || sourceLabel(t.source))}${t.album ? ' · ' + esc(t.album) : ''}</div>
      </div>
      <div class="r-dur">${t.stream ? 'LIVE' : fmtTime(t.durationMs)}</div>
      <div class="r-actions">
        <button class="ibtn sm" data-act="row-menu" data-idx="${i}" data-list="${esc(listKey)}" title="More">${icon('more')}</button>
      </div>
    </div>`;
}

function queueHTML(inPane) {
  const q = Player.q();
  if (!q.tracks.length) {
    return emptyHTML('queue', 'The queue is empty', 'Play something and it will show up here.');
  }
  return `
    <div class="rowflex" style="padding:6px 8px 10px;gap:8px">
      <div class="small muted" style="flex:1">${q.tracks.length} songs · ${fmtDur(durationSum(q.tracks))}</div>
      <button class="btn sm ghost" data-act="queue-save">${icon('plus')} Save</button>
      <button class="btn sm ghost" data-act="queue-clear">${icon('trash')} Clear</button>
    </div>
    <div class="rows" id="queue-list">
      ${q.tracks
        .map(
          (t, i) => `
        <div class="qrow ${i === q.index ? 'cur' : ''}" draggable="true" data-qi="${i}" data-track="${esc(t.id)}" data-act="queue-play">
          <span class="idx" style="width:18px">${i === q.index ? `<span class="eq"><i></i><i></i><i></i></span>` : i + 1}</span>
          ${imgUrl(t.art) ? `<img class="r-art" style="width:40px;height:40px" src="${esc(imgUrl(t.art))}" alt="">` : ''}
          <div class="r-main">
            <div class="r-title">${esc(t.title)}</div>
            <div class="r-sub">${esc(t.artist || '')}</div>
          </div>
          <div class="r-dur">${t.stream ? 'LIVE' : fmtTime(t.durationMs)}</div>
          <button class="ibtn sm" data-act="queue-remove" data-qi="${i}" title="Remove">${icon('x')}</button>
        </div>`
        )
        .join('')}
    </div>
    ${inPane ? '' : '<div class="pad"></div>'}`;
}

/* ---------------------------------------------------------------- misc */

function emptyHTML(ic, title, body, action = '') {
  return `<div class="empty">${icon(ic)}<b>${esc(title)}</b><p>${esc(body || '')}</p>${action}</div>`;
}

function skeletonShelf(n = 6) {
  return `<div class="shelf">${Array.from({ length: n })
    .map(() => `<div class="sk-card"><div class="art skeleton"></div><div class="line skeleton"></div><div class="line short skeleton"></div></div>`)
    .join('')}</div>`;
}

function shelfHTML(shelf) {
  const items = shelf.kind === 'items' ? shelf.items : shelf.tracks;
  if (!items || !items.length) return '';
  const listKey = shelf.kind === 'items' ? '' : ListReg.add(shelf.tracks);
  const cards = shelf.kind === 'items'
    ? items.map((it) => cardHTML(it)).join('')
    : items.map((t) => cardHTML({ ...t, kind: 'track' })).join('');
  return `
    <section class="section">
      <div class="section-head">
        <h2>${esc(shelf.title)}</h2>
        ${shelf.kind === 'tracks' ? `<button class="more" data-act="play-shelf" data-list="${listKey}">Play all</button>` : ''}
      </div>
      <div class="shelf">${cards}</div>
    </section>`;
}

function trackListHTML(tracks, opts = {}) {
  if (!tracks.length) return '';
  const listKey = ListReg.add(tracks);
  return `<div class="rows">${tracks
    .map((t, i) => trackRow(t, i, { showArt: true, listKey, showIndex: opts.showIndex }))
    .join('')}</div>`;
}

function pageHead({ art, round, kind, title, meta, actions, extra = '' }) {
  return `
    <div class="page-head">
      ${art ? `<img class="cover ${round ? 'round' : ''}" src="${esc(imgUrl(art))}" alt="">` : ''}
      <div class="info">
        ${kind ? `<div class="kind">${esc(kind)}</div>` : ''}
        <h2>${esc(title)}</h2>
        <div class="meta">${meta || ''}</div>
        <div class="actions">${actions || ''}</div>
      </div>
      ${extra}
    </div>`;
}

function bannerOffline() {
  return `
    <div class="banner">
      ${icon('wifi-off')}
      <div>
        <b>The catalogue is not answering.</b> Public API servers go down and move around.
        <div class="small muted" style="margin-top:6px">Open Settings › Sources to test the servers and swap in a working one. Your library, playlists and local files keep working meanwhile.</div>
        <div class="rowflex" style="margin-top:8px"><button class="btn sm ghost" data-act="open-sources">${icon('refresh')} Check servers</button></div>
      </div>
    </div>`;
}

function tabsBar(active) {
  return `<div class="chips" style="margin-bottom:12px">${['all', 'songs', 'albums', 'artists']
    .map((k) => `<button class="chip ${active === k ? 'active' : ''}" data-act="browse-kind" data-kind="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`)
    .join('')}</div>`;
}
