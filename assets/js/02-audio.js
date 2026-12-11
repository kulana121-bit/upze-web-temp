/* ==========================================================================
   UpZe web — audio engine
   Two output paths:
     graph  — media element -> preamp -> 10-band EQ -> bass -> stereo/3D width
              -> limiter -> master -> analyser -> speakers. Needs CORS headers
              on the stream; gives you the whole sound engine.
     direct — the element plays straight to the speakers. Used for catalogues
              that do not send CORS headers (JioSaavn's CDN, some radio).
              Playback, volume, crossfade and sleep fade still work; the EQ,
              preamp, width and limiter cannot, and the player says so.
   ========================================================================== */

const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

const EQ_PRESETS = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass boost': [7, 6, 4.5, 2.5, 0.5, 0, 0, 0, 0, 0],
  'Bass cut': [-7, -5, -3, -1, 0, 0, 0, 0, 0, 0],
  Treble: [0, 0, 0, 0, 0, 0, 1.5, 3, 5, 6.5],
  Vocal: [-3, -2, 0, 2, 4.5, 4.5, 2.5, 0, -1, -2],
  Rock: [5, 4, 2, -1, -2, 0, 2, 4, 5, 5],
  Pop: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2],
  Jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3],
  Classical: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
  Electronic: [5, 4, 1, 0, -2, 2, 1, 2, 5, 5],
  Acoustic: [3, 3, 2, 1, 2, 2, 3, 3, 2, 1],
  Loudness: [6, 5, 3, 1, -1, -1, 1, 3, 5, 6],
};

const Engine = {
  ctx: null,
  graphEls: [],
  directEls: [],
  gains: [],
  active: 0,
  mode: 'graph',
  nodes: null,
  ready: false,
  crossfading: false,
  sleepAt: null,
  sleepTimer: null,
  fadeTimer: null,
  levelTimer: null,
  measuredRms: null,
  lastCors: null,

  init() {
    if (this.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      toast('This browser has no Web Audio support', 'err');
      return;
    }
    this.ctx = new AC({ latencyHint: 'playback' });
    const ctx = this.ctx;

    this.graphEls = [0, 1].map(() => this.makeEl(true));

    const preamp = ctx.createGain();
    preamp.gain.value = 1;

    const bands = EQ_FREQS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f;
      b.Q.value = 1.1;
      b.gain.value = 0;
      return b;
    });

    const bass = ctx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 110;
    bass.gain.value = 0;

    /* mid/side matrix: width + a short Haas delay on the side signal for depth */
    const split = ctx.createChannelSplitter(2);
    const toMidL = ctx.createGain();
    const toMidR = ctx.createGain();
    const toSideL = ctx.createGain();
    const toSideR = ctx.createGain();
    const midSum = ctx.createGain();
    const sideSum = ctx.createGain();
    const sideDelay = ctx.createDelay(0.02);
    const sideNeg = ctx.createGain();
    const merge = ctx.createChannelMerger(2);
    toMidL.gain.value = 0.5;
    toMidR.gain.value = 0.5;
    toSideL.gain.value = 0.5;
    toSideR.gain.value = -0.5;
    midSum.gain.value = 1;
    sideSum.gain.value = 0;
    sideDelay.delayTime.value = 0;
    sideNeg.gain.value = -1;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;

    const master = ctx.createGain();
    master.gain.value = State.settings.volume;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.8;

    this.gains = this.graphEls.map((el) => {
      const g = ctx.createGain();
      g.gain.value = 1;
      ctx.createMediaElementSource(el).connect(g);
      g.connect(preamp);
      return g;
    });

    let node = preamp;
    for (const b of bands) {
      node.connect(b);
      node = b;
    }
    node.connect(bass);
    bass.connect(split);
    split.connect(toMidL, 0);
    split.connect(toSideL, 0);
    split.connect(toMidR, 1);
    split.connect(toSideR, 1);
    toMidL.connect(midSum);
    toMidR.connect(midSum);
    toSideL.connect(sideSum);
    toSideR.connect(sideSum);
    midSum.connect(merge, 0, 0);
    midSum.connect(merge, 0, 1);
    sideSum.connect(sideDelay);
    sideDelay.connect(merge, 0, 0);
    sideDelay.connect(sideNeg);
    sideNeg.connect(merge, 0, 1);
    merge.connect(limiter);
    limiter.connect(master);
    master.connect(analyser);
    analyser.connect(ctx.destination);

    this.nodes = { preamp, bands, bass, sideSum, sideDelay, sideNeg, limiter, master, analyser, merge, split };
    this.ready = true;
    this.applyEq();
    this.graphEls.forEach((el) => this.attach(el));
  },

  makeEl(useCors) {
    const a = document.createElement('audio');
    a.preload = 'auto';
    if (useCors) a.crossOrigin = 'anonymous';
    a.setAttribute('playsinline', '');
    a.style.display = 'none';
    document.body.appendChild(a);
    return a;
  },

  ensureDirect() {
    if (!this.directEls.length) {
      this.directEls = [0, 1].map(() => this.makeEl(false));
      this.directEls.forEach((el) => this.attach(el));
    }
    return this.directEls;
  },

  setEls() {
    return this.mode === 'graph' ? this.graphEls : this.directEls;
  },

  attach(el) {
    const mine = () => el === this.current();
    el.addEventListener('timeupdate', () => {
      if (mine()) PlayerUI.onTick();
    });
    el.addEventListener('loadedmetadata', () => {
      if (mine()) PlayerUI.onMeta();
    });
    el.addEventListener('durationchange', () => {
      if (mine()) PlayerUI.onMeta();
    });
    el.addEventListener('ended', () => {
      if (mine() && !this.crossfading) Player.next(true);
    });
    el.addEventListener('error', () => {
      if (mine() && el.src) Player.onStreamError(el);
    });
    el.addEventListener('playing', () => {
      if (mine()) {
        PlayerUI.setPlaying(true);
        PlayerUI.setBuffering(false);
      }
    });
    el.addEventListener('waiting', () => {
      if (mine()) PlayerUI.setBuffering(true);
    });
    el.addEventListener('canplay', () => {
      if (mine()) PlayerUI.setBuffering(false);
    });
  },

  current() {
    return this.setEls()[this.active];
  },

  other() {
    return this.setEls()[1 - this.active];
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  applyEq() {
    if (!this.ready) return;
    const e = State.settings.eq;
    const on = e.enabled;
    this.nodes.preamp.gain.value = on ? Math.pow(10, (e.preamp || 0) / 20) : 1;
    this.nodes.bands.forEach((b, i) => {
      b.gain.value = on ? e.bands[i] || 0 : 0;
    });
    this.nodes.bass.gain.value = on ? e.bass || 0 : 0;
    this.nodes.sideSum.gain.value = on ? clamp(e.width || 0, 0, 2) : 0;
    this.nodes.sideDelay.delayTime.value = on ? clamp(e.spatial || 0, 0, 1) * 0.0006 : 0;
    this.nodes.limiter.threshold.value = e.enabled ? -1.5 : 0;
    this.nodes.limiter.ratio.value = e.enabled ? 20 : 1;
  },

  setVolume(v) {
    State.settings.volume = clamp(v, 0, 1);
    saveSettings();
    if (this.ready) this.nodes.master.gain.value = State.settings.volume;
    this.setEls().forEach((el) => {
      if (this.mode === 'direct') el.volume = State.settings.volume;
    });
  },

  /** Point the engine at the right output path for this stream. */
  useMode(mode) {
    if (mode === this.mode) return;
    this.setEls().forEach((el) => {
      el.pause();
      el.removeAttribute('src');
    });
    this.active = 0;
    this.mode = mode;
    if (mode === 'direct') this.ensureDirect();
    if (mode === 'direct') this.stopLevelMeter();
  },

  async load(url, { cors = true, autoplay = true, fade = 0 } = {}) {
    this.init();
    if (!this.ready) return false;
    this.useMode(cors ? 'graph' : 'direct');
    this.resume();
    const el = this.current();
    el.src = url;
    el.playbackRate = Player.rate || 1;
    if (this.mode === 'direct') el.volume = 0.0001;
    else {
      const g = this.gains[this.active];
      g.gain.cancelScheduledValues(this.ctx.currentTime);
      g.gain.setValueAtTime(1, this.ctx.currentTime);
    }
    this.lastCors = cors;
    if (!autoplay) return true;
    try {
      await el.play();
      if (this.mode === 'direct') {
        if (fade > 0) this.rampDirect(this.active, 0.0001, State.settings.volume, fade);
        else el.volume = State.settings.volume;
      } else if (fade > 0) {
        const g = this.gains[this.active];
        g.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(1, this.ctx.currentTime + fade);
      }
      this.startLevelMeter();
      return true;
    } catch {
      return false;
    }
  },

  rampDirect(index, from, to, seconds) {
    const el = this.setEls()[index];
    const steps = Math.max(6, Math.round(seconds * 20));
    let i = 0;
    clearInterval(this.fadeTimer);
    this.fadeTimer = setInterval(() => {
      i++;
      el.volume = clamp(from + ((to - from) * i) / steps, 0, 1);
      if (i >= steps) clearInterval(this.fadeTimer);
    }, (seconds * 1000) / steps);
  },

  async crossfadeTo(url, sec, { cors = true } = {}) {
    this.init();
    if (!this.ready) return false;
    if ((cors ? 'graph' : 'direct') !== this.mode) {
      // Different output path: a hard switch is the honest thing to do.
      return this.load(url, { cors, autoplay: true, fade: Math.min(sec, 1.2) });
    }
    this.resume();
    const fromIdx = this.active;
    const toIdx = 1 - this.active;
    const from = this.setEls()[fromIdx];
    const to = this.setEls()[toIdx];
    to.src = url;
    to.playbackRate = Player.rate || 1;
    try {
      if (this.mode === 'direct') {
        to.volume = 0.0001;
        await to.play();
        this.rampDirect(toIdx, 0.0001, State.settings.volume, sec);
        const startVol = State.settings.volume;
        const steps = Math.max(6, Math.round(sec * 20));
        let i = 0;
        const timer = setInterval(() => {
          i++;
          from.volume = clamp(startVol * (1 - i / steps), 0, 1);
          if (i >= steps) clearInterval(timer);
        }, (sec * 1000) / steps);
        this.active = toIdx;
        setTimeout(() => {
          from.pause();
          from.removeAttribute('src');
          this.crossfading = false;
          PlayerUI.setPlaying(true);
        }, sec * 1000 + 60);
        this.crossfading = true;
        return true;
      }

      await to.play();
      const gf = this.gains[fromIdx];
      const gt = this.gains[toIdx];
      const now = this.ctx.currentTime;
      gf.gain.cancelScheduledValues(now);
      gt.gain.cancelScheduledValues(now);
      gf.gain.setValueAtTime(1, now);
      gt.gain.setValueAtTime(0.0001, now);
      gf.gain.linearRampToValueAtTime(0.0001, now + sec);
      gt.gain.linearRampToValueAtTime(1, now + sec);
      this.crossfading = true;
      this.active = toIdx;
      setTimeout(() => {
        from.pause();
        from.removeAttribute('src');
        gf.gain.setValueAtTime(1, this.ctx.currentTime);
        this.crossfading = false;
        PlayerUI.setPlaying(true);
      }, sec * 1000 + 40);
      return true;
    } catch {
      return false;
    }
  },

  play() {
    this.resume();
    const p = this.current().play();
    return p && p.catch ? p.catch(() => {}) : Promise.resolve();
  },

  pause() {
    this.current().pause();
  },

  get paused() {
    const el = this.current();
    return el ? el.paused : true;
  },

  get currentTime() {
    const el = this.current();
    return el ? (el.currentTime || 0) * 1000 : 0;
  },

  get duration() {
    const el = this.current();
    const d = el ? el.duration : 0;
    return isFinite(d) ? d * 1000 : 0;
  },

  seek(ms) {
    const el = this.current();
    if (!el || !isFinite(el.duration)) return;
    el.currentTime = clamp(ms / 1000, 0, el.duration || 0);
  },

  setRate(r) {
    [...this.graphEls, ...this.directEls].forEach((el) => {
      el.playbackRate = r;
      el.preservesPitch = true;
      if ('mozPreservesPitch' in el) el.mozPreservesPitch = true;
    });
  },

  startLevelMeter() {
    if (!this.ready || this.mode !== 'graph' || !State.settings.normalize) return;
    clearInterval(this.levelTimer);
    const buf = new Float32Array(this.nodes.analyser.fftSize);
    this.levelTimer = setInterval(() => {
      this.nodes.analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      if (!rms) return;
      const db = 20 * Math.log10(rms);
      this.measuredRms = db;
      const adjust = clamp(-16 - db, -6, 6);
      this.nodes.preamp.gain.setTargetAtTime(Math.pow(10, adjust / 20), this.ctx.currentTime, 0.6);
    }, 800);
  },

  stopLevelMeter() {
    clearInterval(this.levelTimer);
    if (this.ready) this.nodes.preamp.gain.value = Math.pow(10, (State.settings.eq.preamp || 0) / 20);
  },

  /* ---------------------------- sleep timer ---------------------------- */
  sleepIn(minutes) {
    clearTimeout(this.sleepTimer);
    if (!minutes) {
      this.sleepAt = null;
      toast('Sleep timer off');
      PlayerUI.refreshTools();
      return;
    }
    this.sleepAt = Date.now() + minutes * 60000;
    this.sleepTimer = setTimeout(() => this.fadeOutAndStop(12), minutes * 60000);
    toast(`Sleep timer: ${minutes} min`);
    PlayerUI.refreshTools();
  },

  fadeOutAndStop(seconds) {
    if (!this.ready) return;
    if (this.mode === 'direct') {
      const el = this.current();
      const startVol = el.volume;
      const steps = Math.max(8, seconds * 10);
      let i = 0;
      clearInterval(this.fadeTimer);
      this.fadeTimer = setInterval(() => {
        i++;
        el.volume = clamp(startVol * (1 - i / steps), 0, 1);
        if (i >= steps) {
          clearInterval(this.fadeTimer);
          Player.pause();
          el.volume = State.settings.volume;
          this.sleepAt = null;
          PlayerUI.refreshTools();
          toast('Sleep timer ended playback');
        }
      }, 100);
      return;
    }
    const g = this.gains[this.active];
    const now = this.ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(1, now);
    g.gain.linearRampToValueAtTime(0.0001, now + seconds);
    setTimeout(() => {
      Player.pause();
      g.gain.setValueAtTime(1, this.ctx.currentTime);
      this.sleepAt = null;
      PlayerUI.refreshTools();
      toast('Sleep timer ended playback');
    }, seconds * 1000 + 60);
  },
};
