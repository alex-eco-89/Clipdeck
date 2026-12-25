# Security Policy

## Supported Versions

Security fixes are applied to the latest release on the `main` branch.

| Version | Supported |
| --- | --- |
| Latest release (`v1.x`) | Yes |
| Older releases | No |

## Security Model

ClipDeck processes audio and video files locally on the user's device without uploading media to a server. Key areas where security matters include:

- **Content Security Policy (CSP)** configured in `index.html`
- **Local media validation & safe JSON project import parsing** in `src/utils/security.ts` (prototype-pollution filtering, size limits, filename sanitization)
- **Export sanitization** (formula-injection neutralization for chapter/CSV exports)
- **Android native file handling** in `android-native/ClipDeckMediaPlugin.java` (`MediaStore`, SAF folder access, and `FileProvider` sharing)

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately using GitHub Security Advisories:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability** (or open a draft advisory).
3. Include a clear description, steps to reproduce, affected platform/version (Web PWA or Android APK), and any suggested mitigation.

If private vulnerability reporting is not yet enabled on the repository, please reach out directly to the maintainer (`@alex-eco-89`) before disclosing details publicly.

We will acknowledge receipt as soon as possible and coordinate a fix before public disclosure.
