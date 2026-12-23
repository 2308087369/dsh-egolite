# Changelog

## [1.4.3] — 2026-12-23

The “direct CLI is agent activity too” release.

### Added

- **Direct `ego-browser nodejs` commands drive the same takeover effect.** Agents that bypass the `egolite` tool and run the Ego CLI from a DSH shell tool (such as `pwsh` / `bash` with a `command` argument) or submit it through `terminal_send` now light the panel's agent-in-control effect, name the action `ego-browser nodejs`, reset the five-minute inactivity countdown, and trigger the same use-based Ego Lite auto-open. The hook recognizes the CLI in command position with relative names, full quoted or unquoted paths, `&`, PowerShell backtick continuation, pipelines/separators and common wrappers such as `env`, `time`, `nohup` and `timeout`.
- Direct CLI usage is routed through the same Session → DSH workspace → mapped Ego task space lookup as `egolite`, including parent-workspace inheritance for subagent tool calls. Registering the hook starts no worker or task space.

### Unchanged

- The effect still starts immediately, stays lit after the command returns, and clears immediately on human takeover (a late command completion cannot revive it) or after five minutes with no new tracked call. A later command shows it again.
- Mentions inside arguments, search patterns, `echo`, comments, JS string literals or other CLI subcommands (`skill`, `--help`) are ignored. Only direct shell invocations that can be recognized statically are tracked; an unknown script that spawns `ego-browser` internally, or an indirect launcher such as `Start-Process`, is not inferred.

## [1.4.2] — 2026-12-23

The “open when used, stay while controlled” release.

### Changed

- **Lazy start.** Loading or enabling the plugin no longer launches `ego-browser`, creates or selects an Ego task space, or starts any bridge worker. The first `egolite` tool call or opening the Ego Lite panel starts only the concrete task space needed for that Session. The `autoStart` option is removed; existing profile values are simply ignored.
- **Auto-open only after actual use.** The Ego Lite tab opens when the agent has called `egolite` in the Session currently shown in the sidebar, or in a subagent whose parent conversation is that Session. Merely loading DSH, changing Sessions, or performing UI operations no longer opens it. Each Session is auto-opened once per browser window; closing the tab afterwards is respected. A lightweight host-only notification stream (`GET /dsh-egolite/tool-use`) carries usage notices and never subscribes to a bridge or starts a worker.
- **Agent-in-control effect stays through tool returns, with a five-minute idle timeout.** The gradient border, sweep and `Agent 正在操作` pill no longer disappear a few seconds after a tool returns. Each new `egolite` call resets a **5-minute (300-second) inactivity countdown**, and the pill follows the newest tool action. A human takeover — an embedded click, drag, wheel, key, paste or text input, or a manual panel navigation / reload / reconnect / tab / dialog command — clears it immediately; pure hover is not a takeover. After five minutes without a new tool call the effect clears automatically; a later call shows it again. A bridge failure/reconnect or plugin disposal also clears it. The existing star button still hides/shows the effect independently.
- **Takeover is race-safe.** A human action clears the host activity immediately and cannot be re-lit by the tail of the same tool call; a later new agent call shows it again.

### Fixed

- Replaced the eager once-per-mount auto-open effect that opened Ego Lite for every Session and needlessly started a bridge while merely browsing DSH.
- Activity survives the very first lazy startup (a tool call begins before the worker/auto-opened panel subscribes); failed workers still clear it so stale effects cannot linger.

### Documentation

- README and locale metadata now describe on-demand startup, use-triggered auto-open and the five-minute inactivity timeout for the effect.

## [1.4.1] — 2026-12-22

The “two clean rows and a visible agent” release.

### Changed

- **Two-row panel chrome.** Everything above the page now fits in two 42 px rows: the first holds the Ego Lite mark, connection status, page title, resolution badge, the `嵌入` / `只读` segmented switch, the task-space picker and quiet icon buttons (agent effect, shortcuts, reload, reconnect); the second holds back / forward, the address bar and tabs. The footer, the first-run hint strip, the explanatory notes and the task-space warning strip are gone. Secondary items (title, resolution, brand name, status text) drop out progressively as the sidebar narrows so the mode switch and actions always fit.
- **Agent-in-control effect.** While the `egolite` tool is running, the page stage shows a slowly orbiting gradient border, a breathing soft glow, a light sweep and a floating `Agent 正在操作` pill naming the current tool action; the status pill switches to the same agent tone. The effect lingers briefly after the tool returns so quick sequences do not flicker, and follows the latest tool action.
- **Hideable.** A star button in the first row turns the effect off and on at any time; the preference is remembered in the browser (`dsh-egolite.agentFx.v1`, on by default). With it off the status shows the plain connection state again. `prefers-reduced-motion` collapses the moving parts to a static outline.
- **Polish.** Sliding mode thumb, hover/press feedback on icon buttons, animated progress bar and empty state, entrance transitions for alerts, dialogs and the shortcuts popover, tighter spacing, refreshed task-space combobox with icon and focus ring, and reworked tab chips that shrink before overflowing. All copy for the chrome is shorter; tooltips still explain each icon.

### Added

- `EgoBridge` emits `activity` events over the existing event stream (`{ id, action, at, busy }`), derived from the tool request path, and the panel renders the effect from them. No protocol change is needed in `bridge.mjs`.
- README section “界面与 Agent 受控特效”.

## [1.4.0] — 2026-12-22

The “one Ego task space per DSH workspace” release.

### Added

- **Per-workspace Ego task-space mapping.** A task-space picker now sits at the top of the Ego Lite sidebar panel. It lists the agent-owned spaces reported by the local Ego Lite (`listTaskSpaces()`), marks user-owned spaces as unavailable, and lets each DSH workspace bind itself to one of them. The choice is stored in `task-spaces.json` under the profile's `plugins-data/dsh-plugin-egolite/` directory (or `EGOLITE_DATA_DIR`), keyed by the durable workspace id, and survives plugin restarts and DSH restarts.
- **`egolite` tool routes by DSH workspace.** The tool derives the calling Session from the run context, resolves its DSH workspace through the `workspaceRegistry` service, and sends the command to the Ego bridge bound to that workspace's chosen task space. Subagent / forked Sessions that are not attached to a workspace inherit the workspace mapping of their direct parent Session, so they keep browsing where the conversation is browsing.
- **One independent bridge per task space.** Each mapped space gets its own supervised `ego-browser nodejs` worker with its own page, tab strip, selected page, screencast, dialog state and artifact directory, so two workspaces no longer share or disturb each other's page.
- **Session / workspace controls in the panel.** Reload, reconnect, address navigation, tab actions, raw input and wake-ups from the UI are routed to the same bridge as the tool; switching the mapping reconnects that panel (and every open panel of the same workspace) to the new task space. Sessions not attached to any DSH workspace get a session-scoped binding and a note in the panel.
- `GET /dsh-egolite/spaces` returns the live Ego space catalog, the current target and the current bindings; `POST /dsh-egolite/action` with `{ action: 'map', spaceName }` sets or clears (empty name or the configured default) the mapping. Mapping a non-default space is validated against a fresh Ego catalog and refused when the space is missing or not agent-owned.
- New locale strings (en / zh) for the picker, statuses and notes; `package.json`, locale descriptions, README and this changelog describe the multi-space behaviour.

### Changed

- `taskSpaceName` is now the **default** and fallback task space, and the first space bound at startup; it is no longer the only space the plugin can use. Existing configurations keep working unchanged: without any mapping every workspace still shares `taskSpaceName`.
- Panel footer shows `Task space <name>` instead of `Shared across sessions`; a note appears when another mapping uses the same task space.

### Fixed

- A workspace mapping change closes the SSE streams of all Sessions attached to that workspace, not just the Session that made the change, so every open panel reconnects to the newly selected space.
- Background bridge startup no longer attaches a rejection handler before the server/child setup can fail, avoiding a duplicate unhandled-rejection path when startup throws synchronously.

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
