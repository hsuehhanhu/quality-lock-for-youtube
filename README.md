# Video Quality Lock for YouTube

A small Firefox extension (Manifest V3, Firefox 140+, Firefox for Android 142+) that sets YouTube videos to your preferred quality. If a video doesn't offer that quality, it uses the best one below it.

## Use

1. Click the toolbar icon and pick a quality:
   - **Highest available** (the default)
   - **Auto**, which leaves YouTube's own automatic quality alone
   - a fixed quality from 4320p down to 144p
2. Open any YouTube video. The setting applies when you click through to another video, and right away to a video that is already playing.
3. Optional: tick **Remember the quality I pick on YouTube**. Then a quality you pick in YouTube's gear menu (Auto included) becomes the saved setting. With it off, the extension switches a manual pick back as soon as playback resumes.

That option reads the rows of YouTube's quality menu (`.ytp-quality-menu .ytp-menuitem`) by their text, so a redesign of that menu could break it. Everything else uses the player's own API.

See [CHANGELOG.md](CHANGELOG.md) for version notes.

## Where the setting is stored

In `browser.storage.sync`, with a copy in `browser.storage.local`. It syncs through Firefox Sync (tick "Add-ons" in Sync settings) and survives clearing cookies or site data. If sync is unavailable, the local copy is used.

## Building from source (for add-on reviewers)

The add-on is built from the TypeScript source in this repository. The uploaded package contains exactly the files in `dist/` that the steps below produce. Nothing is minified or obfuscated.

### Requirements

- **Operating system:** built and tested on macOS. There are no OS-specific steps, so Linux and Windows should work, but I haven't tried them.
- **Node.js 26** (tested with v26.15.1). Install it from https://nodejs.org/, or with a version manager such as nvm or fnm.
- **pnpm 12.18.0**, the version pinned in the `packageManager` field of `package.json`. Install it with `npm install -g pnpm@12.18.0`.
- **Network access**, so that `pnpm install` can download the dependencies pinned in `pnpm-lock.yaml`.
- Nothing else needs installing. The build tool, Vite+ (which bundles Vite and tsdown), is a dev dependency that `pnpm install` fetches. No global `vp` is needed.

### Steps

1. Unzip the source and `cd` into the folder.
2. `pnpm install --frozen-lockfile`
3. `pnpm build`

`pnpm build` is the build script. It is the `build` script in `package.json` (`vp build && vp pack`) and runs every step:

- `vp build` bundles the popup (`popup.html`, `src/popup/`) and copies `public/` (the manifest and icon) into `dist/`.
- `vp pack` bundles each content script into one self-contained file in `dist/content/`.

The result is in `dist/`:

```
manifest.json
popup.html
assets/popup-<hash>.js
assets/popup-<hash>.css
content/bridge.iife.js
content/page.iife.js
icons/icon.svg
```

The `<hash>` parts are content hashes, so the same source gives the same file names. To also create the zip that was uploaded, run `pnpm package`. It writes `web-ext-artifacts/video_quality_lock_for_youtube-<version>.zip`.

## Development

Written in TypeScript and built with [Vite+](https://viteplus.dev) (`vp`); packages are managed with pnpm.

```sh
pnpm install
pnpm build      # builds into dist/
pnpm verify     # format + lint + type check, unit tests, build, web-ext lint
vp test         # unit tests in watch mode (`vp test run` for a single run)
vp check --fix  # format, lint and type-check
```

To try it in Firefox, run `pnpm build`, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and select `dist/manifest.json`. After a rebuild, click **Reload** there. Temporary add-ons don't take part in cross-device sync, and they are removed when Firefox restarts.

### Layout

- `src/content/page-core.ts` runs in YouTube's own context (`"world": "MAIN"`) and calls the player API (`setPlaybackQualityRange`, `setPlaybackQuality`).
- `src/content/bridge-core.ts` runs as a normal content script. It reads the settings from extension storage and relays them to the page script with `window.postMessage`, and saves the picks the page script reports.
- `src/shared/` holds the quality logic (`quality.ts`), settings and storage helpers, and the message types.
- `src/popup/` and `popup.html` are the toolbar popup.
- `public/` is copied into `dist/` as is (the manifest and icon).
- `test/` has the unit tests, with small fakes for the window, document, player and storage in `test/fakes.ts`.

The popup is built by `vp build` as an ordinary Vite app. The two content scripts are built by `vp pack` as self-contained IIFE files, because content scripts can't be ES modules; both are configured in `vite.config.ts`. `vp build` empties `dist/`, so it must run before `vp pack` (`pnpm build` does this).

## Install permanently

Release Firefox only installs signed add-ons. Package and sign it as an unlisted add-on with:

```sh
pnpm package    # builds, then writes web-ext-artifacts/video_quality_lock_for_youtube-<version>.zip
pnpm exec web-ext sign --source-dir dist --channel=unlisted --api-key=... --api-secret=...
```

Developer Edition and Nightly can install an unsigned build if `xpinstall.signatures.required` is set to `false` in `about:config`.

When you submit it to addons.mozilla.org, Mozilla asks for the source and build steps. Create the source zip with `git archive --format=zip -o source.zip HEAD`; [Building from source](#building-from-source-for-add-on-reviewers) is the build guide.

## License

[MIT](LICENSE)
