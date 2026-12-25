# Contributing to ClipDeck

Thank you for your interest in contributing to ClipDeck! Whether you're reporting a bug, improving documentation, or submitting code, your help is appreciated.

Please note that participation in this project is governed by our [Code of Conduct](CODE_OF_CONDUCT.md).

## Getting Started

1. Fork the repository and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/Clipdeck.git
   cd Clipdeck
   ```
2. Install dependencies (Node.js 22+ recommended):
   ```bash
   npm install --legacy-peer-deps
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

## Before Opening a Pull Request

Run the same checks used in CI:

```bash
npm run lint                        # Type-check with tsc --noEmit
npx tsx --test src/utils/*.test.ts  # Run unit tests
npm run build                       # Verify production build
```

## Guidelines

- **Keep processing local:** ClipDeck is built around on-device, privacy-preserving lossless stream copying. Avoid introducing server uploads or unnecessary external network requests.
- **Respect security boundaries:** Follow the helpers in `src/utils/security.ts` for validating media files, parsing imported JSON, sanitizing filenames, and neutralizing formula injection in exported text/CSV files.
- **Stay focused:** Keep PRs small and focused on one bug fix or feature. Add or update unit tests in `src/utils/*.test.ts` when changing utility logic.
- **Commit messages:** Use clear, concise messages (e.g., `feat: ...`, `fix: ...`, `docs: ...`, `test: ...`).

## Reporting Bugs & Requesting Features

Use the GitHub issue templates to report bugs or propose new features:

- For **media engine issues**, include the container/codec (e.g. MP4, MOV, MKV, WebM, MP3), approximate file size/duration, and whether **Low-memory mode** was enabled.
- For **Android APK issues**, include the release version (e.g. `v1.3.0`), Android version, and save destination (`Gallery`, `Downloads`, `Music`, `Folder`, or `Share`).

## License

By contributing to ClipDeck, you agree that your contributions will be licensed under the [MIT License](LICENSE).
