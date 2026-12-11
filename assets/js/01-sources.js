/* ==========================================================================
   UpZe web — sources, with no server of our own
   YouTube Music comes from public Invidious instances (their API is CORS-open
   and `local=true` streams the audio through the instance, so the browser can
   read it). JioSaavn comes from public CORS-open catalogue APIs. Everything is
   called straight from the page — nothing to deploy, nothing to run locally.
   ========================================================================== */

const DEFAULT_PROVIDERS = {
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
  piped: ['https://pipedapi.ducks.party', 'https://api.piped.private.coffee'],
};

/* ------------------------------------------------------------------- net */

const Net = {
  cache: new Map(),
  cors: new Map(),
  badHosts: new Map(), // host -> timestamp it failed, for cooldown

  async json(url, { timeout = 12000, ttl = 60000 } = {}) {
    const hit = Net.cache.get(url);
    if (hit && Date.now() - hit.at < ttl) return hit.data;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' }, mode: 'cors' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      Net.cache.set(url, { data, at: Date.now() });
      if (Net.cache.size > 240) Net.cache.delete(Net.cache.keys().next().value);
      return data;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Timed out');
      if (e instanceof TypeError) throw new Error('Unreachable');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  },

  /** Does this audio URL send CORS headers? Cached per origin; 2 bytes are requested. */
  async probeCors(url) {
    let origin;
    try {
      origin = new URL(url).origin;
    } catch {
      return false;
    }
    if (Net.cors.has(origin)) return Net.cors.get(origin);
    let ok = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const r = await fetch(url, { signal: ctrl.signal, headers: { Range: 'bytes=0-1' }, mode: 'cors', cache: 'no-store' });
      ok = r.ok || r.status === 206;
      ctrl.abort();
    } catch {
      ok = false;
    } finally {
      clearTimeout(timer);
    }
    Net.cors.set(origin, ok);
    return ok;
  },

  markBad(host) {
    Net.badHosts.set(host, Date.now());
  },

  isBad(host) {
    const at = Net.badHosts.get(host);
    return at && Date.now() - at < 3 * 60 * 1000;
  },
};

/* ------------------------------------------------- Piped (YT fallback) */
const Piped = {
  async withInstance(fn) {
    let last = null;
    for (const base of DEFAULT_PROVIDERS.piped) {
      if (Net.isBad(base)) continue;
      try { return await fn(base); } catch (e) { last = e; Net.markBad(base); }
    }
    throw last || new Error('Piped unavailable');
  },
  async search(q, limit = 25) {
    const data = await this.withInstance((base) =>
      Net.json(`${base}/search?q=${encodeURIComponent(q)}&filter=videos`, { timeout: 14000 }));
    return (data.items || []).filter((v) => v.url && v.duration > 0 && v.duration < 3600)
      .slice(0, limit).map((v) => {
        const id = (v.url.split('v=')[1] || '').split('&')[0];
        return { id: 'yt:' + id, source: 'youtube', nativeId: id, title: v.title || '',
          artist: v.uploaderName || '', album: '', durationMs: (v.duration || 0) * 1000,
          art: v.thumbnail || null, isrc: null, stream: false, kind: 'track' };
      }).filter((t) => t.nativeId);
  },
  async stream(track) {
    return this.withInstance(async (base) => {
      const info = await Net.json(`${base}/streams/${track.nativeId}`, { timeout: 16000, ttl: 120000 });
      const audio = (info.audioStreams || []).filter((a) => a.url);
      if (!audio.length) throw new Error('No audio track');
      audio.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      const pick = audio[0];
      return { url: pick.url, codec: /opus|webm/i.test(pick.mimeType || pick.codec || '') ? 'Opus' : 'AAC',
        kbps: Math.round((pick.bitrate || 0) / 1000), instance: base, proxied: false, cors: false };
    });
  },
};

/* ------------------------------------------------------------- Invidious */

const Invidious = {
  id: 'youtube',
  label: 'YouTube Music',
  instance: null,

  instances() {
    const list = (State.settings.providers && State.settings.providers.invidious) || DEFAULT_PROVIDERS.invidious;
    return list.filter(Boolean);
  },

  /** Try each instance in order, skipping ones that failed in the last few minutes. */
  async withInstance(fn, { tries = 3 } = {}) {
    const all = this.instances();
    const ordered = [...all.filter((h) => !Net.isBad(h)), ...all.filter((h) => Net.isBad(h))];
    if (!ordered.length) throw new Error('No Invidious instance configured');
    let last = null;
    for (const base of ordered.slice(0, tries)) {
      try {
        const out = await fn(base.replace(/\/+$/, ''));
        Invidious.instance = base;
        return out;
      } catch (e) {
        last = e;
        Net.markBad(base);
      }
    }
    throw new Error(last ? String(last.message || last) : 'All Invidious instances failed');
  },

  mapVideo(v) {
    if (!v || !v.videoId) return null;
    const thumbs = v.videoThumbnails || [];
    const art = (thumbs.find((t) => t.width >= 320) || thumbs[thumbs.length - 1] || {}).url || null;
    return {
      id: 'yt:' + v.videoId,
      source: 'youtube',
      nativeId: v.videoId,
      title: v.title || '',
      artist: v.author || '',
      album: '',
      durationMs: (v.lengthSeconds || 0) * 1000,
      art: art ? art.replace(/^\/\//, 'https://') : null,
      isrc: null,
      stream: false,
      kind: 'track',
    };
  },

  async search(q, limit = 25) {
    let data;
    try {
      data = await this.withInstance((base) =>
        Net.json(`${base}/api/v1/search?q=${encodeURIComponent(q)}&type=video&region=IN`, { timeout: 14000 })
      );
    } catch (e) { return Piped.search(q, limit); }
    const list = Array.isArray(data) ? data : data.items || [];
    return list
      .filter((v) => v.videoId && v.lengthSeconds > 0 && v.lengthSeconds < 3600)
      .slice(0, limit)
      .map((v) => this.mapVideo(v))
      .filter(Boolean);
  },

  /** Audio-only stream, proxied by the instance so the browser can decode it. */
  async stream(track) {
    const id = track.nativeId;
    const out = await this.withInstance(async (base) => {
      const info = await Net.json(`${base}/api/v1/videos/${id}`, { timeout: 16000, ttl: 120000 });
      const adaptive = (info.adaptiveFormats || []).filter((f) => /^audio\//.test(f.type || '') && f.itag);
      if (!adaptive.length) throw new Error('No audio track');
      const aac = adaptive.filter((f) => /mp4|m4a/.test(f.type));
      const pool = aac.length ? aac : adaptive;
      pool.sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
      const pick = pool[0];
      return {
        url: pick.url,
        codec: /opus|webm/.test(pick.type) ? 'Opus' : 'AAC',
        kbps: Math.round((Number(pick.bitrate) || 0) / 1000),
        instance: base,
      };
    }).catch(() => Piped.stream(track));
    if (out.cors === false) return out;
    return { ...out, proxied: false, cors: false };
  },

  async ping(base) {
    const t0 = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const r = await fetch(`${base.replace(/\/+$/, '')}/api/v1/stats`, { mode: 'cors', cache: 'no-store', signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return Date.now() - t0;
    } catch (e) {
      throw new Error(e.name === 'AbortError' ? 'timed out' : e instanceof TypeError ? 'unreachable' : String(e.message || e));
    } finally {
      clearTimeout(timer);
    }
  },
};

/* -------------------------------------------------------------- JioSaavn */

const JioSaavn = {
  id: 'jiosaavn',
  label: 'JioSaavn',
  base: null,

  bases() {
    const list = (State.settings.providers && State.settings.providers.jiosaavn) || DEFAULT_PROVIDERS.jiosaavn;
    return list.filter(Boolean);
  },

  async withBase(fn) {
    const all = this.bases();
    const ordered = [...all.filter((h) => !Net.isBad(h)), ...all.filter((h) => Net.isBad(h))];
    if (!ordered.length) throw new Error('No JioSaavn API configured');
    let last = null;
    for (const base of ordered) {
      try {
        const out = await fn(base.replace(/\/+$/, ''));
        JioSaavn.base = base;
        return out;
      } catch (e) {
        last = e;
        Net.markBad(base);
      }
    }
    throw new Error(last ? String(last.message || last) : 'All JioSaavn APIs failed');
  },

  /** Both public APIs answer { success, data: { results: [...] } } (or the older { status, data }). */
  unwrap(d) {
    if (!d) throw new Error('Empty response');
    if (d.success === false) throw new Error(d.message || 'API refused the request');
    return d.data || d;
  },

  bestImage(image) {
    if (!image) return null;
    if (typeof image === 'string') return image;
    const list = Array.isArray(image) ? image : [image];
    const pick = list.find((i) => i.quality === '500x500') || list[list.length - 1] || list[0];
    return (pick && pick.url) || null;
  },

  bestAudio(downloadUrl) {
    if (!downloadUrl) return null;
    const list = Array.isArray(downloadUrl) ? downloadUrl : [downloadUrl];
    const rank = (q) => parseInt(String(q || '').replace(/\D/g, ''), 10) || 0;
    const sorted = [...list].sort((a, b) => rank(b.quality) - rank(a.quality));
    return (sorted[0] && sorted[0].url) || null;
  },

  mapSong(s) {
    if (!s || !s.id) return null;
    // Two shapes: full song (/api/search/songs: name, artists{primary[]}, album{name}, duration)
    // and abbreviated global search (/api/search: title, primaryArtists/singers, album string, no duration).
    const artists = s.artists || {};
    const primary = (artists.primary || []).map((a) => a.name).filter(Boolean);
    const featured = (artists.featured || []).map((a) => a.name).filter(Boolean);
    const names = [...primary, ...featured];
    const album = typeof s.album === 'string' ? s.album : s.album && s.album.name ? s.album.name : '';
    const descArtists = s.description && s.description.includes('·') ? s.description.split('·').slice(1).join('·').trim() : '';
    return {
      id: 'js:' + s.id,
      source: 'jiosaavn',
      nativeId: s.id,
      title: decodeHtml(s.name || s.title || ''),
      artist: decodeHtml(names.join(', ') || s.primaryArtists || s.singers || descArtists || s.subtitle || ''),
      album: decodeHtml(album),
      durationMs: (Number(s.duration) || 0) * 1000,
      art: this.bestImage(s.image),
      isrc: s.isrc || null,
      explicit: Boolean(s.explicitContent),
      stream: false,
      kind: 'track',
      _audio: this.bestAudio(s.downloadUrl),
    };
  },

  mapItem(x, kind) {
    if (!x || !x.id) return null;
    return {
      id: 'js:' + x.id,
      source: 'jiosaavn',
      nativeId: x.id,
      title: decodeHtml(x.name || x.title || ''),
      subtitle: decodeHtml((x.artists && (x.artists.primary || []).map((a) => a.name).join(', ')) || x.description || ''),
      art: this.bestImage(x.image),
      kind,
    };
  },

  async search(q, limit = 25) {
    const data = this.unwrap(
      await this.withBase((base) => Net.json(`${base}/api/search/songs?query=${encodeURIComponent(q)}&limit=${limit}`))
    );
    const list = data.results || [];
    return list.map((s) => this.mapSong(s)).filter(Boolean);
  },

  async searchAll(q) {
    // Global /api/search songs are abbreviated (no duration/downloadUrl, only ~3);
    // fetch full songs in parallel and prefer them, global only for albums/artists/playlists.
    const [globalRes, fullRes] = await Promise.allSettled([
      this.withBase((base) => Net.json(`${base}/api/search?query=${encodeURIComponent(q)}`)).then((d) => this.unwrap(d)),
      this.search(q, 25),
    ]);
    if (globalRes.status === 'rejected' && fullRes.status === 'rejected') throw globalRes.reason;
    const data = globalRes.status === 'fulfilled' ? globalRes.value : {};
    let songs = fullRes.status === 'fulfilled' ? fullRes.value : [];
    if (!songs.length) songs = ((data.songs && data.songs.results) || []).map((s) => this.mapSong(s)).filter(Boolean);
    const seenIds = new Set();
    songs = songs.filter((t) => t.title && !seenIds.has(t.id) && seenIds.add(t.id));
    const items = [
      ...((data.albums && data.albums.results) || []).map((a) => this.mapItem(a, 'album')),
      ...((data.playlists && data.playlists.results) || []).map((p) => this.mapItem(p, 'playlist')),
      ...((data.artists && data.artists.results) || []).map((a) => this.mapItem(a, 'artist')),
    ].filter(Boolean);
    return { tracks: songs, items };
  },

  async collection(id) {
    if (id.startsWith('al:')) {
      const data = this.unwrap(await this.withBase((b) => Net.json(`${b}/api/albums?id=${encodeURIComponent(id.slice(3))}`)));
      return {
        collection: { id: 'js:' + id, kind: 'album', title: decodeHtml(data.name || 'Album'), subtitle: decodeHtml((data.artists && data.artists.primary || []).map((a) => a.name).join(', ')), art: this.bestImage(data.image), source: 'jiosaavn' },
        tracks: (data.songs || []).map((s) => this.mapSong(s)).filter(Boolean),
      };
    }
    if (id.startsWith('pl:')) {
      const data = this.unwrap(await this.withBase((b) => Net.json(`${b}/api/playlists?id=${encodeURIComponent(id.slice(3))}`)));
      return {
        collection: { id: 'js:' + id, kind: 'playlist', title: decodeHtml(data.name || 'Playlist'), subtitle: decodeHtml(data.description || 'JioSaavn'), art: this.bestImage(data.image), source: 'jiosaavn' },
        tracks: (data.songs || []).map((s) => this.mapSong(s)).filter(Boolean),
      };
    }
    if (id.startsWith('ar:')) {
      const aid = id.slice(3);
      const data = this.unwrap(
        await this.withBase((b) => Net.json(`${b}/api/artists?id=${encodeURIComponent(aid)}&songCount=50&albumCount=20`))
      );
      const albums = ((data.topAlbums || data.albums || []) || []).map((a) => this.mapItem(a, 'album')).filter(Boolean);
      return {
        collection: { id: 'js:' + id, kind: 'artist', title: decodeHtml(data.name || 'Artist'), subtitle: 'Artist', art: this.bestImage(data.image), source: 'jiosaavn' },
        tracks: (data.topSongs || data.songs || []).map((s) => this.mapSong(s)).filter(Boolean),
        albums,
      };
    }
    throw new Error('Unknown collection');
  },

  async stream(track) {
    // The search payload already carries decrypted CDN links; only fetch details when it does not.
    let url = track._audio || null;
    let kbps = url ? parseInt((String(url).match(/_(\d+)\.mp4/) || [])[1] || '0', 10) : 0;
    if (!url) {
      const data = this.unwrap(await this.withBase((b) => Net.json(`${b}/api/songs/${encodeURIComponent(track.nativeId)}`)));
      const song = Array.isArray(data) ? data[0] : data;
      url = this.bestAudio(song && song.downloadUrl);
      if (url) kbps = parseInt((String(url).match(/_(\d+)\.mp4/) || [])[1] || '0', 10);
    }
    if (!url) throw new Error('No audio link');
    return { url, codec: 'AAC', kbps: kbps || 160, proxied: false, cors: false };
  },
};

function decodeHtml(s) {
  return String(s || '')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

/* ------------------------------------------------------------------ Radio */

const Radio = {
  id: 'radio',
  label: 'Live radio',
  async stations(limit = 40) {
    const list = await Net.json(`https://de1.api.radio-browser.info/json/stations/topclick/${limit}?hidebroken=true`, { timeout: 12000 });
    return (list || []).map((s) => ({
      id: 'rb:' + s.stationuuid,
      source: 'radio',
      nativeId: s.url_resolved || s.url,
      title: String(s.name || '').trim(),
      artist: [s.country, s.codec, s.bitrate ? s.bitrate + 'k' : ''].filter(Boolean).join(' · '),
      album: '',
      durationMs: 0,
      art: s.favicon || null,
      stream: true,
      kind: 'track',
    }));
  },
  async search() {
    return [];
  },
  async stream(track) {
    const url = track.nativeId;
    if (!/^https?:/.test(url)) throw new Error('Bad station URL');
    return { url, proxied: false, cors: await Net.probeCors(url) };
  },
};

/* ------------------------------------------------------------------ Local */

const Local = {
  id: 'local',
  label: 'On this device',
  async stream(track) {
    const url = await Files.blobUrl(track.id);
    if (!url) throw new Error('File no longer available');
    return { url, proxied: false, cors: true };
  },
};

const SOURCES = { jiosaavn: JioSaavn, youtube: Invidious, radio: Radio, local: Local };

/* ---------------------------------------------------------------- router */

const Router = {
  cache: new Map(),
  resolving: new Map(),

  order() {
    const enabled = State.settings.priority.filter((s) => SOURCES[s] && SOURCES[s].enabled !== false && State.settings.sources[s]);
    for (const k of Object.keys(SOURCES)) {
      if (!enabled.includes(k) && State.settings.sources[k]) enabled.push(k);
    }
    return enabled;
  },

  async searchAll(q) {
    const order = Router.order().filter((s) => s !== 'local' && s !== 'radio');
    const jobs = order.map(async (id) => {
      try {
        let r;
        if (id === 'jiosaavn') r = await JioSaavn.searchAll(q);
        else r = { tracks: await Invidious.search(q), items: [] };
        return { id, tracks: r.tracks || [], items: r.items || [], ok: true };
      } catch (e) {
        return { id, tracks: [], items: [], ok: false, error: String(e.message || e) };
      }
    });
    const results = await Promise.all(jobs);
    const seen = new Set();
    const merged = [];
    for (const r of results) {
      for (const t of r.tracks) {
        const key = norm(t.title) + '|' + norm(t.artist).slice(0, 12);
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(t);
      }
    }
    const itemSeen = new Set();
    const items = [];
    for (const r of results) {
      for (const t of r.items) {
        if (itemSeen.has(t.id)) continue;
        itemSeen.add(t.id);
        items.push(t);
      }
    }
    return { results, tracks: merged, items };
  },

  async matchElsewhere(track, skip) {
    const order = Router.order().filter((s) => s !== skip && s !== 'local' && s !== 'radio');
    if (!order.length) return null;
    const q = `${track.title} ${track.artist}`.trim();
    for (const id of order) {
      try {
        const list = await SOURCES[id].search(q, 8);
        const hit = (list || []).find((c) => sameSong(track, c));
        if (hit) return hit;
      } catch {
        /* next */
      }
    }
    return null;
  },

  /**
   * Resolve a playable URL. Prefers a stream the browser can also run through
   * Web Audio (CORS-clean); falls back to a plain direct stream.
   */
  async resolve(track) {
    const cached = Router.cache.get(track.id);
    if (cached && Date.now() - cached.at < 20 * 60 * 1000) return cached;

    if (Router.resolving.has(track.id)) return Router.resolving.get(track.id);

    const job = (async () => {
      if (track.source === 'local' || Lib.isDownloaded(track.id)) {
        const url = await Files.blobUrl(track.id);
        if (url) return { url, cors: true, proxied: false, offline: true, track };
      }

      let plain = null;
      const attempts = [];
      if (State.settings.sources[track.source] && SOURCES[track.source]) attempts.push(track.source);
      for (const id of Router.order()) if (id !== track.source) attempts.push(id);

      for (const id of attempts) {
        if (id === 'local' || id === 'radio') continue;
        let candidate = null;
        if (id === track.source) candidate = track;
        else {
          candidate = await Router.matchElsewhere(track, track.source).catch(() => null);
          if (!candidate || candidate.source !== id) continue;
        }
        try {
          const res = await SOURCES[id].stream(candidate);
          if (!res || !res.url) throw new Error('no stream');
          const cors = res.cors !== undefined ? res.cors : await Net.probeCors(res.url);
          const out = { ...res, cors, track: candidate, source: id };
          if (cors) {
            Router.cache.set(track.id, { ...out, at: Date.now() });
            return out;
          }
          // Plays, but Web Audio cannot read it: remember and keep looking for a CORS-clean copy.
          if (!plain) plain = out;
        } catch (e) {
          lastError = e;
        }
      }

      if (plain) {
        Router.cache.set(track.id, { ...plain, at: Date.now() });
        return plain;
      }
      throw new Error(lastError ? String(lastError.message || lastError) : 'No source could play this song');
    })();

    Router.resolving.set(track.id, job);
    try {
      return await job;
    } finally {
      Router.resolving.delete(track.id);
    }
  },
};

let lastError = null;

function sameSong(a, b) {
  const ta = norm(a.title);
  const tb = norm(b.title);
  if (!ta || !tb) return false;
  if (!(ta === tb || ta.includes(tb) || tb.includes(ta))) return false;
  const aa = norm(a.artist).split(' ')[0];
  const ba = norm(b.artist).split(' ')[0];
  const artistOk = !aa || !ba || aa === ba || norm(a.artist).includes(norm(b.artist)) || norm(b.artist).includes(norm(a.artist));
  const durOk = !a.durationMs || !b.durationMs || Math.abs(a.durationMs - b.durationMs) < 15000;
  const oddA = /live|remix|cover|karaoke|sped up|slowed|8d/.test(norm(a.title));
  const oddB = /live|remix|cover|karaoke|sped up|slowed|8d/.test(norm(b.title));
  if (oddA !== oddB) return false;
  return artistOk && durOk;
}

/* ---------------------------------------------------------- home / explore */

const CURATED = {
  shelves: [
    { title: 'Trending in India', q: 'trending hindi songs' },
    { title: 'Bollywood essentials', q: 'bollywood hits' },
    { title: 'Late night lo-fi', q: 'lofi hindi chill' },
    { title: 'Punjabi heat', q: 'punjabi hits' },
    { title: 'Tamil chartbusters', q: 'tamil hits' },
    { title: 'Telugu hits', q: 'telugu hits' },
    { title: 'Indie & chill', q: 'indian indie' },
    { title: 'Global top', q: 'top english songs' },
  ],
  moods: [
    { title: 'Chill', q: 'chill acoustic', color: '#4a6fa5' },
    { title: 'Workout', q: 'workout energy', color: '#a54a4a' },
    { title: 'Focus', q: 'instrumental focus', color: '#4a7a5e' },
    { title: 'Party', q: 'party dance hits', color: '#a5744a' },
    { title: 'Romance', q: 'romantic love songs', color: '#a54a7a' },
    { title: 'Sad', q: 'sad songs hindi', color: '#4a4a6a' },
    { title: 'Devotional', q: 'bhajan devotional', color: '#8a6a2a' },
    { title: 'Retro', q: 'old hindi classics', color: '#5a4a2a' },
  ],
};

const Feed = {
  homeCache: null,

  async home(force = false) {
    if (Feed.homeCache && !force && Date.now() - Feed.homeCache.at < 8 * 60 * 1000) return Feed.homeCache;
    const shelves = [];

    const recent = State.lib.history.slice(0, 12);
    if (recent.length >= 3) shelves.push({ title: 'Recently played', tracks: recent, kind: 'tracks' });
    const liked = State.lib.liked.slice(0, 12);
    if (liked.length >= 3) shelves.push({ title: 'Liked songs', tracks: liked, kind: 'tracks' });

    const jobs = CURATED.shelves.slice(0, 6).map(async (c) => {
      try {
        const list = State.settings.sources.jiosaavn
          ? await JioSaavn.search(c.q, 12)
          : await Invidious.search(c.q, 12);
        if (list.length >= 4) shelves.push({ title: c.title, tracks: list.slice(0, 12), kind: 'tracks' });
      } catch {
        /* skip this shelf */
      }
    });

    if (State.settings.sources.radio) {
      jobs.push(
        (async () => {
          try {
            const st = await Radio.stations(12);
            if (st.length) shelves.push({ title: 'Live radio', tracks: st, kind: 'tracks' });
          } catch {
            /* skip */
          }
        })()
      );
    }

    await Promise.all(jobs);
    const out = { shelves: dedupeShelves(shelves), at: Date.now() };
    if (out.shelves.length) Feed.homeCache = out;
    return out;
  },

  async explore() {
    const out = { genres: CURATED.moods, stations: [], newReleases: [] };
    await Promise.all([
      State.settings.sources.radio
        ? Radio.stations(24).then((s) => (out.stations = s)).catch(() => {})
        : Promise.resolve(),
      State.settings.sources.jiosaavn
        ? JioSaavn.search('new releases', 12).then((s) => (out.newReleases = s)).catch(() => {})
        : Promise.resolve(),
    ]);
    return out;
  },
};

function dedupeShelves(shelves) {
  const seen = new Set();
  const out = [];
  for (const s of shelves) {
    const key = s.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

/* ---------------------------------------------------------------- health */

const hostOf = (u) => {
  try {
    return new URL(u).host;
  } catch {
    return String(u);
  }
};

const Health = {
  /** Quick background check: one cheap request per enabled source. */
  async refresh() {
    const ok = { jiosaavn: false, youtube: false };
    const jobs = [];

    if (State.settings.sources.jiosaavn) {
      jobs.push(
        (async () => {
          for (const base of JioSaavn.bases()) {
            try {
              const d = await Net.json(`${base.replace(/\/+$/, '')}/api/search/songs?query=a&limit=1`, { timeout: 7000, ttl: 30000 });
              if (d) {
                ok.jiosaavn = true;
                return;
              }
            } catch {
              /* next base */
            }
          }
        })()
      );
    }

    if (State.settings.sources.youtube) {
      jobs.push(
        (async () => {
          for (const base of Invidious.instances().slice(0, 3)) {
            try {
              await Net.json(`${base.replace(/\/+$/, '')}/api/v1/search?q=lofi&type=video`, { timeout: 7000, ttl: 30000 });
              ok.youtube = true;
              return;
            } catch {
              /* next instance */
            }
          }
        })()
      );
    }

    await Promise.all(jobs);
    State.ui.providerOk = ok;
    return ok;
  },

  /** Full diagnostics for Settings › Diagnostics: every server, plus a real stream. */
  async run() {
    const rows = [];
    const test = async (name, fn) => {
      const t0 = Date.now();
      try {
        const detail = await fn();
        rows.push({ name, ok: true, ms: Date.now() - t0, detail });
      } catch (e) {
        rows.push({ name, ok: false, ms: Date.now() - t0, detail: String(e.message || e) });
      }
    };

    for (const base of (State.settings.providers.invidious || []).slice(0, 6)) {
      await test(`Invidious · ${hostOf(base)}`, async () => {
        const ms = await Invidious.ping(base);
        return `answers in ${ms} ms`;
      });
    }

    for (const base of State.settings.providers.jiosaavn || []) {
      await test(`JioSaavn · ${hostOf(base)}`, async () => {
        const d = await Net.json(`${base.replace(/\/+$/, '')}/api/search/songs?query=arijit&limit=1`, { timeout: 9000 });
        const n = ((d && d.data && d.data.results) || []).length;
        if (!n) throw new Error('no results');
        return 'search ok';
      });
    }

    await test('YouTube stream + CORS', async () => {
      const t = (await Invidious.search('lofi', 1))[0];
      if (!t) throw new Error('no result');
      const s = await Invidious.stream(t);
      const cors = await Net.probeCors(s.url);
      return `${s.codec} ${s.kbps}k · CORS ${cors ? 'yes' : 'no'}`;
    });

    await test('JioSaavn stream + CORS', async () => {
      const t = (await JioSaavn.search('arijit singh', 1))[0];
      if (!t) throw new Error('no result');
      const s = await JioSaavn.stream(t);
      const cors = await Net.probeCors(s.url);
      return `${s.kbps}k · CORS ${cors ? 'yes (EQ works)' : 'no (direct output)'}`;
    });

    await test('Lyrics · LRCLIB', async () => {
      const r = await fetch('https://lrclib.net/api/get?track_name=Shape%20of%20You&artist_name=Ed%20Sheeran', { mode: 'cors' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return 'reachable';
    });

    await test('Radio · radio-browser', async () => {
      const st = await Radio.stations(2);
      if (!st.length) throw new Error('no stations');
      return `${st.length} stations`;
    });

    State.ui.providerOk = {
      youtube: rows.some((r) => r.ok && r.name.startsWith('Invidious ·')),
      jiosaavn: rows.some((r) => r.ok && r.name.startsWith('JioSaavn ·')),
    };
    return rows;
  },
};

/* ---------------------------------------------------------------- AutoEq */

const AutoEqIndex = {
  list: null,
  loading: null,

  /** jsDelivr serves the AutoEq repo over CORS; one listing, cached for the session. */
  async load() {
    if (this.list) return this.list;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const r = await fetch('https://data.jsdelivr.com/v1/packages/gh/jaakkopasanen/AutoEq@master?structure=flat', { mode: 'cors' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      const files = (d.files || []).map((f) => f.name).filter((n) => /\/ParametricEQ\.txt$/i.test(n));
      this.list = files.map((name) => {
        const parts = name.split('/');
        const brand = parts[1] || '';
        const model = parts[2] || '';
        return {
          name: `${brand} ${model}`.replace(/\s+/g, ' ').trim(),
          url: `https://cdn.jsdelivr.net/gh/jaakkopasanen/AutoEq@master${name}`,
        };
      });
      return this.list;
    })();
    try {
      return await this.loading;
    } finally {
      this.loading = null;
    }
  },
};
