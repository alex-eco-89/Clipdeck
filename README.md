# ClipDeck

On-device lossless stream clipper for splitting long podcasts and videos into 3–5 minute segments with **zero quality loss**. ClipDeck copies the original video and audio streams directly without re-encoding, keeping resolution, bitrate, and frame rate intact while processing everything locally in your browser or Android app.

## Features

- **Lossless on-device splitting** — Direct stream copy powered by [`mediabunny`](https://www.npmjs.com/package/mediabunny); no cloud uploads and no re-encoding.
- **Broad format support** — MP4, M4V, M4A, MOV, WebM, MKV, MP3, WAV, FLAC, OGG, and AAC (plus container selection for output).
- **Fixed & smart split modes** — Split long recordings into equal segments or customize boundaries with `expand`/`shrink` policies, timeline scrubbing, and clip looping.
- **Offline-first PWA** — Installable progressive web app with service worker caching (`vite-plugin-pwa`).
- **Low-memory mode** — Avoids in-memory `fastStart` buffering and warns on files over 1 GB for smoother processing on mid-range phones.
- **Native Android APK support** — Built via Capacitor in GitHub Actions with a custom [`ClipDeckMediaPlugin.java`](android-native/ClipDeckMediaPlugin.java) for:
  - Saving videos directly to **Gallery / Movies** (`Movies/ClipDeck`)
  - Saving clips to **Downloads** (`Download/ClipDeck`)
  - Saving audio to **Music / Podcasts** (`Music/ClipDeck`)
  - Picking any custom folder via the Storage Access Framework (SAF)
  - Sharing clips through the native Android Share Sheet (`FileProvider`)
- **Export utilities** — YouTube/Spotify-compatible timestamp chapters, CSV cue sheets, and validated JSON project plans.
- **Themes & UI** — Dark and light modes with 6 color palettes (`Studio`, `iOS`, `One UI`, `ColorOS`, `Amber`, `Rose`).
- **Security hardening** — Content Security Policy in `index.html`, safe JSON parsing against prototype pollution, filename hygiene, media extension validation, and formula-injection neutralization for exported chapters/CSVs.

## Downloads

Prebuilt Android APKs (`ClipDeck.apk`) are published on the [GitHub Releases](https://github.com/alex-eco-89/Clipdeck/releases) page via the [`build-apk.yml`](.github/workflows/build-apk.yml) workflow.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` / `K` | Play or pause playback |
| `←` / `→` | Seek back / forward 5s (`Shift`: 15s) |
| `J` / `L` | Seek back / forward 10s |
| `S` | Split clip at playhead |
| `I` / `O` | Set In / Out point on active clip |
| `R` | Toggle active clip loop |
| `M` | Mute or unmute audio |
| `[` / `]` | Jump to previous / next clip |
| `?` | Toggle shortcuts guide |

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, `lucide-react`
- **Media engine:** `mediabunny` (client-side demuxing/muxing)
- **PWA:** `vite-plugin-pwa` (Workbox)
- **Android wrapper:** Capacitor + custom Java plugin (`android-native/ClipDeckMediaPlugin.java`)

## Local Development

### Prerequisites

- Node.js 22+
- npm (or Bun — `bun.lock` is included)

### Setup

```bash
git clone https://github.com/alex-eco-89/Clipdeck.git
cd Clipdeck
npm install --legacy-peer-deps
npm run dev
```

The dev server starts on `http://localhost:3000`.

### Scripts

```bash
npm run dev       # Start Vite dev server
npm run build     # Build production bundle into dist/
npm run preview   # Preview production build locally
npm run lint      # Type-check with tsc --noEmit
npm run clean     # Remove dist/ and server.js
```

### Tests

Unit tests use Node's built-in test runner (`node:test`) via `tsx`:

```bash
npx tsx --test src/utils/*.test.ts
```

### Building the Android APK

The Android APK is automatically built and attached when a GitHub release is published (or manually via `workflow_dispatch`) using [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml).

## Project Structure

```text
android-native/          # Native Capacitor plugin (MediaStore, SAF, Share Sheet)
.github/workflows/       # CI checks and automated Android APK build workflows
src/
  components/            # Media stage, timeline scrubber, split controls, settings, modals
  hooks/                 # Online status, PWA install, wake lock hooks
  utils/                 # Media engine, export tools, save destinations, security, tests
```

## Contributing

Contributions, bug reports, and feature ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, guidelines, and verification steps, and please follow our [Code of Conduct](CODE_OF_CONDUCT.md).

For security vulnerabilities, please see [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Creator

Created by **Amit Kumar** ([@alex-eco-89](https://github.com/alex-eco-89) · Instagram [`@amit.eco`](https://instagram.com/amit.eco)).

## License

This project is licensed under the [MIT License](LICENSE).
