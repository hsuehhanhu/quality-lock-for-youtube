# Changelog

All notable changes to Video Quality Lock for YouTube are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## 1.0.0 – 2026-12-17

First version.

### What it does

- Sets every YouTube video to the quality you choose in the toolbar popup. If a video doesn't offer that quality, it uses the best one below it. If you choose something lower than anything the video offers, it uses the lowest one on offer.
- Applies the choice when a video loads, when you move to another video without a page reload, and straight away to a video that is already playing when you change the setting.
- Switches the quality back when YouTube changes it during playback, for example after an ad or a resize.
- Works on `https://www.youtube.com` and `https://m.youtube.com` only. It has no access to any other site.

### Popup

- **Preferred quality:**
  - Highest available (the default)
  - Auto (let YouTube decide)
  - 4320p (8K), 2160p (4K), 1440p, 1080p, 720p, 480p, 360p, 240p, 144p
- **Auto:** the extension doesn't force a quality. If it had locked the video earlier, it hands control back to YouTube once.
- **Remember the quality I pick on YouTube** (off by default):
  - When on, a quality you pick in YouTube's gear menu, Auto included, becomes your saved setting. It applies to later videos and syncs like any other setting.
  - When off, a manual pick in YouTube's menu is switched back to the popup's quality as soon as playback resumes.
- The popup updates live if the setting changes while it is open, for example from a pick on YouTube or from another device.

### Where settings are stored

- In `browser.storage.sync`, with a copy in `browser.storage.local`.
- Syncs between devices through Firefox Sync when "Add-ons" is ticked in Sync settings. It isn't cleared by clearing cookies or site data.
- If sync is unavailable, the local copy is used. Saving only fails if both areas fail. Stored values of the wrong type are ignored in favour of the defaults.

### Privacy

- Collects no data and makes no network requests. The manifest declares `data_collection_permissions: none`.
- The only permission is `storage`. The content scripts run only on `https://www.youtube.com` and `https://m.youtube.com`.

### How it works

- A content script in YouTube's own page context calls the player's quality methods, since extension code can't reach them. A second, normal content script reads the settings from extension storage and relays them to it with `window.postMessage`.
- Both scripts are self-contained files, so nothing is added to YouTube's page globals.

### Requirements

- Firefox 140 or later, or Firefox for Android 142 or later. The extension itself needs Firefox 128 (content scripts that run in the page's context). The higher minimums are the first versions that read the `data_collection_permissions` key, so that Mozilla's validation report is clean.

### Development

- Written in TypeScript and built with Vite+ (`vp build` for the popup, `vp pack` for the two content scripts). Packages are managed with pnpm.
- 65 unit tests (Vitest) cover quality selection, storage, the page script, the bridge, and the two scripts working together.
- `pnpm verify` runs formatting, lint and type checks, the tests, the build and `web-ext lint`.

### Known limitations

- **Not yet tried against the live YouTube site.** The tests use fakes for the player, so these points are unconfirmed:
  - Releasing the lock for Auto uses `setPlaybackQualityRange("auto", "auto")`. YouTube may not accept "auto" there.
  - The "remember" option finds the quality menu by the CSS class `.ytp-quality-menu .ytp-menuitem` and reads each row's text. A YouTube redesign of that menu would break it.
  - Auto is detected as the last row of that menu, or any row whose text says "auto".
- Temporary add-ons loaded from `about:debugging` don't take part in cross-device sync.
