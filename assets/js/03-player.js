/* ==========================================================================
   UpZe web — playback controller (queue, shuffle, repeat, failover, radio)
   Mirrors playback/Playback.kt: one active queue with its own index, shuffle
   and repeat; failover to another source when a stream dies; infinite play.
   ========================================================================== */

const Player = {
  rate: 1,
  loading: false,
  preloaded: null,
  errorStreak: 0,
  lastTrackKey: null,

  q() {
    return queue();
  },

  get tracks() {
    return this.q().tracks || [];
  },

  get index() {
    return this.q().index || 0;
  },

  current() {
    const t = this.tracks[this.index];
    return t || null;
  },

  get isPlaying() {
    return Engine.ready && !Engine.paused;
  },

  /* ------------------------------------------------------------- playing */

  async playList(tracks, startIndex = 0, opts = {}) {
    const list = tracks.filter(Boolean).map(stripTrack);
    if (!list.length) return;
    const q = this.q();
    q.tracks = list;
    q.index = clamp(startIndex, 0, list.length - 1);
    q.order = null;
    if (q.shuffle) this.rebuildShuffle();
    saveQueues();
    await this.loadCurrent(opts);
    if (!opts.silent) {
      render();
    }
  },

  async playTrack(track, opts = {}) {
    if (!track) return;
    const q = this.q();
    const i = q.tracks.findIndex((t) => t.id === track.id);
    if (i >= 0) {
      q.index = i;
      saveQueues();
      await this.loadCurrent(opts);
      render();
    } else {
      await this.playList([track], 0, opts);
    }
  },

  async playNext(track) {
    if (!track) return;
    const q = this.q();
    const at = Math.min(q.index + 1, q.tracks.length);
    q.tracks.splice(at, 0, stripTrack(track));
    if (q.order) q.order = null;
    saveQueues();
    toast('Playing next');
    if (!this.current()) await this.loadCurrent();
  },

  addToQueue(track, silent) {
    if (!track) return;
    const q = this.q();
    q.tracks.push(stripTrack(track));
    saveQueues();
    if (!silent) toast('Added to queue');
    if (!this.current()) this.loadCurrent();
  },

  removeFromQueue(index) {
    const q = this.q();
    if (index < 0 || index >= q.tracks.length) return;
    const wasCurrent = index === q.index;
    q.tracks.splice(index, 1);
    if (index < q.index) q.index--;
    if (q.index >= q.tracks.length) q.index = Math.max(0, q.tracks.length - 1);
    if (q.order) q.order = null;
    saveQueues();
    if (wasCurrent && q.tracks.length) this.loadCurrent();
    else if (!q.tracks.length) {
      Engine.pause();
      PlayerUI.render();
    }
    render();
  },

  moveInQueue(from, to) {
    const q = this.q();
    if (from === to || from < 0 || to < 0 || from >= q.tracks.length || to >= q.tracks.length) return;
    const [item] = q.tracks.splice(from, 1);
    q.tracks.splice(to, 0, item);
    if (q.index === from) q.index = to;
    else if (from < q.index && to >= q.index) q.index--;
    else if (from > q.index && to <= q.index) q.index++;
    if (q.order) q.order = null;
    saveQueues();
    render();
  },

  /* --------------------------------------------------------- load + fail */

  async loadCurrent(opts = {}) {
    const track = this.current();
    if (!track) return;
    this.loading = true;
    this.errorStreak = 0;
    PlayerUI.render();
    PlayerUI.setBuffering(true);

    try {
      const resolved = await Router.resolve(track);
      const useTrack = resolved.track || track;
      if (useTrack.id !== track.id) {
        // Failover matched a different release: keep the queue entry but remember the source.
        const q = this.q();
        q.tracks[q.index] = { ...stripTrack(useTrack), id: track.id, source: useTrack.source };
        saveQueues();
      }
      this.lastTrackKey = track.id;
      const cf = Number(State.settings.crossfadeSec) || 0;
      const cors = resolved.cors !== false;
      const useCrossfade = cf > 0 && Engine.ready && !Engine.paused && !opts.noCrossfade;
      const ok = useCrossfade
        ? await Engine.crossfadeTo(resolved.url, cf, { cors })
        : await Engine.load(resolved.url, { autoplay: true, cors });
      if (!ok) throw new Error('Tap play to start playback');
      this.loading = false;
      PlayerUI.setBuffering(false);
      PlayerUI.setPlaying(true);
      this.afterStart(track, resolved);
      this.prefetchNext();
    } catch (e) {
      this.loading = false;
      PlayerUI.setBuffering(false);
      PlayerUI.render();
      toast(String(e.message || e), 'err', 3200);
      PlayerUI.setPlaying(false);
    }
    PlayerUI.render();
    render();
  },

  afterStart(track, resolved) {
    Lib.addHistory(track);
    const s = State.stats;
    s.plays[track.id] = (s.plays[track.id] || 0) + 1;
    s.since = s.since || Date.now();
    const day = new Date().toISOString().slice(0, 10);
    s.days[day] = (s.days[day] || 0) + 1;
    if (track.artist) s.seconds[track.artist] = s.seconds[track.artist] || 0;
    saveStats();
    MediaSession.update(track);
    if (State.settings.autoplaySimilar) this.maybeExtend();
    void resolved;
  },

  onStreamError(el) {
    // An empty src or a track that just failed must not start a retry loop.
    if (!el || !el.src) return;
    const now = Date.now();
    if (this._lastErrorAt && now - this._lastErrorAt < 2500) return;
    this._lastErrorAt = now;
    if (this.errorStreak >= 1) {
      this.errorStreak = 0;
      toast('This stream keeps failing — try another source', 'err');
      PlayerUI.setPlaying(false);
      return;
    }
    this.errorStreak++;
    Router.cache.delete((this.current() || {}).id);
    setTimeout(() => {
      this.loadCurrent({ noCrossfade: true });
      this.errorStreak = 0;
    }, 500);
  },

  /* ------------------------------------------------------------- control */

  async toggle() {
    if (!this.current()) {
      const fallback = State.lib.liked.length ? State.lib.liked : State.lib.history;
      if (fallback.length) {
        await this.playList(fallback, 0);
        return;
      }
      toast('Nothing queued yet — pick a song');
      return;
    }
    if (!Engine.ready) {
      await this.loadCurrent();
      return;
    }
    if (Engine.paused) {
      await Engine.play();
      PlayerUI.setPlaying(true);
      MediaSession.play();
    } else {
      Engine.pause();
      PlayerUI.setPlaying(false);
      MediaSession.pause();
    }
    PlayerUI.render();
    render();
  },

  async next(auto = false) {
    const q = this.q();
    if (!q.tracks.length) return;
    if (auto && q.repeat === 'one') {
      Engine.seek(0);
      await Engine.play();
      return;
    }

    let nextIndex;
    if (q.shuffle && q.order && q.order.length) {
      const pos = q.order.indexOf(q.index);
      if (pos >= 0 && pos < q.order.length - 1) nextIndex = q.order[pos + 1];
      else if (q.repeat === 'all') {
        this.rebuildShuffle();
        nextIndex = q.order[0];
      } else nextIndex = -1;
    } else {
      nextIndex = q.index + 1;
      if (nextIndex >= q.tracks.length) {
        if (q.repeat === 'all' || (auto && State.settings.autoplaySimilar && q.tracks.length > 0)) nextIndex = 0;
        else {
          if (auto) {
            Engine.pause();
            PlayerUI.setPlaying(false);
            PlayerUI.render();
            render();
          }
          return;
        }
      }
    }
    if (nextIndex < 0) {
      Engine.pause();
      PlayerUI.setPlaying(false);
      PlayerUI.render();
      return;
    }

    // Gapless: the next track is already buffered on the idle element.
    const target = q.tracks[nextIndex];
    if (auto && this.preloaded && this.preloaded.id === target.id && State.settings.gapless && !Number(State.settings.crossfadeSec)) {
      const pre = this.preloaded;
      this.preloaded = null;
      Engine.active = 1 - Engine.active;
      q.index = nextIndex;
      saveQueues();
      this.afterStart(target, {});
      await Engine.play();
      PlayerUI.setPlaying(true);
      PlayerUI.render();
      render();
      this.prefetchNext();
      void pre;
      return;
    }

    q.index = nextIndex;
    saveQueues();
    await this.loadCurrent();
  },

  async prev() {
    const q = this.q();
    if (!q.tracks.length) return;
    if (Engine.currentTime > 4000) {
      Engine.seek(0);
      return;
    }
    let prevIndex;
    if (q.shuffle && q.order && q.order.length) {
      const pos = q.order.indexOf(q.index);
      prevIndex = pos > 0 ? q.order[pos - 1] : q.order[q.order.length - 1];
    } else {
      prevIndex = q.index - 1;
      if (prevIndex < 0) prevIndex = q.repeat === 'all' ? q.tracks.length - 1 : 0;
    }
    q.index = prevIndex;
    saveQueues();
    await this.loadCurrent();
  },

  seek(ms) {
    Engine.seek(ms);
    PlayerUI.onTick();
  },

  setShuffle(on) {
    const q = this.q();
    q.shuffle = on;
    if (on) this.rebuildShuffle();
    else q.order = null;
    saveQueues();
    PlayerUI.render();
    render();
  },

  rebuildShuffle() {
    const q = this.q();
    const idx = q.tracks.map((_, i) => i).filter((i) => i !== q.index);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    q.order = [q.index, ...idx];
  },

  cycleRepeat() {
    const q = this.q();
    q.repeat = q.repeat === 'off' ? 'all' : q.repeat === 'all' ? 'one' : 'off';
    saveQueues();
    PlayerUI.render();
    render();
    toast(q.repeat === 'off' ? 'Repeat off' : q.repeat === 'all' ? 'Repeat queue' : 'Repeat this song');
  },

  setRate(r) {
    this.rate = r;
    Engine.setRate(r);
    PlayerUI.refreshTools();
  },

  /* --------------------------------------------------------- gapless preload */

  async prefetchNext() {
    if (!State.settings.gapless || Number(State.settings.crossfadeSec)) return;
    const q = this.q();
    let nextIndex = q.index + 1;
    if (q.shuffle && q.order) {
      const pos = q.order.indexOf(q.index);
      nextIndex = pos >= 0 && pos < q.order.length - 1 ? q.order[pos + 1] : -1;
    }
    const next = q.tracks[nextIndex];
    if (!next) return;
    try {
      const resolved = await Router.resolve(next);
      // Only pre-buffer into the same output path; switching paths needs a real load.
      if ((resolved.cors !== false) !== (Engine.mode === 'graph')) return;
      const el = Engine.other();
      el.src = resolved.url;
      el.load();
      this.preloaded = { id: next.id, url: resolved.url };
    } catch {
      /* no preload; normal load path will handle it */
    }
  },

  /* ------------------------------------------------------------- radio */

  async startRadio(track) {
    toast(`Starting radio from ${track.title}`);
    await this.playList([track], 0);
    await this.extendFrom(track);
  },

  async extendFrom(track) {
    const q = this.q();
    const order = Router.order().filter((s) => s !== 'local' && s !== 'radio');
    for (const id of order) {
      try {
        const seed = `${track.artist || track.title}`;
        const r = await SOURCES[id].search(seed, 15);
        const list = (Array.isArray(r) ? r : r.tracks || []).filter((t) => !q.tracks.some((x) => x.id === t.id));
        if (list.length) {
          q.tracks.push(...list.slice(0, 12).map(stripTrack));
          saveQueues();
          this.prefetchNext();
          return true;
        }
      } catch {
        /* next source */
      }
    }
    return false;
  },

  maybeExtend() {
    const q = this.q();
    const remaining = q.tracks.length - q.index;
    if (remaining <= 2 && q.tracks.length && !this._extending) {
      this._extending = true;
      const seed = q.tracks[q.index];
      this.extendFrom(seed).finally(() => {
        this._extending = false;
      });
    }
  },

  /* ------------------------------------------------------------- queues */

  switchQueue(id) {
    if (!State.queues.list.some((q) => q.id === id)) return;
    State.queues.active = id;
    saveQueues();
    if (this.current()) this.loadCurrent();
    render();
  },

  newQueue(name) {
    const q = { id: uid('q'), name: name || `Queue ${State.queues.list.length + 1}`, tracks: [], index: 0, shuffle: false, repeat: 'off' };
    State.queues.list.push(q);
    State.queues.active = q.id;
    saveQueues();
    return q;
  },

  saveQueueAsPlaylist() {
    const q = this.q();
    if (!q.tracks.length) {
      toast('This queue is empty', 'err');
      return;
    }
    Lib.createPlaylist(q.name === 'Default queue' ? 'Saved queue' : q.name, q.tracks);
    toast('Queue saved as a playlist', 'ok');
    render();
  },
};

/* ---------------------------------------------------------- media session */

const MediaSession = {
  update(track) {
    if (!('mediaSession' in navigator) || !track) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist || '',
        album: track.album || '',
        artwork: track.art
          ? [
              { src: imgUrl(track.art), sizes: '500x500', type: 'image/jpeg' },
              { src: imgUrl(track.art), sizes: '96x96', type: 'image/jpeg' },
            ]
          : [],
      });
      this.setHandlers();
    } catch {
      /* older browsers */
    }
  },

  setHandlers() {
    try {
      navigator.mediaSession.setActionHandler('play', () => Player.toggle());
      navigator.mediaSession.setActionHandler('pause', () => Player.toggle());
      navigator.mediaSession.setActionHandler('nexttrack', () => Player.next());
      navigator.mediaSession.setActionHandler('previoustrack', () => Player.prev());
      navigator.mediaSession.setActionHandler('seekto', (d) => {
        if (d.seekTime != null) Player.seek(d.seekTime * 1000);
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => Player.seek(Engine.currentTime - 10000));
      navigator.mediaSession.setActionHandler('seekforward', () => Player.seek(Engine.currentTime + 10000));
    } catch {
      /* unsupported action */
    }
  },

  play() {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
  },
  pause() {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  },
  position() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    const d = Engine.duration;
    if (!d || !isFinite(d)) return;
    try {
      navigator.mediaSession.setPositionState({ duration: d / 1000, position: clamp(Engine.currentTime / 1000, 0, d / 1000), playbackRate: Player.rate || 1 });
    } catch {
      /* ignore */
    }
  },
};

/* --------------------------------------------------------------- storage */

const Files = {
  db: null,
  async open() {
    if (this.db) return this.db;
    this.db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('upze-files', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.db;
  },
  async put(id, blob) {
    const db = await this.open();
    await new Promise((res, rej) => {
      const tx = db.transaction('blobs', 'readwrite');
      tx.objectStore('blobs').put(blob, id);
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  },
  async get(id) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const tx = db.transaction('blobs', 'readonly');
      const r = tx.objectStore('blobs').get(id);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
  },
  async del(id) {
    const db = await this.open();
    return new Promise((res) => {
      const tx = db.transaction('blobs', 'readwrite');
      tx.objectStore('blobs').delete(id);
      tx.oncomplete = res;
    });
  },
  urls: new Map(),
  async blobUrl(id) {
    if (this.urls.has(id)) return this.urls.get(id);
    const b = await this.get(id);
    if (!b) return null;
    const url = URL.createObjectURL(b);
    this.urls.set(id, url);
    return url;
  },
  forget(id) {
    const url = this.urls.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      this.urls.delete(id);
    }
  },
  async usage() {
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const e = await navigator.storage.estimate();
        return e;
      } catch {
        return null;
      }
    }
    return null;
  },
};

const Downloads = {
  async start(track) {
    if (Lib.isDownloaded(track.id)) {
      toast('Already downloaded');
      return;
    }
    toast('Downloading…');
    try {
      const resolved = await Router.resolve(track);
      const res = await fetch(resolved.url, { mode: 'cors' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      await Files.put(track.id, blob);
      State.lib.downloads.unshift({ ...stripTrack(track), bytes: blob.size, at: Date.now() });
      saveLib();
      toast(`Downloaded · ${(blob.size / 1048576).toFixed(1)} MB`, 'ok');
      render();
    } catch (e) {
      const msg = e instanceof TypeError ? 'This catalogue blocks downloads (no CORS header)' : String(e.message || e);
      toast('Download failed: ' + msg, 'err');
    }
  },
  async remove(id) {
    Files.forget(id);
    await Files.del(id);
    State.lib.downloads = State.lib.downloads.filter((d) => d.id !== id);
    saveLib();
    render();
  },
};
