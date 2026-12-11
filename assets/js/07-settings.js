/* ==========================================================================
   UpZe web — settings pages
   ========================================================================== */

const ACCENTS = ['#b9c3ff', '#9cd5ae', '#f2b8b5', '#e8c88a', '#c3a6ff', '#8fd3e8', '#ffb38a', '#a8d5a2'];

function switchRow(label, sub, on, act, extra = '') {
  return `<div class="set-row" data-act="${act}">
    <div class="t"><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>
    ${extra}
    <div class="switch ${on ? 'on' : ''}"></div>
  </div>`;
}

function linkRow(iconName, label, sub, act, val = '', page = '') {
  return `<div class="set-row" data-act="${act}" ${page ? `data-page="${page}"` : ''}>
    <span class="icon">${icon(iconName)}</span>
    <div class="t"><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>
    ${val ? `<span class="val">${esc(val)}</span>` : ''}
    ${icon('chevron-right', 'sm')}
  </div>`;
}

/* ---------------------------------------------------------------- settings */

function screenSettings() {
  const s = State.settings;
  const enabled = Object.keys(s.sources).filter((k) => s.sources[k]);
  const eqOn = s.eq.enabled;
  const eqSummary = eqOn ? `${s.eq.preset}${s.eq.bass ? ' · bass ' + s.eq.bass + 'dB' : ''}` : 'Off';
  return `<div class="page">
    <div class="settings-group">
      <h3>Listening</h3>
      <div class="set-card">
        ${linkRow('sliders', 'Playback', s.gapless ? 'Gapless' : s.crossfadeSec ? `Crossfade ${s.crossfadeSec}s` : 'No crossfade', 'settings-page', '', 'playback')}
        ${linkRow('headphones', 'Sound', eqSummary, 'settings-page', '', 'sound')}
        ${linkRow('gauge', 'Audio quality', s.quality === 'high' ? 'Best available' : 'Data saver', 'settings-page', '', 'quality')}
        ${linkRow('activity', 'Your stats', 'Most played songs, artists and albums', 'route', '')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Sources</h3>
      <div class="set-card">
        ${linkRow('wifi', 'Sources', `${enabled.length} on · ${s.priority.filter((p) => s.sources[p]).slice(0, 3).map(sourceLabel).join(' › ')}`, 'settings-page', '', 'sources')}
        ${linkRow('cast', 'Integrations', 'Last.fm, local files', 'settings-page', '', 'integrations')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Look</h3>
      <div class="set-card">
        ${linkRow('palette', 'Appearance', `${s.theme === 'black' ? 'Pure black' : s.theme === 'light' ? 'Light' : 'Dark'}${s.accent ? ' · custom accent' : ''}`, 'settings-page', '', 'appearance')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Data</h3>
      <div class="set-card">
        ${linkRow('database', 'Storage', 'Downloads, artwork and lyrics', 'settings-page', '', 'storage')}
        ${linkRow('download', 'Backup & restore', 'Save liked songs, playlists and settings to a file', 'settings-page', '', 'backup')}
        ${linkRow('shield', 'Privacy', s.incognito ? 'Incognito on' : 'Incognito, history, clear data', 'settings-page', '', 'privacy')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Help</h3>
      <div class="set-card">
        ${linkRow('activity', 'Diagnostics', 'Test every source', 'settings-page', '', 'diagnostics')}
        ${linkRow('info', 'About UpZe', 'Version 1.23.1 (web)', 'settings-page', '', 'about')}
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------------- settings subpages */

function screenSettingsPage(route) {
  const page = route.page;
  const map = {
    playback: pagePlayback,
    sound: pageSound,
    quality: pageQuality,
    sources: pageSources,
    appearance: pageAppearance,
    storage: pageStorage,
    backup: pageBackup,
    privacy: pagePrivacy,
    diagnostics: pageDiagnostics,
    about: pageAbout,
    integrations: pageIntegrations,
  };
  const fn = map[page];
  if (!fn) return `<div class="page">${emptyHTML('info', 'Unknown page', 'That settings page does not exist.')}</div>`;
  return `<div class="page">${fn()}</div>`;
}

function pagePlayback() {
  const s = State.settings;
  return `
    <div class="settings-group">
      <h3>Transitions</h3>
      <div class="set-card">
        <div class="set-row" style="cursor:default;flex-direction:column;align-items:stretch;gap:10px">
          <div class="rowflex"><div class="t"><b>Crossfade</b><small>${s.crossfadeSec ? `Fades over ${s.crossfadeSec} seconds` : 'Off — gapless when possible'}</small></div><span class="val">${s.crossfadeSec}s</span></div>
          <input type="range" min="0" max="12" step="1" value="${s.crossfadeSec}" data-set="crossfadeSec" style="--pct:${(s.crossfadeSec / 12) * 100}%">
        </div>
        ${switchRow('Gapless', 'Pre-buffer the next song so it starts instantly', s.gapless, 'toggle-gapless')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Playback</h3>
      <div class="set-card">
        ${switchRow('Autoplay similar songs', 'Keep the queue going with songs near what you are playing', s.autoplaySimilar, 'toggle-autoplay')}
        ${switchRow('Loudness levelling', 'Rides gain toward −16 dBFS RMS. Not lossless, not ReplayGain tags', s.normalize, 'toggle-normalize')}
        ${switchRow('Show explicit badge', 'Marks explicit tracks with an E', s.explicit, 'toggle-explicit')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Playback speed</h3>
      <div class="set-card pad">
        <div class="rowflex"><span class="small muted" style="flex:1">Keep pitch when slowing down</span><span class="val">${Player.rate}×</span></div>
        <input type="range" min="0.5" max="2" step="0.05" value="${Player.rate}" data-set="rate" style="--pct:${((Player.rate - 0.5) / 1.5) * 100}%">
      </div>
    </div>
    <div class="settings-group">
      <h3>Volume</h3>
      <div class="set-card pad">
        <input type="range" min="0" max="1" step="0.01" value="${s.volume}" data-set="volume" style="--pct:${s.volume * 100}%">
      </div>
    </div>`;
}

function pageQuality() {
  const s = State.settings;
  return `
    <div class="settings-group">
      <h3>Streaming quality</h3>
      <div class="set-card">
        ${['high', 'low']
          .map(
            (q) => `<div class="set-row" data-act="set-quality" data-q="${q}">
              <span class="icon">${icon(q === 'high' ? 'headphones' : 'wifi-off')}</span>
              <div class="t"><b>${q === 'high' ? 'Best available' : 'Data saver'}</b><small>${q === 'high' ? 'JioSaavn 320 kbps AAC where the catalogue has it, YouTube Music highest audio track' : 'JioSaavn 96 kbps, lighter on metered connections'}</small></div>
              ${s.quality === q ? icon('check') : ''}
            </div>`
          )
          .join('')}
      </div>
    </div>
    <p class="small muted">UpZe never re-encodes audio. "Best available" asks each catalogue for its highest rendition; the real bitrate is shown on the player.</p>`;
}

function pageSources() {
  const s = State.settings;
  const list = s.priority.filter((p) => SOURCES[p] && p !== 'local');
  const inv = (s.providers.invidious || []).join('\n');
  const js = (s.providers.jiosaavn || []).join('\n');
  return `
    <div class="settings-group">
      <h3>Servers</h3>
      <div class="set-card pad">
        <p class="small muted" style="margin:0 0 12px">
          This site has no backend. YouTube Music is fetched through public Invidious instances and JioSaavn through a
          public catalogue API. When one is down, the app tries the next in the list.
        </p>
        <label class="small muted" style="display:block;margin-bottom:6px">Invidious instances — one per line, first that answers wins</label>
        <textarea class="field" id="invidious-field" rows="7" spellcheck="false">${esc(inv)}</textarea>
        <label class="small muted" style="display:block;margin:14px 0 6px">JioSaavn API — one per line</label>
        <textarea class="field" id="jiosaavn-field" rows="3" spellcheck="false">${esc(js)}</textarea>
        <div class="rowflex" style="margin-top:12px;gap:8px;flex-wrap:wrap">
          <button class="btn primary sm" data-act="save-providers">${icon('check')} Save &amp; test</button>
          <button class="btn sm ghost" data-act="run-diag">${icon('activity')} Test all</button>
          <button class="btn sm ghost" data-act="reset-providers">Reset list</button>
        </div>
        <p class="small muted" style="margin:12px 0 0">
          Public instances come and go. The community list lives at
          <a href="https://api.invidious.io/instances.json" target="_blank" rel="noopener">api.invidious.io</a> — paste any working one above.
        </p>
      </div>
    </div>
    <div class="settings-group">
      <h3>Sources &amp; priority</h3>
      <div class="set-card">
        ${list
          .map(
            (id, i) => `<div class="set-row" data-act="toggle-source" data-id="${id}">
              <span class="icon">${icon(id === 'radio' ? 'radio' : id === 'youtube' ? 'play' : 'music-note')}</span>
              <div class="t"><b>${esc(sourceLabel(id))}</b><small>${i === 0 ? 'Tried first' : 'Fallback ' + i}</small></div>
              <button class="ibtn sm" data-act="move-source" data-id="${id}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>${icon('chevron-up', 'sm')}</button>
              <button class="ibtn sm" data-act="move-source" data-id="${id}" data-dir="1" ${i === list.length - 1 ? 'disabled' : ''}>${icon('chevron-down', 'sm')}</button>
              <div class="switch ${s.sources[id] ? 'on' : ''}"></div>
            </div>`
          )
          .join('')}
      </div>
      <p class="small muted">When a source cannot play a song, the router tries the next one and matches on title, artist and duration, then prefers a stream the browser can run through the EQ.</p>
    </div>
    <div id="diag-out">${diagHTML(State.ui.diag || [])}</div>`;
}

function pageAppearance() {
  const s = State.settings;
  return `
    <div class="settings-group">
      <h3>Theme</h3>
      <div class="set-card">
        ${[
          ['dark', 'Dark', 'The default — calm surfaces on near-black'],
          ['light', 'Light', 'Bright surfaces, same accent'],
          ['black', 'Pure black', 'True #000 for OLED'],
        ]
          .map(
            ([id, label, sub]) => `<div class="set-row" data-act="set-theme" data-theme-id="${id}">
              <span class="icon">${icon(id === 'light' ? 'sun' : 'moon')}</span>
              <div class="t"><b>${label}</b><small>${sub}</small></div>
              ${s.theme === id ? icon('check') : ''}
            </div>`
          )
          .join('')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Accent</h3>
      <div class="set-card pad">
        <div class="rowflex wrap" style="gap:10px">
          ${ACCENTS.map(
            (c) => `<button class="ibtn" style="background:${c};width:34px;height:34px;border:2px solid ${s.accent === c ? 'var(--text)' : 'transparent'}" data-act="set-accent" data-c="${c}" title="${c}"></button>`
          ).join('')}
          <input type="color" id="accent-custom" value="${s.accent || '#b9c3ff'}" style="width:34px;height:34px;border:0;background:none;padding:0;border-radius:50%;cursor:pointer">
        </div>
        <button class="btn sm ghost" style="margin-top:12px" data-act="reset-accent">Reset to default</button>
      </div>
    </div>
    <div class="settings-group">
      <h3>Dials</h3>
      <div class="set-card pad">
        <div class="rowflex"><span class="small muted" style="flex:1">Corner radius</span><span class="val">${s.cornerScale.toFixed(2)}×</span></div>
        <input type="range" min="0" max="1.6" step="0.05" value="${s.cornerScale}" data-set="cornerScale" style="--pct:${(s.cornerScale / 1.6) * 100}%">
        <div class="rowflex" style="margin-top:14px"><span class="small muted" style="flex:1">Type scale</span><span class="val">${s.typeScale.toFixed(2)}×</span></div>
        <input type="range" min="0.85" max="1.25" step="0.01" value="${s.typeScale}" data-set="typeScale" style="--pct:${((s.typeScale - 0.85) / 0.4) * 100}%">
      </div>
    </div>
    <div class="settings-group">
      <h3>Motion</h3>
      <div class="set-card">
        ${switchRow('Reduce motion', 'Cuts animations to near-zero', s.reduceMotion, 'toggle-motion')}
      </div>
    </div>`;
}

function pageSound() {
  return `
    <div class="settings-group">
      <h3>Equaliser</h3>
      <div class="set-card pad">
        ${eqPanelHTML()}
      </div>
    </div>
    <div class="settings-group">
      <h3>AutoEq</h3>
      <div class="set-card pad">
        <p class="small muted" style="margin:0 0 10px">Headphone correction profiles. Search AutoEq's catalogue, or drop a ParametricEQ.txt here.</p>
        <div class="rowflex" style="gap:8px">
          <input class="field" id="autoeq-q" placeholder="e.g. HD 600, AirPods Pro">
          <button class="btn primary sm" data-act="autoeq-search">${icon('search')}</button>
        </div>
        <div id="autoeq-results" style="margin-top:10px"></div>
        <button class="btn sm ghost" style="margin-top:10px" data-act="autoeq-file">${icon('folder')} Import ParametricEQ.txt</button>
      </div>
    </div>`;
}

function eqPanelHTML() {
  const e = State.settings.eq;
  return `
    <div class="rowflex" style="margin-bottom:8px">
      <div class="t" style="flex:1"><b>Graphic EQ</b><div class="small muted">10 bands · 31 Hz – 16 kHz</div></div>
      <button class="btn sm ${e.enabled ? 'primary' : 'ghost'}" data-act="toggle-eq">${e.enabled ? 'On' : 'Bypass'}</button>
    </div>
    <div class="preset-row">
      ${Object.keys(EQ_PRESETS)
        .map((p) => `<button class="chip ${e.preset === p ? 'active' : ''}" data-act="eq-preset" data-p="${p}">${p}</button>`)
        .join('')}
    </div>
    <div class="eq-bands" id="eq-bands">
      ${EQ_FREQS.map(
        (f, i) => `
        <div class="eq-band" data-band="${i}">
          <div class="db" id="eq-db-${i}">${e.bands[i] ? (e.bands[i] > 0 ? '+' : '') + e.bands[i] : '0'}</div>
          <div class="track" data-band="${i}">
            <div class="fill" id="eq-fill-${i}"></div>
            <div class="knob" id="eq-knob-${i}"></div>
          </div>
          <div class="hz">${f >= 1000 ? f / 1000 + 'k' : f}</div>
        </div>`
      ).join('')}
    </div>
    <div class="settings-group" style="margin-top:18px">
      <div class="set-card">
        <div class="set-row" style="cursor:default;flex-direction:column;align-items:stretch;gap:8px">
          <div class="rowflex"><div class="t"><b>Preamp</b><small>Headroom before the limiter</small></div><span class="val" id="preamp-val">${e.preamp > 0 ? '+' : ''}${e.preamp} dB</span></div>
          <input type="range" min="-12" max="12" step="1" value="${e.preamp}" data-set="preamp" style="--pct:${((e.preamp + 12) / 24) * 100}%">
        </div>
        <div class="set-row" style="cursor:default;flex-direction:column;align-items:stretch;gap:8px">
          <div class="rowflex"><div class="t"><b>Bass boost</b><small>Low shelf at 110 Hz</small></div><span class="val" id="bass-val">${e.bass > 0 ? '+' : ''}${e.bass} dB</span></div>
          <input type="range" min="0" max="12" step="1" value="${e.bass}" data-set="bass" style="--pct:${(e.bass / 12) * 100}%">
        </div>
        <div class="set-row" style="cursor:default;flex-direction:column;align-items:stretch;gap:8px">
          <div class="rowflex"><div class="t"><b>Stereo width</b><small>Mid/side widening — 0 collapses to mono</small></div><span class="val" id="width-val">${(e.width || 0).toFixed(2)}</span></div>
          <input type="range" min="0" max="2" step="0.05" value="${e.width || 0}" data-set="width" style="--pct:${((e.width || 0) / 2) * 100}%">
        </div>
        <div class="set-row" style="cursor:default;flex-direction:column;align-items:stretch;gap:8px">
          <div class="rowflex"><div class="t"><b>3D depth</b><small>Haas delay on the side signal — a wider, deeper image</small></div><span class="val" id="spatial-val">${(e.spatial || 0).toFixed(2)}</span></div>
          <input type="range" min="0" max="1" step="0.05" value="${e.spatial || 0}" data-set="spatial" style="--pct:${(e.spatial || 0) * 100}%">
        </div>
      </div>
    </div>
    <div class="rowflex" style="margin-top:12px;gap:8px">
      <button class="btn sm ghost" data-act="eq-reset">${icon('refresh')} Reset</button>
      <button class="btn sm ghost" data-act="eq-flat">Flat</button>
    </div>`;
}

function pageStorage() {
  const dl = State.lib.downloads;
  const bytes = dl.reduce((a, t) => a + (t.bytes || 0), 0);
  return `
    <div class="settings-group">
      <h3>Downloads</h3>
      <div class="set-card">
        <div class="set-row" style="cursor:default">
          <span class="icon">${icon('download')}</span>
          <div class="t"><b>${dl.length} songs</b><small>${(bytes / 1048576).toFixed(1)} MB in this browser</small></div>
        </div>
        ${linkRow('trash', 'Remove all downloads', 'Frees the space; songs stay in your library', 'clear-downloads')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Caches</h3>
      <div class="set-card">
        ${linkRow('refresh', 'Clear artwork cache', 'Re-fetches cover art next time', 'clear-art')}
        ${linkRow('lyrics', 'Clear lyric cache', 'Lyrics are fetched again on demand', 'clear-lyrics')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Everything</h3>
      <div class="set-card">
        ${linkRow('trash', 'Delete all local data', 'Liked songs, playlists, history, downloads and settings', 'clear-all')}
      </div>
    </div>`;
}

function pageBackup() {
  return `
    <div class="settings-group">
      <h3>Export</h3>
      <div class="set-card">
        ${linkRow('arrow-down', 'Save a backup file', 'Liked songs, playlists, queues, history and settings as JSON', 'export-backup')}
        ${linkRow('external-link', 'Export playlists as M3U', 'A plain text playlist other players understand', 'export-m3u')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Import</h3>
      <div class="set-card">
        ${linkRow('folder', 'Restore from a backup file', 'Merges into what is here now', 'import-backup')}
      </div>
    </div>
    <p class="small muted">Backups never include audio. Downloaded files stay in this browser.</p>`;
}

function pagePrivacy() {
  const s = State.settings;
  return `
    <div class="settings-group">
      <h3>Privacy</h3>
      <div class="set-card">
        ${switchRow('Incognito', 'Play without writing to history or stats', s.incognito, 'toggle-incognito')}
        ${linkRow('clock', 'Clear history', `${State.lib.history.length} entries`, 'clear-history')}
        ${linkRow('activity', 'Clear listening stats', 'Resets play counts', 'clear-stats')}
      </div>
    </div>
    <div class="settings-group">
      <h3>What leaves this device</h3>
      <div class="set-card pad">
        <p class="small" style="margin:0 0 8px">Search terms go straight from your browser to the public Invidious instance and JioSaavn API in the list above. There is no analytics, no account and no telemetry anywhere in this build.</p>
        <p class="small muted" style="margin:0">Your library, playlists, queues and settings live in this browser's localStorage; downloads live in IndexedDB. Nothing is uploaded.</p>
      </div>
    </div>`;
}

function pageDiagnostics() {
  const d = State.ui.diag || [];
  return `
    <div class="settings-group">
      <h3>Servers</h3>
      <div class="set-card">
        ${linkRow('activity', 'Test every server', 'Search, resolve a stream and read CORS headers', 'run-diag')}
        ${linkRow('refresh', 'Forget cached failures', 'Re-try instances marked as down', 'clear-bad-hosts')}
      </div>
    </div>
    <div id="diag-out">${diagHTML(d)}</div>
    <div class="settings-group">
      <h3>Browser</h3>
      <div class="set-card pad">
        <p class="small muted" style="margin:0 0 6px">Web Audio: ${Engine.ready ? 'running' : 'idle (starts on first play)'}</p>
        <p class="small muted" style="margin:0 0 6px">Sample rate: ${Engine.ctx ? Engine.ctx.sampleRate + ' Hz' : '—'}</p>
        <p class="small muted" style="margin:0 0 6px">Output path: ${Engine.mode === 'graph' ? 'full engine (EQ available)' : 'direct (source sends no CORS headers)'}</p>
        <p class="small muted" style="margin:0">Media Session: ${'mediaSession' in navigator ? 'available' : 'not available'}</p>
      </div>
    </div>`;
}

function diagHTML(rows) {
  if (!rows || !rows.length) return '';
  return `<div class="settings-group"><div class="set-card">
    ${rows
      .map(
        (r) => `<div class="set-row" style="cursor:default">
          <span class="status-dot ${r.ok ? 'ok' : 'bad'}"></span>
          <div class="t"><b>${esc(r.name)}</b><small>${esc(r.detail || '')}</small></div>
          ${r.ms != null ? `<span class="val">${r.ms} ms</span>` : ''}
        </div>`
      )
      .join('')}
  </div></div>`;
}

function pageIntegrations() {
  const s = State.settings;
  return `
    <div class="settings-group">
      <h3>Last.fm</h3>
      <div class="set-card pad">
        <p class="small muted" style="margin:0 0 10px">Scrobbling needs a server to sign the request, so it is left out of this static build. Your username is stored for the export only.</p>
        <input class="field" id="lastfm-field" value="${esc(s.lastfmUser)}" placeholder="Last.fm username">
        <button class="btn sm primary" style="margin-top:10px" data-act="save-lastfm">${icon('check')} Save</button>
      </div>
    </div>
    <div class="settings-group">
      <h3>Local files</h3>
      <div class="set-card">
        ${linkRow('folder', 'Add files from this device', 'FLAC, MP3, M4A, WAV, OGG — read locally', 'pick-files')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Not available in a browser</h3>
      <div class="set-card pad">
        <p class="small" style="margin:0 0 8px">These Android-only features have no web equivalent, so they are left out rather than faked:</p>
        <ul class="small muted" style="margin:0;padding-left:18px;line-height:1.7">
          <li>MediaStore scanning and USB DAC bit-perfect output</li>
          <li>Android widgets and the lock-screen media controls (Media Session covers the system UI)</li>
          <li>Chromecast and UpZe Together rooms</li>
          <li>Keyless audio fingerprint recognition from the mic</li>
        </ul>
      </div>
    </div>`;
}

function pageAbout() {
  return `
    <div class="settings-group">
      <div class="set-card pad center">
        <div style="font-size:2rem;font-weight:800;letter-spacing:-0.03em">UpZe</div>
        <div class="small muted">Version 1.23.1 · web build</div>
        <p class="small muted" style="margin:14px 0 0">A free music player for the open web. Same design, same sound engine, same source router as the Android app.</p>
      </div>
    </div>
    <div class="settings-group">
      <h3>Shortcuts</h3>
      <div class="set-card pad">
        ${[
          ['Space', 'Play / pause'],
          ['← / →', 'Seek 5 seconds'],
          ['Shift + ← / →', 'Previous / next song'],
          ['S', 'Shuffle'],
          ['R', 'Repeat'],
          ['L', 'Like the current song'],
          ['Q', 'Queue'],
          ['/', 'Search'],
          ['Esc', 'Close the player'],
        ]
          .map(([k, v]) => `<div class="bar-row"><code style="min-width:110px;font-size:0.78rem">${k}</code><span class="muted">${v}</span></div>`)
          .join('')}
      </div>
    </div>
    <div class="settings-group">
      <h3>Credits</h3>
      <div class="set-card pad">
        <p class="small muted" style="margin:0 0 8px">Design and playback model follow UpZe (GPL-3.0). Catalogues: JioSaavn, YouTube Music, Radio Browser. Lyrics: LRCLIB. Headphone profiles: AutoEq.</p>
        <p class="small muted" style="margin:0">UpZe does not host audio. It plays what public catalogues serve, for personal use.</p>
      </div>
    </div>`;
}
