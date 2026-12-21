# Changelog

## [1.3.0] — 2026-12-21

The “publish under an npm-accepted package name” release.

### Changed

- npm package name changed from `dsh-egolite` to `dsh-plugin-egolite`: the npm registry refuses the unscoped name `dsh-egolite` for a new package (its staged publish fails with `E400 Version uniqueness check failed unexpectedly`, and the registry-normalized form `dshegolite` collides with the existing `dsh-ego-lite`). `package.json` `name`, the cordis patch row `name` and the client module registration id (`window.__ModuleLoader__.load({ id: 'dsh-plugin-egolite', … })`) now use `dsh-plugin-egolite`.
- The sidebar tab id stays `dsh-egolite` (internal identifier, independent of the package name) so existing saved sidebar layouts keep restoring.
- README installation commands and notes now use `dsh-plugin-egolite` for **Add plugin** and `dsh plugin --profile desktop add dsh-plugin-egolite`; local-directory installation text no longer ties the folder name to the old package name.
- README dev notes describe the current npm flow: `npm stage publish` + maintainer 2FA approval on the npmjs.com **Staged Packages** page (or `npm stage approve <id>`).

### Notes

- `dsh-egolite` was never published to npm; there is no old npm package to deprecate. The GitHub repository is still `2308087369/dsh-egolite`; only the npm package name changed.

## [1.2.0] — 2026-12-21

The “npm distribution + official Add-plugin path” release.

### Changed

- Package identity is now the public npm package name `dsh-egolite` (was the local bundle name `@local/dsh-egolite`): `package.json` `name`, the cordis patch row `name`, the client module registration id, and the sidebar tab id. The DSH Desktop **Plugins → Add plugin** dialog accepts the package name `dsh-egolite` directly and installs it from npm through pnpm.
- `engines.dsh` widened from `^0.3.0-rc.4` to `>=0.2.2-rc.5 <0.4.0` (verified on DSH 0.3.0-rc.4, declared-compatible with 0.2.2-rc.5 and later 0.2.x / 0.3.x; semver is checked with `includePrerelease`).
- `dsh.client.inject` now names the client packages whose services this plugin uses: `@deepseek-ai/dsh-client-locale`, `@deepseek-ai/dsh-client-ui-renderer`, `@deepseek-ai/dsh-client-ui-sidebar-right`.
- Added `dsh.manifestVersion: 1`, `publishConfig` (`access: public`, npmjs registry) and the `./package.json` export so the plugin manager can read manifest metadata from the installed package.
- README installation section rewritten: primary path is the npm package name (`dsh-egolite`, GUI **Add plugin** or `dsh plugin --profile desktop add dsh-egolite`); local-directory installation kept as a fallback. README badge/limits now state the new DSH range.

### Added

- `dsh-egolite` is ready to publish to npm with `npm publish` (packed file list validated with `npm pack --dry-run`).

## [1.1.0] — 2026-12-20

The “native clarity + open source” release.

### Added

- Inline keyboard-shortcuts helper (topbar keyboard button, focusable Escape-closable popover with seven key rows).
- Real frame-size badge (`HD 2561×1203` / `SD 1200×564`) showing the actual decoded JPEG resolution; tooltip shows device-pixel size.
- Top-of-frame loading progress bar for address navigation, history and tab actions, in addition to the `aria-busy` status overlay.
- `accept_dialog` / `dismiss_dialog` agent actions (prompt text included) and dialog state in `get_info`.
- MIT license, package/repository metadata, changelog, docs screenshots and a DSH plugin detail preview.
- Neutral public demo evidence (no personal feeds in README assets).

### Fixed

- **Blurry embedded page.** The old defaults capped frames at 1200 px / JPEG q72 while the Ego viewport had grown to 1707 CSS px at 1.5× DPR (native 2561×1203), so frames were downscaled and then stretched across the wide DSH pane. New defaults: `frameQuality: 92`, `frameMaxWidth: 3200`, `frameMaxHeight: 2000` → native 2561×1203 frames.
- Address bar and page title no longer flash blank behind a JavaScript dialog: Ego's empty/exception info result falls back to the last known valid info while the dialog blocks the page context.
- Focus returns to the embedded page's keyboard proxy after address submit, history navigation, tab switch/close and dialog completion; shortcuts work from the address bar and non-text panel controls too.
- Page dialogs now have a title, `aria-labelledby` / `aria-describedby`, a Tab focus loop and Escape-to-dismiss (alert/confirm/prompt). Tabs use plain buttons with `aria-current="page"` instead of an incomplete ARIA tabs pattern.
- Tab order is stable (numeric `pN` order); mode selection has a clear brand-filled active state; targets were enlarged; shared-page tooltip copy is mode-aware; address field boundary and disabled navigation controls are visible; Go appears only while editing/dirty.
- A stray `}` in the in-panel CSS was removed.

### Changed

- Keyboard shortcuts are now routed through one `runShortcut` entry point at panel scope; `Ctrl/Cmd+L` etc. work with focus on the page proxy, address input or panel controls.
- Default readability: `frameIntervalMs` 90, frame quality 92. Lower the frame settings on constrained machines; the HD/SD badge makes the trade-off visible.
- README rewritten around the actual architecture (“an interactive CDP view of the real ego(lite) page, not a native child window”), the clarity root cause/fix, ego(lite) project context, installation, privacy and the unofficial-third-party disclaimer.

## [1.0.0] — 2026-12-20

- Initial private local bundle: embedded interactive mode (pointer/keyboard/CDP input, address bar, tabs, JS dialogs), read-only mirror, `egolite` agent tool, loopback bridge, auto-open sidebar tab, bilingual locale metadata.
