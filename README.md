# UpZe — music player for the web

A complete, serverless music player you can host on **GitHub Pages** in about two minutes.
Search and stream from public catalogues, queue songs, build playlists, run a real 10-band EQ,
read synced lyrics, download for offline — all in the browser. No backend, no account, no tracking.

> Port of [UpZe](https://github.com/kulana121-bit/UpZe-music) (Android, Kotlin + Compose), same design
> language and the same playback model, rebuilt for the web. GPL-3.0.

---

## Deploy it on GitHub Pages

1. Create a repository and push these files to the **`main`** branch:

   ```bash
   git init
   git add .
   git commit -m "UpZe web"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```

2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

3. That's it. The included workflow (`.github/workflows/pages.yml`) publishes on every push to
   `main`. Your site appears at `https://<you>.github.io/<repo>/` in a minute or two.

No build step, no `npm install`, no environment variables. It is plain HTML, CSS and JavaScript.

### Run it locally

```bash
python3 -m http.server 8000     # then open http://localhost:8000
```

Double-clicking `index.html` also works, but a real origin is better: `file://` pages get no service
worker, and Safari blocks `localStorage` there.

---

## How it works without a server

Browsers cannot call YouTube or JioSaavn directly — they are not CORS-friendly. So the app uses
**public, CORS-open** services instead, straight from the page:

| What | Where it comes from |
|---|---|
| YouTube Music | Public **Invidious** instances (`/api/v1/search`, `/api/v1/videos`) with `local=true` streaming, so audio is proxied by the instance and the browser can decode it |
| JioSaavn | Public catalogue APIs (`/api/search/songs`, `/api/albums`, `/api/playlists`, `/api/artists`) that return decrypted CDN links |
| Lyrics | [LRCLIB](https://lrclib.net) |
| Radio | [radio-browser.info](https://www.radio-browser.info) |
| Your files | Read locally with the File API; tags parsed from ID3v2 / FLAC / M4A |
| Library | `localStorage`; downloads in `IndexedDB` |

**Nothing is proxied by this project.** There is no server component at all.

### When a server is down

Public instances come and go. The app keeps a list, tries them in order, remembers failures for a
few minutes and retries the next one automatically. If a play fails on the first tap, that is usually
a slow instance — press play again or open **Settings → Sources → Test all** to see which servers
answer and paste a working one in.

The community list of live Invidious instances:
<https://api.invidious.io/instances.json>

You can also edit the defaults in `assets/js/01-sources.js` (`DEFAULT_PROVIDERS`).

---

## Two output paths (why the EQ sometimes greys out)

The 10-band EQ, preamp, bass, 3D width and limiter run on **Web Audio**, which needs the audio to be
CORS-clean. So:

- **Invidious streams** (`local=true`) are CORS-clean → full engine, EQ works.
- **JioSaavn CDN links** do not send CORS headers → the track plays through the *direct* path, and
  the player says **"Direct output"**. Playback, volume, crossfade and the sleep fade all still work;
  the EQ cannot. Nothing is faked.

The router prefers a CORS-clean stream when the same song exists on another enabled source.

---

## Features

- **Home / Explore / Search / Library / Settings**, with per-tab back stacks
- **Search** across every enabled source at once, merged and de-duplicated
- **Queue**: reorder by drag, play next, shuffle, repeat one/all, up to 10 named queues
- **Playlists**, liked songs, history, stats, backup/restore (JSON), M3U export
- **Sound engine**: 10-band graphic EQ + presets, preamp, bass shelf, mid/side stereo width,
  3D depth (Haas delay), peak limiter, loudness levelling, A/B bypass
- **Player**: crossfade 0–12 s, gapless pre-buffer, sleep timer with fade, 0.5–2× speed,
  synced lyrics, queue pane, credits pane, Media Session (lock-screen controls)
- **Downloads** for offline playback, plus local file playback with artwork
- **Themes**: dark / light / pure black, accent picker, corner and type dials, reduced motion
- **PWA**: installable, app shell cached by a service worker
- **Keyboard**: `Space` play, `←/→` seek, `Shift+←/→` track, `S` shuffle, `R` repeat, `L` like,
  `Q` queue, `/` search, `M` mute

---

## Updating a deployed copy

Browsers keep the app shell in a service worker cache. After you change any file, bump the version
string at the top of `sw.js`:

```js
const VERSION = 'upze-v2.0.1';
```

Push, wait for the Action to finish, and reload — the new worker replaces the old cache.

## Known limits (honest list)

- **YouTube playback depends on third-party instances.** If every instance in your list is down,
  YouTube songs will not play. JioSaavn usually still works.
- **No EQ on JioSaavn streams** — see "Two output paths" above.
- **Downloads only work for CORS-clean streams** (YouTube/Invidious, local files). JioSaavn's CDN
  refuses cross-origin reads, so those downloads fail with a clear message.
- **No albums/artists browsing for YouTube** — Invidious only gives search + video. JioSaavn has full
  album/playlist/artist pages.
- **No accounts or sync.** The library lives in your browser. Use Backup to move it.
- **Not ported** (Android-only, or needs a server): MediaStore scanning, USB DAC bit-perfect output,
  widgets, Chromecast, UpZe Together rooms, mic fingerprint recognition, Last.fm scrobbling.

---

## Privacy

No analytics, no cookies, no account. Search terms go to the public instance/API you selected; your
library and settings never leave the browser.

## Legal

This project does not host or store any audio. It plays what public catalogues serve, for personal
use. JioSaavn, YouTube and their catalogues belong to their owners; the APIs used here are unofficial
and unaffiliated. Respect the terms of service of the services you use.

## Licence

GPL-3.0 — see [LICENSE](LICENSE). Based on UpZe by Ravi Jangra.

## Credits

- [UpZe](https://github.com/kulana121-bit/UpZe-music) — design, playback model, sound engine
- [Invidious](https://invidious.io) — the YouTube front-end this app reads from
- [LRCLIB](https://lrclib.net) — lyrics
- [radio-browser.info](https://www.radio-browser.info) — radio directory
- [AutoEq](https://github.com/jaakkopasanen/AutoEq) — headphone correction profiles
