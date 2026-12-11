/* ==========================================================================
   UpZe web — player UI: full sheet, mini bar, orb dock, panes, lyrics
   ========================================================================== */

const Lyrics = {
  cache: new Map(),
  current: null,
  lines: [],
  plain: '',
  source: null,
  loading: false,
  trackId: null,

  async load(track) {
    if (!track) return;
    if (this.cache.has(track.id)) {
      this.apply(this.cache.get(track.id));
      return;
    }
    if (this.loading && this.trackId === track.id) return;
    this.trackId = track.id;
    this.loading = true;
    this.plain = '';
    this.lines = [];
    this.source = null;
    PlayerUI.renderPane();
    try {
      const data = await Lyrics.fetchFromLrclib(track);
      this.cache.set(track.id, data);
      if (this.trackId === track.id) this.apply(data);
    } catch {
      this.loading = false;
      this.cache.set(track.id, { synced: '', plain: '', source: null });
      PlayerUI.renderPane();
    }
  },

  /** LRCLIB is a public, CORS-open lyrics database. */
  async fetchFromLrclib(track) {
    const clean = (v) => String(v || '').replace(/\s*[\(\[].*?[\)\]]\s*/g, ' ').replace(/\s+-\s+.*$/, '').trim();
    const empty = { synced: '', plain: '', source: null };
    const title = clean(track.title);
    const artist = clean(track.artist);
    if (!title) return empty;
    const attempt = async (base, useGet) => {
      const u = new URL(base + (useGet ? '/api/get' : '/api/search'));
      if (useGet) {
        u.searchParams.set('track_name', title);
        u.searchParams.set('artist_name', artist);
        if (track.album) u.searchParams.set('album_name', clean(track.album));
        if (track.durationMs) u.searchParams.set('duration', String(Math.round(track.durationMs / 1000)));
      } else {
        u.searchParams.set('q', `${title} ${artist}`.trim());
      }
      const r = await fetch(u.toString(), { headers: { Accept: 'application/json' } });
      if (!r.ok) return null;
      const d = await r.json();
      const hit = useGet ? d : Array.isArray(d) ? d.find((x) => x.syncedLyrics || x.plainLyrics) : null;
      if (!hit || (!hit.syncedLyrics && !hit.plainLyrics)) return null;
      return { synced: hit.syncedLyrics || '', plain: hit.plainLyrics || '', source: 'LRCLIB' };
    };
    try {
      return (await attempt('https://lrclib.net', true)) || (await attempt('https://lrclib.net', false)) || empty;
    } catch {
      return empty;
    }
  },

  apply(data) {
    this.loading = false;
    this.source = data.source || null;
    this.plain = data.plain || '';
    this.lines = parseLrc(data.synced || '');
    if (!this.lines.length && this.plain) {
      this.lines = [];
    }
    PlayerUI.renderPane();
  },

  lineAt(ms) {
    if (!this.lines.length) return -1;
    let lo = 0;
    let hi = this.lines.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.lines[mid].t <= ms) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found;
  },
};

function parseLrc(text) {
  const out = [];
  const re = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const raw of String(text).split(/\r?\n/)) {
    const stamps = [];
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(raw))) {
      const min = Number(m[1]);
      const sec = Number(m[2]);
      const frac = m[3] ? Number(m[3].padEnd(3, '0')) : 0;
      stamps.push(min * 60000 + sec * 1000 + frac);
    }
    if (!stamps.length) continue;
    const body = raw.replace(re, '').trim();
    if (!body) continue;
    for (const t of stamps) out.push({ t, text: body });
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

/* ------------------------------------------------------------------ aura */

const Aura = {
  cache: new Map(),
  async compute(url) {
    if (!url) return null;
    if (this.cache.has(url)) return this.cache.get(url);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = imgUrl(url);
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
        setTimeout(rej, 6000);
      });
      const c = document.createElement('canvas');
      c.width = 24;
      c.height = 24;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data;
      let r = 0;
      let gr = 0;
      let b = 0;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        if (lum < 18 || lum > 242) continue;
        r += d[i];
        gr += d[i + 1];
        b += d[i + 2];
        n++;
      }
      if (!n) return null;
      const out = `rgb(${Math.round(r / n)}, ${Math.round(gr / n)}, ${Math.round(b / n)})`;
      this.cache.set(url, out);
      return out;
    } catch {
      return null;
    }
  },
};

/* -------------------------------------------------------------- player UI */

const PlayerUI = {
  open: false,
  pane: 'cover',
  mounted: false,
  dragging: false,
  buffering: false,

  mount() {
    if (this.mounted) return;
    this.mounted = true;
    const root = document.createElement('div');
    root.id = 'player-root';
    root.innerHTML = `
      <div class="player paused" id="player">
        <div class="aura" id="p-aura"></div>
        <div class="shell">
          <div class="player-head">
            <button class="ibtn" data-act="player-close" title="Close">${icon('chevron-down')}</button>
            <div class="grow" id="p-context">Playing</div>
            <button class="ibtn" data-act="player-menu" title="More">${icon('more')}</button>
          </div>
          <div class="cover-wrap">
            <img class="cover" id="p-cover" alt="">
          </div>
          <div class="side">
            <div class="track-line">
              <div class="t-main">
                <h2 id="p-title">Nothing playing</h2>
                <div class="artist" id="p-artist" data-act="goto-artist"></div>
              </div>
              <button class="ibtn" id="p-like" data-act="like-current">${icon('heart')}</button>
            </div>
            <div class="seek" id="p-seek">
              <div class="bar" id="p-bar"><div class="fill" id="p-fill"></div><div class="knob" id="p-knob"></div></div>
              <div class="times"><span id="p-cur">0:00</span><span id="p-dur">0:00</span></div>
            </div>
            <div class="controls">
              <button class="ibtn" id="p-shuffle" data-act="shuffle" title="Shuffle (S)">${icon('shuffle')}</button>
              <button class="ibtn" data-act="prev" title="Previous">${icon('prev')}</button>
              <button class="play-btn" id="p-play" data-act="toggle" title="Play/Pause (Space)">${icon('play')}</button>
              <button class="ibtn" data-act="next" title="Next">${icon('next')}</button>
              <button class="ibtn" id="p-repeat" data-act="repeat" title="Repeat (R)">${icon('repeat')}</button>
            </div>
            <div class="player-tools">
              <button class="ibtn" id="p-sleep" data-act="sleep-sheet" title="Sleep timer">${icon('timer')}</button>
              <button class="ibtn" id="p-speed" data-act="speed-sheet" title="Playback speed">${icon('gauge')}</button>
              <button class="ibtn" data-act="queue-sheet" title="Queue">${icon('queue')}</button>
              <button class="ibtn" id="p-eq" data-act="eq-sheet" title="Equaliser">${icon('sliders')}</button>
              <button class="ibtn" data-act="vol-sheet" title="Volume">${icon('volume')}</button>
            </div>
            <div class="panes" id="p-panes">
              <button data-act="pane" data-pane="cover" class="active">Cover</button>
              <button data-act="pane" data-pane="lyrics">Lyrics</button>
              <button data-act="pane" data-pane="queue">Up next</button>
              <button data-act="pane" data-pane="info">Info</button>
            </div>
            <div class="pane-body" id="p-pane-body"></div>
          </div>
        </div>
      </div>

      <div class="minibar" id="minibar">
        <img class="mb-art" id="mb-art" alt="" data-act="player-open">
        <div class="mb-main" data-act="player-open">
          <div class="mb-title" id="mb-title">Nothing playing</div>
          <div class="mb-sub" id="mb-sub"></div>
        </div>
        <div class="rowflex">
          <button class="ibtn" data-act="prev" title="Previous">${icon('prev')}</button>
          <button class="ibtn" id="mb-play" data-act="toggle" title="Play/Pause">${icon('play')}</button>
          <button class="ibtn" data-act="next" title="Next">${icon('next')}</button>
        </div>
        <div class="mb-progress">
          <span id="mb-cur">0:00</span>
          <div class="seek" id="mb-seek"><div class="bar" id="mb-bar"><div class="fill" id="mb-fill"></div><div class="knob"></div></div></div>
          <span id="mb-dur">0:00</span>
        </div>
        <div class="rowflex">
          <button class="ibtn" id="mb-like" data-act="like-current" title="Like">${icon('heart')}</button>
          <button class="ibtn" data-act="queue-sheet" title="Queue">${icon('queue')}</button>
          <button class="ibtn" data-act="vol-sheet" title="Volume">${icon('volume')}</button>
        </div>
      </div>
    `;
    document.body.appendChild(root);

    this.bindSeek($('#p-seek'), (ms) => Player.seek(ms));
    this.bindSeek($('#mb-seek'), (ms) => Player.seek(ms));

    $('#player').addEventListener('click', (e) => {
      if (e.target.id === 'player' || e.target.classList.contains('cover-wrap')) this.close();
    });
  },

  bindSeek(el, onSeek) {
    if (!el) return;
    const bar = $('.bar', el);
    const pct = (e) => {
      const r = bar.getBoundingClientRect();
      const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      return clamp(x / r.width, 0, 1);
    };
    const down = (e) => {
      this.dragging = true;
      el.classList.add('dragging');
      this.previewSeek(pct(e));
      const move = (ev) => this.previewSeek(pct(ev));
      const up = (ev) => {
        this.dragging = false;
        el.classList.remove('dragging');
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        const d = Engine.duration;
        if (d) onSeek(pct(ev) * d);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    };
    bar.addEventListener('pointerdown', down);
  },

  previewSeek(k) {
    const d = Engine.duration;
    $('#p-fill').style.width = k * 100 + '%';
    $('#p-knob').style.left = k * 100 + '%';
    $('#p-seek').style.setProperty('--pct', k * 100 + '%');
    $('#p-cur').textContent = fmtTime(k * d);
    $('#mb-fill').style.width = k * 100 + '%';
    $('#mb-cur').textContent = fmtTime(k * d);
  },

  show() {
    this.mount();
    this.open = true;
    $('#player').classList.add('open');
    this.render();
  },

  close() {
    this.open = false;
    $('#player').classList.remove('open');
  },

  setPlaying(playing) {
    const el = $('#p-play');
    if (!el) return;
    el.innerHTML = icon(playing ? 'pause' : 'play');
    const mb = $('#mb-play');
    if (mb) mb.innerHTML = icon(playing ? 'pause' : 'play');
    const p = $('#player');
    if (p) p.classList.toggle('paused', !playing);
    document.querySelectorAll('.row[data-track]').forEach((r) => {
      const cur = Player.current();
      r.classList.toggle('paused', !(cur && r.dataset.track === cur.id) || !playing);
    });
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  },

  setBuffering(on) {
    this.buffering = on;
    const orb = $('#orb');
    if (orb) orb.classList.toggle('loading', on);
  },

  onTick() {
    if (this.dragging) return;
    const d = Engine.duration;
    const c = Engine.currentTime;
    const k = d ? clamp(c / d, 0, 1) : 0;
    const fill = $('#p-fill');
    if (fill) {
      fill.style.width = k * 100 + '%';
      $('#p-knob').style.left = k * 100 + '%';
      $('#p-seek').style.setProperty('--pct', k * 100 + '%');
      $('#p-cur').textContent = fmtTime(c);
      $('#p-dur').textContent = fmtTime(d);
      $('#mb-fill').style.width = k * 100 + '%';
      $('#mb-cur').textContent = fmtTime(c);
      $('#mb-dur').textContent = fmtTime(d);
    }
    const ring = $('#orb-bar');
    if (ring) ring.style.strokeDashoffset = String(RING_C * (1 - k));
    this.syncLyrics(c);
    if (Math.floor(c / 1000) % 5 === 0) MediaSession.position();
  },

  onMeta() {
    this.onTick();
    Player.prefetchNext();
  },

  syncLyrics(ms) {
    if (this.pane !== 'lyrics' || !Lyrics.lines.length) return;
    const idx = Lyrics.lineAt(ms);
    const wrap = $('#p-pane-body .lyrics');
    if (!wrap) return;
    const prev = wrap.querySelector('.line.active');
    if (prev && prev.dataset.i === String(idx)) return;
    $$('.line', wrap).forEach((l) => {
      const i = Number(l.dataset.i);
      l.classList.toggle('active', i === idx);
      l.classList.toggle('past', i < idx);
    });
    const active = wrap.querySelector('.line.active');
    if (!active) return;
    const box = wrap.parentElement.getBoundingClientRect();
    const r = active.getBoundingClientRect();
    const delta = r.top + r.height / 2 - (box.top + box.height / 2);
    this._lyricTy = (this._lyricTy || 0) - delta;
    wrap.style.transform = `translateY(${this._lyricTy}px)`;
  },

  render() {
    if (!this.mounted) this.mount();
    const t = Player.current();
    const q = Player.q();
    const cover = $('#p-cover');
    const title = $('#p-title');
    const artist = $('#p-artist');
    const aura = $('#p-aura');

    if (t) {
      const src = imgUrl(t.art);
      cover.src = src || '';
      cover.style.visibility = src ? 'visible' : 'hidden';
      title.textContent = t.title || 'Unknown';
      artist.textContent = t.artist || sourceLabel(t.source);
      $('#p-context').textContent = t.source === 'radio' ? 'Live radio' : q.name || 'Playing';
      $('#p-like').innerHTML = icon(Lib.isLiked(t) ? 'heart-fill' : 'heart');
      $('#p-like').classList.toggle('on', Lib.isLiked(t));
      const mbArt = $('#mb-art');
      if (src) {
        mbArt.src = src;
        mbArt.style.visibility = 'visible';
      } else mbArt.style.visibility = 'hidden';
      $('#mb-title').textContent = t.title || 'Unknown';
      $('#mb-sub').textContent = t.artist || '';
      const mbl = $('#mb-like');
      if (mbl) mbl.innerHTML = icon(Lib.isLiked(t) ? 'heart-fill' : 'heart');
      if (t.art) {
        Aura.compute(t.art).then((col) => {
          if (col && aura) {
            aura.style.background = `radial-gradient(circle at 30% 20%, ${col}, transparent 60%), radial-gradient(circle at 70% 80%, ${col}, transparent 55%)`;
          }
        });
      } else if (aura) {
        aura.style.background = 'none';
      }
      Lyrics.load(t);
    } else {
      cover.style.visibility = 'hidden';
      title.textContent = 'Nothing playing';
      artist.textContent = '';
      $('#p-context').textContent = 'UpZe';
      if (aura) aura.style.background = 'none';
    }

    const sh = $('#p-shuffle');
    if (sh) sh.classList.toggle('on', Boolean(q.shuffle));
    const rp = $('#p-repeat');
    if (rp) {
      rp.innerHTML = icon(q.repeat === 'one' ? 'repeat-one' : 'repeat');
      rp.classList.toggle('on', q.repeat !== 'off');
    }
    this.setPlaying(!Engine.paused && Boolean(t));
    this.refreshTools();
    this.renderPane();
    this.renderOrb();
    this.onTick();
  },

  refreshTools() {
    const sleep = $('#p-sleep');
    if (sleep) {
      sleep.classList.toggle('on', Boolean(Engine.sleepAt));
      sleep.title = Engine.sleepAt ? `Sleep in ${Math.ceil((Engine.sleepAt - Date.now()) / 60000)} min` : 'Sleep timer';
    }
    const sp = $('#p-speed');
    if (sp) {
      sp.classList.toggle('on', Player.rate !== 1);
      sp.title = `Speed ${Player.rate}×`;
    }
    const eqb = $('#p-eq');
    if (eqb) {
      const live = State.settings.eq.enabled && Engine.mode === 'graph';
      eqb.classList.toggle('on', live);
      eqb.style.opacity = Engine.mode === 'direct' ? '0.45' : '1';
      eqb.title = Engine.mode === 'direct' ? 'This source blocks Web Audio, so the EQ cannot run' : 'Equaliser';
    }
  },

  setPane(p) {
    this.pane = p;
    const player = $('#player');
    if (player) player.dataset.pane = p;
    $$('#p-panes button').forEach((b) => b.classList.toggle('active', b.dataset.pane === p));
    this.renderPane();
  },

  renderPane() {
    const body = $('#p-pane-body');
    if (!body) return;
    this._lyricTy = 0;
    const player = $('#player');
    if (player) player.dataset.pane = this.pane;
    const t = Player.current();
    if (this.pane === 'cover') {
      body.innerHTML = '';
      return;
    }
    if (this.pane === 'lyrics') {
      if (Lyrics.loading) {
        body.innerHTML = `<div class="lyrics-empty">${icon('refresh')}<span>Looking for lyrics…</span></div>`;
        return;
      }
      if (Lyrics.lines.length) {
        body.innerHTML = `<div class="lyrics">${Lyrics.lines
          .map((l, i) => `<div class="line" data-i="${i}" data-act="lyric-seek" data-t="${l.t}">${esc(l.text)}</div>`)
          .join('')}</div>`;
        this.syncLyrics(Engine.currentTime);
        return;
      }
      if (Lyrics.plain) {
        body.innerHTML = `<div class="lyrics plain">${esc(Lyrics.plain)}</div>`;
        return;
      }
      body.innerHTML = `<div class="lyrics-empty">${icon('lyrics')}<span>No lyrics found for this song.</span><span class="small">Lyrics come from LRCLIB through the bridge.</span></div>`;
      return;
    }
    if (this.pane === 'queue') {
      body.innerHTML = queueHTML(true);
      return;
    }
    if (this.pane === 'info') {
      body.innerHTML = t ? this.creditsCard(t) : '';
    }
  },

  infoCard(t) {
    const q = Player.q();
    const res = Router.cache.get(t.id);
    return `
      <div class="pad" style="padding:6px 4px">
        <div class="rowflex wrap" style="gap:8px;margin-bottom:12px">
          <span class="chip">${icon('music-note')} ${esc(sourceLabel(t.source))}</span>
          <span class="chip">${Engine.mode === 'graph' ? 'EQ active' : 'Direct output'}</span>
          ${t.isrc ? `<span class="chip">ISRC ${esc(t.isrc)}</span>` : ''}
          ${t.durationMs ? `<span class="chip">${fmtTime(t.durationMs)}</span>` : ''}
        </div>
        <p class="small muted" style="margin:0 0 14px">${esc(t.album ? 'From ' + t.album : '')}</p>
        <div class="rowflex wrap" style="gap:8px">
          <button class="btn sm" data-act="like-current">${icon('heart')} Like</button>
          <button class="btn sm" data-act="add-queue-current">${icon('queue')} Add to queue</button>
          <button class="btn sm" data-act="download-current">${icon('download')} Download</button>
          <button class="btn sm" data-act="radio-current">${icon('radio')} Start radio</button>
        </div>
        <div class="settings-group">
          <h3>This queue</h3>
          <div class="set-card">
            <div class="set-row" style="cursor:default">
              <span class="icon">${icon('queue')}</span>
              <div class="t"><b>${esc(q.name)}</b><small>${q.tracks.length} songs · ${fmtDur(durationSum(q.tracks))}</small></div>
            </div>
          </div>
        </div>
      </div>`;
  },

  creditsCard(t) {
    const q = Player.q();
    const idx = q.index + 1;
    return `
      <div class="pad" style="padding:6px 4px">
        <div class="stat-grid" style="grid-template-columns:repeat(2,1fr)">
          <div class="stat"><b>${idx}/${q.tracks.length}</b><small>Queue position</small></div>
          <div class="stat"><b>${esc(sourceLabel(t.source))}</b><small>Source</small></div>
        </div>
        <div class="settings-group">
          <h3>Details</h3>
          <div class="set-card">
            <div class="set-row" style="cursor:default"><div class="t"><b>Title</b><small>${esc(t.title)}</small></div></div>
            <div class="set-row" style="cursor:default"><div class="t"><b>Artist</b><small>${esc(t.artist || '—')}</small></div></div>
            <div class="set-row" style="cursor:default"><div class="t"><b>Album</b><small>${esc(t.album || '—')}</small></div></div>
            <div class="set-row" style="cursor:default"><div class="t"><b>Duration</b><small>${fmtTime(t.durationMs)}</small></div></div>
            <div class="set-row" style="cursor:default"><div class="t"><b>Native id</b><small style="font-family:ui-monospace,monospace">${esc(t.nativeId || t.id)}</small></div></div>
          </div>
        </div>
        <p class="small muted">UpZe streams from public catalogues. Audio is transcoded by the source, never re-encoded here. The equaliser, preamp and limiter run locally in your browser.</p>
      </div>`;
  },

  renderOrb() {
    const orb = $('#orb');
    if (!orb) return;
    const t = Player.current();
    const img = $('#orb-img');
    const ph = $('#orb-ph');
    if (t && t.art) {
      img.src = imgUrl(t.art);
      img.style.display = 'block';
      if (ph) ph.style.display = 'none';
    } else {
      img.style.display = 'none';
      if (ph) ph.style.display = 'grid';
    }
    const badge = $('#orb-badge');
    if (badge) badge.innerHTML = icon(Engine.paused ? 'play' : 'pause');
    orb.classList.toggle('idle', !t);
  },
};
