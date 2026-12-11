# UpZe Web

The web version of **UpZe**, Ravi's Android music player
([kulana121-bit/UpZe-music](https://github.com/kulana121-bit/UpZe-music)) —
same idea, in the browser: no ads, no account, no telemetry.

## What works

- **Streaming** — JioSaavn catalogue (up to 320 kbps AAC), YouTube songs
  via Invidious with Piped fallback (search, trending, suggestions,
  related, streams), Audius,
  Internet Archive, live radio (Radio Browser), hearthis.at, iTunes
  previews, Jamendo (with your free client_id), your own
  Subsonic/Navidrome or Jellyfin server, and your own audio files
  (picker or drag & drop).
- **Search** — songs, artists, albums and playlists across every enabled
  source, with voice search and recent searches.
- **Player** — Aura-style full player (Square / Circle / Vinyl artwork),
  mini player + capsule dock like the Android app, queue with reorder,
  up to 10 named queues, shuffle, repeat, infinite play, crossfade
  (0–12 s), sleep timer, playback speed 0.5–2×, related songs.
- **Sound engine** — 10-band EQ with presets, preamp, bass boost, stereo
  widener, 3D Sound, peak limiter, A/B bypass, live visualizer
  (WebAudio; applies to CORS-open streams).
- **Lyrics** — synced lyrics from LRCLIB with offset and Motion Lyrics.
- **Library** — liked songs, playlists, history, offline downloads
  (IndexedDB), stats / Wrapped, backup export & import.
- **Appearance** — Dark / Light / Pure black / Monochrome, 8 theme
  presets (Obsidian, Paper, Nord, Vaporwave, AMOLED, Solar, Monochrome,
  Terminal), accent colours, corner roundness, text size.
- **PWA** — installable, offline app shell, MediaSession lock-screen
  controls, keyboard shortcuts (Space, ←/→, N/P).

## Honest web limits

A static web page cannot do everything the Android app does:

- **YouTube Music / Spotify streaming** — no CORS and sign-in cookies are
  unavailable to a web page, so those catalogues can't stream here.
- **Android Auto, home-screen widgets, USB-DAC bit-perfect output,
  song recognition** — OS-level features with no browser equivalent.

For those, use the [Android app](https://github.com/kulana121-bit/UpZe-music/releases).

## Run it

It's a static site — open `index.html`, or serve the folder:

```sh
python3 -m http.server 8000
```

Deployed with GitHub Pages from the `main` branch.

## Disclaimer

UpZe Web hosts no music. It plays streams from the services above, your
own files and your own servers. Respect the terms of service of every
service you use and the copyright of the music you play. Not affiliated
with JioSaavn, Audius, Apple or any other service it can connect to.

Made by **Ravi**.
