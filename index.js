/**
 * DSH Eglite — a live Ego Lite browser page in the DSH right sidebar.
 *
 * Host half: owns the loopback bridge to `ego-browser nodejs`, exposes the
 * live frame/state stream to the browser UI, and registers the `egolite` tool
 * that drives the very same page the sidebar mirrors.
 */
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE_ENTRY = path.join(HERE, 'bridge.mjs');
const BRIDGE_URL = pathToFileURL(BRIDGE_ENTRY).href;
const ROUTE_BASE = '/dsh-egolite';
const TOOL_NAME = 'egolite';
const PROTOCOL_VERSION = 1;
const DEFAULT_SPACE = 'DSH Ego Lite';
const SPACE_NAME_MAX = 120;
const SPACE_CATALOG_TTL_MS = 4000;
const TOOL_USE_ROUTE = `${ROUTE_BASE}/tool-use`;
// Keep the agent-in-control effect on screen for five minutes after the last
// actual egolite tool activity. A new call restarts the window; a human
// takeover clears it immediately.
const ACTIVITY_TTL_MS = 5 * 60 * 1000;
const SHELL_WRAPPERS = new Set([
  'then', 'do', 'else', 'elif', 'if', 'while', 'until', '!',
  'env', 'time', 'nohup', 'command', 'exec', 'builtin',
]);

export const name = 'dsh-egolite';
export const inject = ['webServer', 'tools'];

/**
 * Resolve the plugin's row configuration. The bundle deliberately imports no
 * DSH runtime package, so defaults and bounds are applied here instead of via
 * a loader schema. Frame settings trade visual fidelity against the amount of
 * image data pushed through the local loopback stream.
 */
function resolveConfig(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const integer = (value, fallback, min, max) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(min, Math.min(max, Math.round(number)));
  };
  const taskSpaceName = typeof input.taskSpaceName === 'string' && input.taskSpaceName.trim()
    ? input.taskSpaceName.trim()
    : DEFAULT_SPACE;
  return {
    taskSpaceName,
    frameQuality: integer(input.frameQuality, 92, 30, 95),
    frameMaxWidth: integer(input.frameMaxWidth, 3200, 320, 3840),
    frameMaxHeight: integer(input.frameMaxHeight, 2000, 240, 2160),
    frameIntervalMs: integer(input.frameIntervalMs, 90, 50, 1000),
  };
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  try {
    const parsed = new URL(origin);
    const host = req.headers.host || '';
    if (parsed.host === host) return true;
    if (parsed.protocol === 'dsh-app:' || parsed.protocol === 'app:') return true;
    // Recent Chromium may omit an explicit loopback port from Origin.
    if (!host) return true;
    const hostUrl = new URL(`http://${host}`);
    return (parsed.port === '' || parsed.port === hostUrl.port) && parsed.hostname === hostUrl.hostname;
  } catch {
    return false;
  }
}

function safeError(error) {
  if (error && typeof error === 'object') {
    return {
      name: error.name || 'Error',
      message: error.message || String(error),
      ...(error.code ? { code: error.code } : {}),
    };
  }
  return { name: 'Error', message: String(error) };
}

/**
 * Lex enough shell syntax to find commands in their command position without
 * treating the same words inside quoted arguments as invocations. It covers
 * PowerShell, cmd-style paths and POSIX shells: quotes, `#` comments, `&` as
 * PowerShell's invocation operator, pipelines and command separators.
 * `null` in the result marks a command boundary.
 */
function shellWords(source) {
  const words = [];
  let word = '';
  let hasWord = false;
  let quote = null;
  const endWord = () => {
    if (!hasWord) return;
    words.push(word);
    word = '';
    hasWord = false;
  };
  const boundary = () => {
    endWord();
    if (words.at(-1) !== null) words.push(null);
  };
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (quote === '"' && ch === '`' && i + 1 < source.length) {
        // PowerShell's escape character inside a double-quoted string.
        word += source[i + 1];
        hasWord = true;
        i += 1;
      } else {
        word += ch;
        hasWord = true;
      }
      continue;
    }
    if (ch === '\r') {
      if (source[i + 1] === '\n') continue;
      boundary();
      continue;
    }
    if (ch === '\n') {
      boundary();
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      endWord();
      continue;
    }
    if (ch === '#' && !hasWord) {
      while (i + 1 < source.length && source[i + 1] !== '\n' && source[i + 1] !== '\r') i += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      hasWord = true;
      continue;
    }
    if (ch === ';' || ch === '|' || ch === '(' || ch === ')' || ch === '{' || ch === '}') {
      boundary();
      if (ch === '|' && source[i + 1] === '|') i += 1;
      continue;
    }
    if (ch === '&') {
      if (source[i + 1] === '&') {
        boundary();
        i += 1;
      } else if (hasWord) {
        boundary();
      }
      // A leading `&` is PowerShell's invocation operator, not a boundary.
      continue;
    }
    if (ch === '`') {
      const next = source[i + 1];
      if (next === '\n') {
        i += 1;
        continue;
      }
      if (next === '\r' && source[i + 2] === '\n') {
        i += 2;
        continue;
      }
      if (next !== undefined) {
        word += next;
        hasWord = true;
        i += 1;
      }
      continue;
    }
    word += ch;
    hasWord = true;
  }
  endWord();
  return words;
}

function commandBasename(word) {
  const normalized = String(word).replace(/\\/g, '/');
  return normalized.slice(normalized.lastIndexOf('/') + 1).toLowerCase();
}

function isEnvironmentAssignment(word) {
  return /^(?:\$env:)?[A-Za-z_][A-Za-z0-9_:]*=/i.test(word);
}

/**
 * Recognize a direct `ego-browser nodejs …` / `ego-browser.exe nodejs …`
 * invocation in a shell command's command position. Other CLI subcommands
 * (`skill`, `import`, `upgrade`, help) do not control a page and are ignored.
 */
function directEgoBrowserCommand(source) {
  if (typeof source !== 'string' || !/ego-browser(?:\.exe)?\b/i.test(source)) return null;
  let atCommandStart = true;
  let command = null;
  let wrapper = false;
  let wrapperOperand = false;
  for (const word of shellWords(source)) {
    if (word === null) {
      atCommandStart = true;
      command = null;
      wrapper = false;
      wrapperOperand = false;
      continue;
    }
    if (!atCommandStart) {
      if ((command === 'ego-browser' || command === 'ego-browser.exe') && word.toLowerCase() === 'nodejs') {
        return 'ego-browser nodejs';
      }
      continue;
    }
    if (isEnvironmentAssignment(word)) continue;
    const lower = commandBasename(word);
    if (SHELL_WRAPPERS.has(lower)) {
      wrapper = true;
      continue;
    }
    if (wrapper && lower.startsWith('-')) continue;
    if (lower === 'timeout') {
      wrapper = true;
      wrapperOperand = true;
      continue;
    }
    if (wrapperOperand) {
      wrapperOperand = false;
      continue;
    }
    wrapper = false;
    command = lower;
    atCommandStart = false;
  }
  return null;
}

function directEgoBrowserToolUse(exec) {
  if (!exec || exec.name === TOOL_NAME) return null;
  const args = exec.arguments;
  if (!args || typeof args !== 'object') return null;
  const commands = [];
  if (typeof args.command === 'string') commands.push(args.command);
  if (typeof args.cmd === 'string') commands.push(args.cmd);
  // DSH's persistent terminals execute the text when Enter is submitted.
  if (exec.name === 'terminal_send' && args.submit !== false && typeof args.text === 'string') commands.push(args.text);
  for (const command of commands) {
    const action = directEgoBrowserCommand(command);
    if (action) return action;
  }
  return null;
}

function resolveEgoCli() {
  const suffix = process.platform === 'win32' ? '.exe' : '';
  const candidates = [
    process.env.EGO_BROWSER_PATH,
    path.join(os.homedir(), '.local', 'share', 'ego', 'active_version_dir', `ego-browser${suffix}`),
    process.platform === 'win32' ? 'C:\\Program Files\\Citro Labs\\ego lite\\Application\\ego-browser.exe' : undefined,
  ].filter(Boolean);
  for (const candidate of candidates) {
    try { if (fs.statSync(candidate).isFile()) return candidate; } catch { /* try the next path */ }
  }
  return process.platform === 'win32' ? 'ego-browser.exe' : 'ego-browser';
}

function excerpt(text, max = 600) {
  const value = String(text ?? '').trim();
  if (value.length <= max) return value;
  return value.slice(value.length - max);
}

/**
 * Plugin-owned state lives outside the DSH profile manifest so that saving a
 * workspace mapping never rewrites cordis.patch.yml or restarts the plugin.
 */
function dataDirectory() {
  if (process.env.EGOLITE_DATA_DIR) return process.env.EGOLITE_DATA_DIR;
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'plugins-data', 'dsh-plugin-egolite');
}

function normalizeSpaceName(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

/**
 * Durable DSH workspace id -> Ego task space name bindings. A workspace with
 * no entry falls back to the plugin row's configured `taskSpaceName`.
 */
class SpaceBindings {
  constructor(logger) {
    this.logger = logger;
    this.file = path.join(dataDirectory(), 'task-spaces.json');
    this.loaded = false;
    this.map = new Map();
  }

  ensureLoaded() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      const entries = raw && typeof raw === 'object' && raw.mappings && typeof raw.mappings === 'object'
        ? raw.mappings : {};
      for (const [workspaceId, value] of Object.entries(entries)) {
        const name = normalizeSpaceName(typeof value === 'string' ? value : value?.spaceName);
        if (workspaceId && name) this.map.set(workspaceId, name);
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        this.logger.warn?.(`egolite: could not read task-space mappings (${this.file}): ${error?.message || error}`);
      }
    }
  }

  get(workspaceId) {
    this.ensureLoaded();
    return workspaceId ? this.map.get(workspaceId) ?? null : null;
  }

  entries() {
    this.ensureLoaded();
    return [...this.map.entries()];
  }

  /** Persist first, then commit in memory, so a failed write keeps the old view. */
  set(workspaceId, spaceName) {
    this.ensureLoaded();
    const next = new Map(this.map);
    if (spaceName) next.set(workspaceId, spaceName);
    else next.delete(workspaceId);
    const mappings = {};
    for (const [id, name] of next) mappings[id] = { spaceName: name };
    const payload = { version: 1, updatedAt: new Date().toISOString(), mappings };
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    fs.renameSync(temp, this.file);
    this.map = next;
  }
}

/**
 * Enumerate Ego's own task spaces with a short-lived one-shot CLI run. This is
 * separate from the long-lived bridge workers: listing must work even before
 * any workspace has been bound to a bridge.
 */
function listEgoSpaces(timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const cli = resolveEgoCli();
    const code = [
      'try {',
      '  const spaces = await listTaskSpaces();',
      '  const rows = (spaces || []).map((space) => ({',
      '    id: space.id, name: space.name, ownership: space.ownership || null,',
      '    profileId: space.profileId ?? null, profileName: space.profileName || null,',
      '    pinned: space.pinned === true,',
      '    recentTabTitles: Array.isArray(space.recentTabTitles) ? space.recentTabTitles.slice(0, 5) : [],',
      '  }));',
      '  console.log("__EGOLITE_SPACES__" + JSON.stringify(rows));',
      '} catch (error) {',
      '  console.log("__EGOLITE_SPACES_ERR__" + (error && error.message ? error.message : String(error)));',
      '}',
    ].join('\n');
    let child;
    try {
      child = spawn(cli, ['nodejs', '-e', code], {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, EGO_BROWSER_PATH: cli },
      });
    } catch (error) {
      reject(new Error(`Could not start ego-browser (${cli}): ${error.message}`));
      return;
    }
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      finish(reject, new Error(`Listing Ego task spaces timed out after ${Math.round(timeoutMs / 1000)}s.`));
    }, timeoutMs);
    timer.unref?.();
    // `ego-browser nodejs` writes the script's console output to its stderr
    // (stdout stays silent), so the result marker can arrive on either pipe.
    child.stdout?.on('data', (chunk) => { stdout = excerpt(stdout + String(chunk), 400000); });
    child.stderr?.on('data', (chunk) => { stderr = excerpt(stderr + String(chunk), 400000); });
    child.on('error', (error) => finish(reject, new Error(`Could not start ego-browser (${cli}): ${error.message}`)));
    child.on('close', () => {
      const lines = `${stdout}\n${stderr}`.split(/\r?\n/);
      const marker = '__EGOLITE_SPACES__';
      const errorMarker = '__EGOLITE_SPACES_ERR__';
      const errorLine = lines.find((line) => line.includes(errorMarker));
      if (errorLine) {
        finish(reject, new Error(errorLine.slice(errorLine.indexOf(errorMarker) + errorMarker.length).trim() || 'Listing Ego task spaces failed.'));
        return;
      }
      const line = lines.find((item) => item.includes(marker));
      if (!line) {
        const detail = (stderr || stdout).trim();
        finish(reject, new Error(`Listing Ego task spaces failed.${detail ? `\n${detail}` : ''}`));
        return;
      }
      try {
        const parsed = JSON.parse(line.slice(line.indexOf(marker) + marker.length));
        finish(resolve, Array.isArray(parsed) ? parsed : []);
      } catch (error) {
        finish(reject, new Error(`Invalid task space list: ${error.message}`));
      }
    });
  });
}

class SpaceCatalog {
  constructor() {
    this.spaces = null;
    this.error = null;
    this.at = 0;
    this.inflight = null;
  }

  async list({ force = false } = {}) {
    const now = Date.now();
    if (!force && this.at && now - this.at < SPACE_CATALOG_TTL_MS) {
      if (this.error) throw this.error;
      return this.spaces ?? [];
    }
    if (!this.inflight) {
      this.inflight = listEgoSpaces()
        .then(
          (spaces) => { this.spaces = spaces; this.error = null; return spaces; },
          (error) => { this.spaces = null; this.error = error; throw error; },
        )
        .finally(() => { this.at = Date.now(); this.inflight = null; });
    }
    return await this.inflight;
  }
}

/**
 * One bridge = one supervised `ego-browser nodejs` worker in one task space.
 * It owns the loopback TCP server the worker connects back to, plus the latest
 * frame/state for UI subscribers.
 */
class EgoBridge {
  constructor(logger, config) {
    this.logger = logger;
    this.config = config;
    // One artifact folder per task space so concurrent bridges never share a
    // screenshot directory. Note: this nests below the pre-1.4 shared folder
    // (<tmpdir>/dsh-egolite/), so screenshot paths differ from older releases.
    const spaceSlug = String(config.taskSpaceName || DEFAULT_SPACE).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 60) || 'space';
    this.artifactDir = path.join(os.tmpdir(), 'dsh-egolite', spaceSlug);
    this.server = null;
    this.socket = null;
    this.child = null;
    this.buffer = '';
    this.startedAt = null;
    this.phase = 'idle';
    this.error = null;
    this.state = null;
    this.latestFrame = null;
    this.dialog = null;
    this.subscribers = new Set();
    this.pending = new Map();
    this.nextRequestId = 1;
    this.readyPromise = null;
    this.resolveReady = null;
    this.rejectReady = null;
    this.disposed = false;
    this.helloSeen = false;
    this.restartTimer = null;
    this.stderr = '';
    this.frameCount = 0;
    // Agent-activity signal for the panel's "controlled by agent" effect.
    // `activity` is the newest egolite tool call on this bridge:
    // { id, action, at, busy }. It expires ACTIVITY_TTL_MS after the last
    // tool call started, whether that call has settled or is still running.
    // A new call restarts the window; a human takeover, restart or disposal
    // clears it immediately.
    this.activity = null;
    this.nextActivityId = 1;
    this.activityExpiryTimer = null;
  }

  /** Current snapshot for a UI subscriber or the tool. */
  snapshot() {
    return {
      phase: this.phase,
      error: this.error,
      state: this.state,
      frame: this.latestFrame ? { seq: this.latestFrame.seq, data: this.latestFrame.data, width: this.latestFrame.width, height: this.latestFrame.height, ts: this.latestFrame.ts } : null,
      dialog: this.dialog,
      activity: this.activity ? { ...this.activity } : null,
    };
  }

  setPhase(phase, error = null) {
    this.phase = phase;
    this.error = error;
    this.broadcast({ type: 'status', phase, error, state: this.state });
  }

  publishState(state) {
    this.state = state;
    this.broadcast({ type: 'state', state });
  }

  broadcast(event) {
    for (const sub of this.subscribers) {
      try {
        if (sub.blocked) continue;
        if (!sub.res.write(JSON.stringify(event) + '\n')) sub.blocked = true;
      } catch {
        this.removeSubscriber(sub);
      }
    }
  }

  addSubscriber(res) {
    const sub = { res, blocked: false };
    res.on('drain', () => { sub.blocked = false; });
    this.subscribers.add(sub);
    if (this.phase === 'idle' || this.phase === 'error') {
      // A client is looking again: restart the bridge on demand. Swallow the
      // rejection here — `start()` records it through `fail()` and broadcasts a
      // status, and the tool/UI surfaces the error on demand.
      void this.start().catch(() => {});
    } else {
      try {
        res.write(JSON.stringify({ type: 'snapshot', ...this.snapshot() }) + '\n');
      } catch { /* connection already went away */ }
    }
    return sub;
  }

  removeSubscriber(sub) {
    if (!this.subscribers.has(sub)) return;
    this.subscribers.delete(sub);
    try { sub.res.end(); } catch { /* already closed */ }
  }

  beginAgentActivity(action) {
    const id = this.nextActivityId++;
    this.clearActivityExpiry();
    this.activity = { id, action: String(action || ''), at: Date.now(), busy: true };
    this.scheduleActivityExpiry(id);
    this.broadcast({ type: 'activity', activity: this.activity });
    return id;
  }

  pulseAgentActivity(id, action) {
    if (!this.activity || this.activity.id !== id || !this.activity.busy || !action) return;
    this.activity = { ...this.activity, action: String(action), at: Date.now() };
    this.broadcast({ type: 'activity', activity: this.activity });
  }

  endAgentActivity(id) {
    if (!this.activity || this.activity.id !== id) return;
    this.activity = { ...this.activity, busy: false, at: Date.now() };
    this.broadcast({ type: 'activity', activity: this.activity });
  }

  clearActivityExpiry() {
    if (!this.activityExpiryTimer) return;
    clearTimeout(this.activityExpiryTimer);
    this.activityExpiryTimer = null;
  }

  /** Start the five-minute no-new-call window when a tool call begins. */
  scheduleActivityExpiry(id) {
    this.clearActivityExpiry();
    if (!this.activity || this.activity.id !== id) return;
    this.activityExpiryTimer = setTimeout(() => {
      this.activityExpiryTimer = null;
      if (!this.activity || this.activity.id !== id) return;
      this.activity = null;
      this.broadcast({ type: 'activity', activity: null });
      this.logger.debug?.('egolite: agent activity expired after five minutes without a new tool call.');
    }, ACTIVITY_TTL_MS);
    this.activityExpiryTimer.unref?.();
  }

  resetActivity() {
    this.clearActivityExpiry();
    if (!this.activity) return;
    this.activity = null;
    this.broadcast({ type: 'activity', activity: null });
  }

  /**
   * A human used the panel (clicked/typed into the page, or chose a toolbar
   * command). End the agent's control effect even if its worker stays live.
   * A later tool call starts a new activity; the tail of the current one cannot
   * bring the effect back because end/pulse only match the current id.
   */
  humanTakeover(action) {
    if (!this.activity) return false;
    this.clearActivityExpiry();
    this.activity = null;
    this.broadcast({ type: 'activity', activity: null });
    this.logger.debug?.(`egolite: human takeover (${action || 'input'}) ended agent activity.`);
    return true;
  }

  async start() {
    if (this.disposed) throw new Error('The Ego Lite bridge is disposed.');
    if (this.phase === 'live' && this.readyPromise) return this.readyPromise;
    if (this.readyPromise && !['idle', 'error'].includes(this.phase)) return this.readyPromise;
    this.clearRestart();
    this.phase = 'starting';
    this.error = null;
    this.dialog = null;
    this.helloSeen = false;
    // Do not clear activity here: the very first lazily-started tool call
    // begins its activity before request() starts the worker (and the
    // auto-opened panel may start it through addSubscriber), so the effect
    // must survive worker startup. fail(), reconnect() and dispose() clear it.
    this.buffer = '';
    this.stderr = '';
    this.startedAt = Date.now();
    this.broadcast({ type: 'status', phase: 'starting', error: null, state: this.state });
    this.readyPromise = new Promise((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });
    try {
      await this.startServerAndChild();
    } catch (error) {
      this.fail(error);
      throw error;
    }
    // startServerAndChild() resolved, so no synchronous failure can replace the
    // promise any more. Attach the background-rejection handler only now, and
    // return the same settled-ready promise to every waiter.
    const ready = this.readyPromise;
    ready.catch(() => {});
    return ready;
  }

  clearRestart() {
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  scheduleRestart(delay = 1500) {
    if (this.disposed || this.restartTimer) return;
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      // This path only exists for a bridge that was already started on demand.
      // Keep supervising it without bringing back the old eager startup.
      if (!this.disposed) void this.start().catch(() => {});
    }, delay);
    this.restartTimer.unref?.();
  }

  async startServerAndChild() {
    await this.ensureServer();
    const cli = resolveEgoCli();
    const token = `egolite-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const bridgeConfig = JSON.stringify({
      host: '127.0.0.1',
      port: this.server.address().port,
      token,
      artifactsDir: this.artifactDir,
    });
    const code = `globalThis.__EGOLITE_BRIDGE__=${bridgeConfig}; await import('${BRIDGE_URL}')`;
    this.token = token;
    const childProcess = spawn(cli, ['nodejs', '-e', code], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env: { ...process.env, EGO_BROWSER_PATH: cli },
    });
    this.child = childProcess;
    childProcess.stdout?.on('data', (chunk) => {
      const text = String(chunk);
      if (text.trim()) this.logger.debug?.(`egolite bridge stdout: ${excerpt(text, 800)}`);
    });
    childProcess.stderr?.on('data', (chunk) => {
      if (this.child !== childProcess) return;
      this.stderr = excerpt(this.stderr + String(chunk), 3000);
      this.logger.debug?.(`egolite bridge stderr: ${excerpt(String(chunk), 800)}`);
    });
    childProcess.on('error', (error) => {
      if (this.child !== childProcess) return;
      this.fail(new Error(`Could not start ego-browser (${cli}): ${error.message}`));
    });
    childProcess.on('exit', (code, signal) => {
      if (this.disposed) return;
      // A deliberate restart replaces this.child before the old process exits;
      // that exit must not tear down the newly launched worker.
      if (this.child !== childProcess) return;
      const wasLive = this.phase === 'live';
      this.child = null;
      if (wasLive || this.phase === 'starting') {
        const detail = this.stderr ? `\n${this.stderr}` : '';
        this.fail(new Error(`ego-browser bridge exited (${code ?? signal ?? 'unknown'}).${detail}`));
      }
    });
    this.helloTimeout = setTimeout(() => {
      if (this.phase === 'starting' && !this.helloSeen) {
        this.fail(new Error('Timed out waiting for Ego Lite to connect. Is ego lite running?'));
      }
    }, 30000);
    this.helloTimeout.unref?.();
  }

  ensureServer() {
    if (this.server) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const server = net.createServer((socket) => this.onSocket(socket));
      server.on('error', (error) => {
        if (this.server === server) this.server = null;
        reject(error);
      });
      server.listen(0, '127.0.0.1', () => {
        this.server = server;
        this.logger.debug?.(`egolite bridge server on 127.0.0.1:${server.address().port}`);
        resolve();
      });
    });
  }

  onSocket(socket) {
    if (this.socket && this.socket !== socket && !this.socket.destroyed) {
      // A new worker replaced the previous one after an unexpected disconnect.
      try { this.socket.destroy(); } catch { /* ignore */ }
    }
    this.socket = socket;
    socket.setNoDelay(true);
    let buffer = '';
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let index;
      while ((index = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 1);
        if (!line.trim()) continue;
        let message;
        try { message = JSON.parse(line); } catch { continue; }
        this.onMessage(message);
      }
    });
    socket.on('error', () => { /* handled by close */ });
    socket.on('close', () => {
      const wasCurrent = this.socket === socket;
      if (wasCurrent) this.socket = null;
      if (!wasCurrent) return;
      if (this.disposed) return;
      if (this.phase === 'live' || this.phase === 'starting') {
        this.fail(new Error('The Ego Lite bridge disconnected.'));
      }
    });
  }

  onMessage(message) {
    if (!message || typeof message !== 'object') return;
    switch (message.type) {
      case 'hello': {
        if (message.token !== this.token) {
          this.fail(new Error('Ego Lite bridge authentication failed.'));
          return;
        }
        this.helloSeen = true;
        if (this.helloTimeout) { clearTimeout(this.helloTimeout); this.helloTimeout = null; }
        void this.initializeBridge();
        break;
      }
      case 'state': {
        this.publishState(message.state);
        if (this.phase === 'starting') {
          this.phase = 'live';
          this.error = null;
          this.broadcast({ type: 'status', phase: 'live', error: null, state: this.state });
          const resolve = this.resolveReady;
          this.resolveReady = null;
          this.rejectReady = null;
          resolve?.({ spaceId: message.state?.spaceId, spaceName: message.state?.spaceName, selected: message.state?.selected });
        }
        break;
      }
      case 'frame': {
        this.frameCount += 1;
        this.latestFrame = { seq: message.seq, data: message.data, width: message.width, height: message.height, ts: message.ts };
        this.broadcast({ type: 'frame', seq: message.seq, data: message.data, width: message.width, height: message.height, ts: message.ts });
        break;
      }
      case 'dialog': {
        this.dialog = message.dialog || null;
        this.broadcast({ type: 'dialog', dialog: this.dialog });
        break;
      }
      case 'response': {
        const pending = this.pending.get(message.id);
        if (!pending) break;
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.ok) pending.resolve(message.value);
        else {
          const error = new Error(message.error?.message || 'Ego Lite command failed.');
          if (message.error?.code) error.code = message.error.code;
          pending.reject(error);
        }
        break;
      }
      case 'log': {
        if (message.level === 'error') this.logger.warn?.(`egolite bridge: ${message.message}`);
        else this.logger.debug?.(`egolite bridge: ${message.message}`);
        break;
      }
      case 'pong': break;
      default: break;
    }
  }

  async initializeBridge() {
    const id = this.nextRequestId++;
    const ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Ego Lite did not finish starting within 45 seconds.'));
      }, 45000);
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
    });
    this.send({
      type: 'init',
      id,
      config: {
        taskSpaceName: this.config.taskSpaceName,
        frameQuality: this.config.frameQuality,
        frameMaxWidth: this.config.frameMaxWidth,
        frameMaxHeight: this.config.frameMaxHeight,
        frameIntervalMs: this.config.frameIntervalMs,
        artifactsDir: this.artifactDir,
      },
    });
    try {
      await ready;
    } catch (error) {
      this.fail(error);
    }
  }

  send(message) {
    if (!this.socket || this.socket.destroyed || !this.socket.writable) return false;
    try { return this.socket.write(JSON.stringify(message) + '\n'); } catch { return false; }
  }

  async request(action, args = {}, timeoutMs = 60000, onSend = null) {
    if (this.phase === 'idle' || this.phase === 'error' || !this.readyPromise) {
      await this.start();
    } else if (this.phase === 'starting') {
      await this.readyPromise;
    }
    if (this.phase !== 'live') throw new Error(this.error?.message || 'Ego Lite is not connected.');
    const id = this.nextRequestId++;
    try { onSend?.(action); } catch { /* progress signal only */ }
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Ego Lite did not answer "${action}" within ${Math.round(timeoutMs / 1000)}s.`));
      }, timeoutMs);
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      if (!this.send({ type: 'command', id, action, args })) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new Error('Ego Lite bridge socket is not writable.'));
      }
    });
  }

  fail(error) {
    const info = safeError(error);
    const wasStarting = this.phase === 'starting';
    this.phase = 'error';
    this.error = info;
    this.dialog = null;
    this.resetActivity();
    if (this.helloTimeout) { clearTimeout(this.helloTimeout); this.helloTimeout = null; }
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new Error(info.message));
    }
    this.pending.clear();
    const reject = this.rejectReady;
    this.resolveReady = null;
    this.rejectReady = null;
    this.readyPromise = null;
    reject?.(new Error(info.message));
    this.broadcast({ type: 'status', phase: 'error', error: info, state: this.state });
    if (this.socket) { try { this.socket.destroy(); } catch { /* ignore */ } this.socket = null; }
    if (this.child) { try { this.child.kill(); } catch { /* ignore */ } this.child = null; }
    if (!this.disposed) this.scheduleRestart(wasStarting ? 5000 : 2500);
    this.logger.warn?.(`egolite: ${info.message}`);
  }

  /**
   * Restart the worker in place (used by the panel's Reconnect button). The
   * loopback TCP server and the UI's long-lived event streams stay open; the
   * new worker's state and frames flow into the same subscribers. Closing the
   * server here would also sever the very POST request that asked to reconnect.
   */
  async reconnect() {
    if (this.disposed) throw new Error('The Ego Lite bridge is disposed.');
    this.clearRestart();
    if (this.helloTimeout) { clearTimeout(this.helloTimeout); this.helloTimeout = null; }
    const rejectReady = this.rejectReady;
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Ego Lite is reconnecting.'));
    }
    this.pending.clear();
    this.resolveReady = null;
    this.rejectReady = null;
    this.readyPromise = null;
    rejectReady?.(new Error('Ego Lite is reconnecting.'));
    this.phase = 'idle';
    this.helloSeen = false;
    this.error = null;
    this.dialog = null;
    this.resetActivity();
    this.stderr = '';
    if (this.socket) {
      const socket = this.socket;
      this.socket = null;
      try { socket.destroy(); } catch { /* ignore */ }
    }
    if (this.child) {
      const child = this.child;
      this.child = null;
      try { child.kill(); } catch { /* ignore */ }
    }
    await this.start();
  }

  async dispose() {
    this.disposed = true;
    this.clearRestart();
    this.resetActivity();
    if (this.helloTimeout) { clearTimeout(this.helloTimeout); this.helloTimeout = null; }
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Ego Lite bridge disposed.'));
    }
    this.pending.clear();
    this.resolveReady = null;
    this.rejectReady = null;
    this.readyPromise = null;
    for (const sub of [...this.subscribers]) {
      try { sub.res.end(); } catch { /* ignore */ }
    }
    this.subscribers.clear();
    if (this.socket) { try { this.socket.destroy(); } catch { /* ignore */ } this.socket = null; }
    if (this.child) { try { this.child.kill(); } catch { /* ignore */ } this.child = null; }
    if (this.server) {
      const server = this.server;
      this.server = null;
      try { server.closeAllConnections?.(); } catch { /* ignore */ }
      await new Promise((resolve) => server.close(() => resolve()));
    }
  }
}

/**
 * Owns one EgoBridge per Ego task space and routes a DSH Session to the bridge
 * bound to that Session's DSH workspace. Unmapped workspaces fall back to the
 * plugin's configured default `taskSpaceName`, which keeps the old shared-space
 * behaviour for anyone who never opens the task-space picker.
 */
class BridgeManager {
  constructor(logger, config, bindings, workspaceRegistry) {
    this.logger = logger;
    this.config = config;
    this.bindings = bindings;
    this.workspaceRegistry = workspaceRegistry;
    this.bridges = new Map();
  }

  /** Resolve a DSH Session to its DSH workspace, or null when it is unattached. */
  workspaceFor(sessionId) {
    if (!sessionId) return null;
    try {
      const registry = this.workspaceRegistry?.();
      if (!registry) return null;
      for (const workspace of registry.list()) {
        if (Array.isArray(workspace.sessionIds) && workspace.sessionIds.includes(sessionId)) {
          return { id: workspace.id, title: workspace.title || '', path: workspace.path || '' };
        }
      }
    } catch (error) {
      this.logger.debug?.(`egolite: workspace lookup failed: ${error?.message || error}`);
    }
    return null;
  }

  /**
   * Mapping identity: the durable DSH workspace id when the Session belongs to
   * a workspace, otherwise a session-scoped key so even unattached sessions can
   * be pinned to a space.
   */
  keyFor(sessionId, workspace) {
    if (workspace) return `workspace:${workspace.id}`;
    if (sessionId) return `session:${sessionId}`;
    return null;
  }

  bridgeFor(spaceName) {
    const name = normalizeSpaceName(spaceName) || this.config.taskSpaceName;
    let bridge = this.bridges.get(name);
    if (!bridge) {
      bridge = new EgoBridge(this.logger, { ...this.config, taskSpaceName: name });
      this.bridges.set(name, bridge);
    }
    return bridge;
  }

  /**
   * Everything the UI and the tool need to know about one DSH Session.
   * `parentSessionId` is optional lineage from a subagent / forked Session:
   * when the Session itself is not attached to a DSH workspace it inherits the
   * workspace mapping of its direct parent, so a subagent's egolite calls
   * stay in the same Ego task space as the conversation that spawned it.
   */
  targetFor(sessionId, parentSessionId = null) {
    const session = typeof sessionId === 'string' && sessionId.trim() ? sessionId.trim() : null;
    const workspace = this.workspaceFor(session) || this.workspaceFor(parentSessionId);
    const key = this.keyFor(session, workspace);
    const mapped = key ? this.bindings.get(key) : null;
    const effective = mapped || this.config.taskSpaceName;
    return {
      sessionId: session,
      key,
      workspace,
      mapped,
      effective,
      defaultSpace: this.config.taskSpaceName,
      bridge: this.bridgeFor(effective),
    };
  }

  describe(target) {
    return {
      sessionId: target.sessionId,
      key: target.key,
      workspace: target.workspace
        ? { id: target.workspace.id, title: target.workspace.title, path: target.workspace.path }
        : null,
      mapped: target.mapped,
      effective: target.effective,
      defaultSpace: target.defaultSpace,
    };
  }

  /** Human-readable usage of each bound space, for the picker's annotations. */
  usageList() {
    const out = [];
    for (const [key, spaceName] of this.bindings.entries()) {
      let label = key;
      if (key.startsWith('workspace:')) {
        const id = key.slice('workspace:'.length);
        let title = '';
        try { title = this.workspaceRegistry?.()?.get(id)?.title || ''; } catch { /* registry unavailable */ }
        label = title || id;
      } else if (key.startsWith('session:')) {
        label = `session ${key.slice('session:'.length).slice(0, 8)}…`;
      }
      out.push({ key, spaceName, label });
    }
    return out;
  }

  /** Bound names that no bridge should be left running for. */
  async dispose() {
    const bridges = [...this.bridges.values()];
    this.bridges.clear();
    await Promise.allSettled(bridges.map((bridge) => bridge.dispose()));
  }
}

function createToolDescription(config) {
  return [
    'Control the live Ego Lite browser page mirrored in the right sidebar. This is a real Chromium browser running in the Ego Lite app; every action is reflected immediately in the right-side panel.',
    `Task spaces: every DSH workspace can be bound to its own agent-owned Ego Lite task space from the "Ego task space" picker at the top of the Ego Lite panel. This tool automatically routes each call to the Ego task space bound to the calling session's DSH workspace, so different workspaces browse independently. Workspaces without a binding use the default task space "${config.taskSpaceName}". The right-side panel mirrors the same task space as its own session's tool calls.`,
    'Workflow: use navigate to open a page, snapshot to read its accessible structure and element refs, then click/fill/press/type/scroll with those refs or CSS/text locators. Take a fresh snapshot after actions that change the page; refs may be reused only while the page is unchanged. Use screenshot and read_image when layout, images, or visual verification matters. Use evaluate for targeted page data or unsupported interactions.',
    'Actions: navigate, snapshot, click, fill, select, press, type, hover, scroll, evaluate, wait_for, screenshot, tabs, new_tab, select_tab, close_tab, back, forward, reload, accept_dialog, dismiss_dialog, get_info.',
    'A user may also operate the embedded browser directly. A synchronous page dialog (alert/confirm/prompt) blocks the page: inspect it with get_info, then use accept_dialog (with promptText for a prompt) or dismiss_dialog.',
  ].join('\n');
}

function createTool(config, manager, hooks = {}) {
  const timeoutMs = 90000;
  const actions = [
    'navigate', 'snapshot', 'click', 'fill', 'select', 'press', 'type', 'hover', 'scroll', 'evaluate',
    'wait_for', 'screenshot', 'tabs', 'new_tab', 'select_tab', 'close_tab', 'back', 'forward', 'reload',
    'accept_dialog', 'dismiss_dialog', 'get_info',
  ];
  const parameters = {
    type: 'object',
    properties: {
      action: {
        type: 'string', enum: actions,
        description: 'What to do. navigate: goto url. snapshot: accessible page tree with refs. click/fill/select/hover: act on target. press/type: send keys or text to the focused element. scroll: wheel at a point. evaluate: evaluate a JavaScript expression in the page. wait_for: wait for selector or text. screenshot: save PNG (use read_image). tabs/new_tab/select_tab/close_tab: manage tabs in this task space. back/forward/reload: navigation. accept_dialog/dismiss_dialog: settle a blocking JavaScript dialog. get_info: current URL, title, viewport, scroll, history, dialog and sizes.',
      },
      url: { type: 'string', description: 'Absolute URL for navigate or optional initial URL for new_tab.' },
      target: { type: 'string', description: 'Element target: a snapshot ref such as ref=12 or @12, a text/role/href locator such as text="Sign in" or loc=role:button[name="Send"], or a raw CSS selector. Must uniquely identify one element.' },
      value: { type: 'string', description: 'Text for fill, or a string value/label for select.' },
      expression: { type: 'string', description: 'For evaluate: JavaScript evaluated as an expression in the page, e.g. document.title or (() => ({ title: document.title }))().' },
      key: { type: 'string', description: 'For press: a named key or chord such as Enter, Tab, Escape, ControlOrMeta+a. With target, the element is focused first.' },
      text: { type: 'string', description: 'For type: text inserted at the focused element. For wait_for: page text to wait for.' },
      selector: { type: 'string', description: 'For wait_for: selector to wait for.' },
      state: { type: 'string', enum: ['attached', 'detached', 'visible', 'hidden'], description: 'For wait_for selector: element state to wait for; defaults to visible.' },
      label: { type: 'string', description: 'For select_tab: tab label such as p1 (from tabs).' },
      promptText: { type: 'string', description: 'For accept_dialog on a prompt dialog: text to enter before accepting.' },
      scope: { type: 'string', enum: ['viewport', 'full_page', 'subtree'], description: 'For snapshot: viewport (default), full_page, or subtree with root.' },
      root: { type: 'string', description: 'For snapshot scope=subtree: a snapshot ref or unique locator to root the subtree snapshot.' },
      maxChars: { type: 'number', description: 'Truncate long snapshot/evaluate output to this many characters (defaults: snapshot 24000, evaluate 30000).' },
      fullPage: { type: 'boolean', description: 'For screenshot: capture the whole scrollable page instead of the viewport.' },
      path: { type: 'string', description: 'For screenshot: optional absolute PNG path; defaults to a generated file in the Ego Lite artifacts directory.' },
      button: { type: 'string', enum: ['left', 'middle', 'right'], description: 'For click: mouse button; defaults to left.' },
      clickCount: { type: 'number', description: 'For click: 1, 2 or 3 clicks.' },
      position: {
        type: 'object',
        properties: { x: { type: 'number' }, y: { type: 'number' } },
        required: ['x', 'y'],
        additionalProperties: false,
        description: 'For click: CSS-pixel offset inside the target element.',
      },
      force: { type: 'boolean', description: 'For click: bypass pointer interception checks.' },
      clearFirst: { type: 'boolean', description: 'For fill: clear the existing value first; defaults to true.' },
      delay: { type: 'number', description: 'For type or press: delay between key events in milliseconds.' },
      x: { type: 'number', description: 'For scroll: viewport x coordinate to move the mouse to; defaults to the horizontal centre.' },
      y: { type: 'number', description: 'For scroll: viewport y coordinate to move the mouse to; defaults to the vertical centre.' },
      deltaX: { type: 'number', description: 'For scroll: horizontal wheel delta; positive scrolls right.' },
      deltaY: { type: 'number', description: 'For scroll: vertical wheel delta; positive scrolls down (default 600).' },
      timeoutMs: { type: 'number', description: 'For navigation/actions/waits: timeout in milliseconds. Defaults vary: load/navigation 30000, click/fill/hover/select 5000, wait_for 10000.' },
    },
    required: ['action'],
  };
  return {
    name: TOOL_NAME,
    description: createToolDescription(config),
    host: 'independent',
    timeoutMs,
    parameters,
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
    async execute(rawArgs, exec) {
      const args = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {};
      if (typeof args.action !== 'string' || !actions.includes(args.action)) {
        throw new Error(`egolite: action must be one of: ${actions.join(', ')}`);
      }
      if (args.action === 'navigate' && (typeof args.url !== 'string' || !args.url.trim())) {
        throw new Error('egolite navigate requires url.');
      }
      if (args.action === 'click' && !args.target) throw new Error('egolite click requires target.');
      if (args.action === 'fill' && (!args.target || typeof args.value !== 'string')) throw new Error('egolite fill requires target and string value.');
      if (args.action === 'select' && (!args.target || args.value === undefined)) throw new Error('egolite select requires target and value.');
      if (args.action === 'press' && !args.key) throw new Error('egolite press requires key.');
      if (args.action === 'type' && typeof args.text !== 'string') throw new Error('egolite type requires text.');
      if (args.action === 'hover' && !args.target) throw new Error('egolite hover requires target.');
      if (args.action === 'evaluate' && (typeof args.expression !== 'string' || !args.expression.trim())) throw new Error('egolite evaluate requires expression.');
      if (args.action === 'wait_for' && !args.selector && typeof args.text !== 'string') throw new Error('egolite wait_for requires selector or text.');
      if (args.action === 'select_tab' && !args.label) throw new Error('egolite select_tab requires label.');
      const { action, ...rest } = args;
      const timeout = action === 'wait_for'
        ? Math.max(30000, Number(args.timeoutMs) || 10000) + 5000
        : ['navigate', 'reload', 'new_tab', 'close_tab', 'back', 'forward'].includes(action) ? 60000
          : ['accept_dialog', 'dismiss_dialog'].includes(action) ? 20000 : 45000;
      // ToolRunContext.agent.id is the calling DSH SessionId; route the call to
      // the Ego task space bound to that Session's DSH workspace. Subagent
      // sessions are not listed by the workspace registry themselves, so they
      // follow their direct parent's workspace mapping.
      const sessionId = exec?.agent?.id ?? null;
      const parentSessionId = exec?.agent?.session?.header?.parentSession ?? null;
      const target = manager.targetFor(sessionId, parentSessionId);
      // Every tool call lights up the panel's "agent operating" effect (kept
      // for five minutes after the call settles) and lets the client auto-open
      // the Ego Lite tab for the Session (or parent Session) actually using
      // the tool. The request carries the action so the badge can name it;
      // the UI's own commands (address bar, tabs, mouse input) never announce
      // a tool use.
      const bridge = target.bridge;
      const activityId = bridge.beginAgentActivity(action);
      try {
        hooks.onToolUse?.({ sessionId, parentSessionId, action });
      } catch { /* auto-open notification is best effort */ }
      try {
        return await bridge.request(action, rest, timeout, (sentAction) => bridge.pulseAgentActivity(activityId, sentAction));
      } finally {
        bridge.endAgentActivity(activityId);
      }
    },
    isConcurrencySafe: () => false,
  };
}

/**
 * Register the Host side of the plugin.
 * @param ctx - DSH Host context carrying webServer and tools.
 * @param rawConfig - Plugin row configuration; defaults and bounds are applied locally.
 */
export async function apply(ctx, rawConfig) {
  const config = resolveConfig(rawConfig);
  const logger = typeof ctx.logger === 'function' ? ctx.logger('egolite') : console;
  const bindings = new SpaceBindings(logger);
  const catalog = new SpaceCatalog();
  // workspaceRegistry is an optional DSH service: read it lazily so the plugin
  // still loads in profiles that do not compose it.
  const workspaceRegistry = () => (typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : ctx.workspaceRegistry);
  const manager = new BridgeManager(logger, config, bindings, workspaceRegistry);
  let toolDispose = null;
  let closeRoutes = [];
  const streams = new Set();
  // Browser-side auto-open watchers. Unlike the panel streams below, these
  // never subscribe to an EgoBridge and therefore never start a worker.
  const usageStreams = new Set();
  const usedToolSessions = new Map();
  const uiCommands = new Set([
    'navigate', 'back', 'forward', 'select_tab', 'new_tab', 'close_tab',
    'accept_dialog', 'dismiss_dialog',
  ]);
  const writeJson = (res, status, payload) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(payload));
  };
  const readSessionId = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  const queryOf = (req) => {
    try { return new URL(req.url || '/', 'http://127.0.0.1').searchParams; } catch { return new URLSearchParams(); }
  };

  const writeUsage = (watcher, event) => {
    if (watcher.blocked) return;
    try {
      if (!watcher.res.write(JSON.stringify(event) + '\n')) watcher.blocked = true;
    } catch {
      usageStreams.delete(watcher);
    }
  };
  /**
   * Tell always-on client modules that an agent actually called egolite.
   * The browser opens the Ego Lite tab only if the visible Session (or the
   * parent conversation of a subagent) is the Session recorded here. This
   * notification path is intentionally separate from the frame SSE stream.
   */
  const announceToolUse = (info) => {
    const sessionId = readSessionId(info?.sessionId);
    if (!sessionId) return;
    const event = {
      type: 'tool-use',
      sessionId,
      parentSessionId: readSessionId(info?.parentSessionId),
      action: typeof info?.action === 'string' ? info.action : '',
      at: Date.now(),
    };
    usedToolSessions.delete(sessionId);
    usedToolSessions.set(sessionId, event);
    while (usedToolSessions.size > 256) usedToolSessions.delete(usedToolSessions.keys().next().value);
    for (const watcher of [...usageStreams]) writeUsage(watcher, event);
  };
  const inputTakesOver = (events) => events.some((event) => event && typeof event === 'object'
    && (event.kind !== 'mouseMove' || Number(event.buttons) > 0));

  /**
   * Close the UI streams that follow one session's or workspace's bridge so
   * they reconnect to its new target. A workspace mapping change affects every
   * session attached to that workspace, not only the one that made the change.
   */
  const dropStreamsFor = (sessionId, key = null) => {
    for (const stream of [...streams]) {
      if (stream.sessionId !== sessionId && !(key && stream.key === key)) continue;
      streams.delete(stream);
      try { stream.bridge.removeSubscriber(stream.sub); } catch { /* ignore */ }
    }
  };

  const sseHandler = (req, res) => {
    if (req.method !== 'GET') {
      res.writeHead(405, { allow: 'GET' });
      res.end();
      return;
    }
    res.writeHead(200, {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-cache, no-store, no-transform',
      'x-accel-buffering': 'no',
      'connection': 'keep-alive',
    });
    const sessionId = readSessionId(queryOf(req).get('session'));
    const target = manager.targetFor(sessionId);
    const bridge = target.bridge;
    try {
      res.write(JSON.stringify({ type: 'target', target: manager.describe(target) }) + '\n');
    } catch { /* connection already went away */ }
    const sub = bridge.addSubscriber(res);
    const stream = { res, sub, bridge, sessionId, key: target.key };
    streams.add(stream);
    const heartbeat = setInterval(() => {
      try { if (!sub.blocked) sub.res.write(JSON.stringify({ type: 'ping', t: Date.now() }) + '\n'); } catch { /* ignore */ }
    }, 15000);
    heartbeat.unref?.();
    const cleanup = () => {
      clearInterval(heartbeat);
      streams.delete(stream);
      bridge.removeSubscriber(sub);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  };

  const toolUseHandler = (req, res) => {
    if (req.method !== 'GET') {
      res.writeHead(405, { allow: 'GET' });
      res.end();
      return;
    }
    res.writeHead(200, {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-cache, no-store, no-transform',
      'x-accel-buffering': 'no',
      'connection': 'keep-alive',
    });
    const watcher = { res, blocked: false };
    usageStreams.add(watcher);
    res.on('drain', () => { watcher.blocked = false; });
    // Reconnect / page reload catch-up: these are actual past tool calls only,
    // so a Session with no tool use can never receive an auto-opened tab.
    writeUsage(watcher, { type: 'usage', uses: [...usedToolSessions.values()] });
    const heartbeat = setInterval(() => {
      try { if (!watcher.blocked) watcher.res.write(JSON.stringify({ type: 'ping', t: Date.now() }) + '\n'); } catch { /* ignore */ }
    }, 20000);
    heartbeat.unref?.();
    const cleanup = () => {
      clearInterval(heartbeat);
      usageStreams.delete(watcher);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  };

  const spacesHandler = (req, res) => {
    if (req.method !== 'GET') {
      res.writeHead(405, { allow: 'GET' });
      res.end();
      return;
    }
    void (async () => {
      const query = queryOf(req);
      const sessionId = readSessionId(query.get('session'));
      const force = query.get('refresh') === '1';
      const target = manager.targetFor(sessionId);
      const base = {
        ok: true,
        target: manager.describe(target),
        defaultSpace: config.taskSpaceName,
        bindings: manager.usageList(),
      };
      try {
        const spaces = await catalog.list({ force });
        writeJson(res, 200, { ...base, spaces: Array.isArray(spaces) ? spaces : [] });
      } catch (error) {
        writeJson(res, 200, { ...base, spaces: null, error: safeError(error).message });
      }
    })();
  };

  const actionHandler = (req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405, { allow: 'POST' });
      res.end();
      return;
    }
    if (!sameOrigin(req)) {
      res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Untrusted origin.' }));
      return;
    }
    let body = '';
    req.on('data', (chunk) => {
      body += String(chunk);
      if (body.length > 262144) req.destroy();
    });
    req.on('end', () => {
      void (async () => {
        let payload = {};
        try { payload = JSON.parse(body || '{}'); } catch { /* handled below */ }
        if (!payload || typeof payload !== 'object') payload = {};
        const sessionId = readSessionId(payload.sessionId);
        try {
          if (payload.action === 'map') {
            const target = manager.targetFor(sessionId);
            if (!sessionId || !target.key) {
              writeJson(res, 400, { ok: false, error: 'A sessionId is required to change the Ego task space.' });
              return;
            }
            const requested = normalizeSpaceName(payload.spaceName);
            if (requested && requested.length > SPACE_NAME_MAX) {
              writeJson(res, 400, { ok: false, error: `Ego task space names are limited to ${SPACE_NAME_MAX} characters.` });
              return;
            }
            // The configured default is always allowed (it may be created on
            // connect). Any other target must be a live agent-owned space.
            if (requested && requested !== config.taskSpaceName) {
              let spaces;
              try {
                spaces = await catalog.list({ force: true });
              } catch (error) {
                writeJson(res, 503, { ok: false, error: `Could not verify Ego task spaces: ${safeError(error).message}` });
                return;
              }
              const found = spaces.find((space) => space.name === requested);
              if (!found) {
                writeJson(res, 400, { ok: false, error: `Ego task space "${requested}" no longer exists. Refresh the list and try again.` });
                return;
              }
              if (found.ownership !== 'agent') {
                writeJson(res, 400, { ok: false, error: `Ego task space "${requested}" is not agent-owned (${found.ownership || 'unknown'}); the egolite bridge can only drive agent-owned spaces.` });
                return;
              }
            }
            const unbind = !requested || requested === config.taskSpaceName;
            try {
              bindings.set(target.key, unbind ? null : requested);
            } catch (error) {
              writeJson(res, 500, { ok: false, error: `Could not save the task-space mapping: ${safeError(error).message}` });
              return;
            }
            target.bridge.humanTakeover('map');
            const updated = manager.targetFor(sessionId);
            const scope = target.workspace ? `workspace "${target.workspace.title || target.workspace.id}"` : `session ${sessionId}`;
            logger.info?.(`egolite: ${scope} -> Ego task space "${updated.effective}"${unbind ? ' (default)' : ''}`);
            dropStreamsFor(sessionId, target.key);
            writeJson(res, 200, { ok: true, target: manager.describe(updated), bindings: manager.usageList() });
            return;
          }
          if (payload.action === 'reconnect') {
            const bridge = manager.targetFor(sessionId).bridge;
            bridge.humanTakeover('reconnect');
            await bridge.reconnect();
            res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
            res.end(JSON.stringify({ ok: true }));
            return;
          }
          if (payload.action === 'reload') {
            const bridge = manager.targetFor(sessionId).bridge;
            bridge.humanTakeover('reload');
            const value = await bridge.request('reload', {}, 60000);
            writeJson(res, 200, { ok: true, result: value });
            return;
          }
          if (payload.action === 'command') {
            const command = typeof payload.command === 'string' ? payload.command : '';
            if (!uiCommands.has(command)) {
              writeJson(res, 400, { ok: false, error: 'Unknown or disallowed UI command.' });
              return;
            }
            const args = payload.args && typeof payload.args === 'object' && !Array.isArray(payload.args)
              ? payload.args : {};
            const timeout = ['navigate', 'back', 'forward', 'new_tab', 'close_tab'].includes(command) ? 60000 : 30000;
            const bridge = manager.targetFor(sessionId).bridge;
            bridge.humanTakeover(`command:${command}`);
            const value = await bridge.request(command, args, timeout);
            writeJson(res, 200, { ok: true, result: value });
            return;
          }
          if (payload.action === 'input') {
            if (!Array.isArray(payload.events) || payload.events.length === 0 || payload.events.length > 512) {
              writeJson(res, 400, { ok: false, error: 'input requires 1–512 events.' });
              return;
            }
            const bridge = manager.targetFor(sessionId).bridge;
            // Hovering merely over the mirrored page is not a takeover. A
            // click, drag, wheel, typed key or pasted text is.
            if (inputTakesOver(payload.events)) bridge.humanTakeover('input');
            await bridge.request('input_batch', { events: payload.events }, 30000);
            writeJson(res, 200, { ok: true });
            return;
          }
          if (payload.action === 'wake') {
            void manager.targetFor(sessionId).bridge.start().catch((error) => {
              logger.warn?.(`egolite wake failed: ${safeError(error).message}`);
            });
            writeJson(res, 200, { ok: true });
            return;
          }
          res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Unknown action.' }));
        } catch (error) {
          res.writeHead(500, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          res.end(JSON.stringify({ ok: false, error: safeError(error).message }));
        }
      })();
    });
  };

  ctx.effect(() => {
    closeRoutes.push(ctx.webServer.register({ kind: 'exact', path: `${ROUTE_BASE}/events`, handler: sseHandler }));
    closeRoutes.push(ctx.webServer.register({ kind: 'exact', path: `${ROUTE_BASE}/action`, handler: actionHandler }));
    closeRoutes.push(ctx.webServer.register({ kind: 'exact', path: `${ROUTE_BASE}/spaces`, handler: spacesHandler }));
    closeRoutes.push(ctx.webServer.register({ kind: 'exact', path: TOOL_USE_ROUTE, handler: toolUseHandler }));
    return () => {
      for (const close of closeRoutes.splice(0)) {
        try { close(); } catch { /* ignore */ }
      }
    };
  }, 'dsh-egolite: HTTP routes');

  ctx.effect(() => {
    const dispose = ctx.tools.register(createTool(config, manager, { onToolUse: announceToolUse }));
    toolDispose = dispose;
    return () => {
      try { dispose(); } catch { /* ignore */ }
      if (toolDispose === dispose) toolDispose = null;
    };
  }, 'dsh-egolite: tool');

  // Agents can also drive Ego Lite directly with `ego-browser nodejs …` from
  // DSH's shell tools rather than through the egolite tool. Count only commands
  // in command position (not quoted text / grep arguments) and wrap the tool
  // dispatch so the same takeover effect starts, ends and auto-opens its panel.
  // Reaching this point never starts a bridge worker; the panel stream does.
  ctx.effect(() => {
    if (typeof ctx.on !== 'function') return undefined;
    const off = ctx.on('tools/execute', async (exec, next) => {
      let bridge = null;
      let activityId = null;
      try {
        const action = directEgoBrowserToolUse(exec);
        if (action) {
          const sessionId = readSessionId(exec?.agent?.id);
          const parentSessionId = readSessionId(exec?.agent?.session?.header?.parentSession);
          bridge = manager.targetFor(sessionId, parentSessionId).bridge;
          activityId = bridge.beginAgentActivity(action);
          try { announceToolUse({ sessionId, parentSessionId, action }); } catch { /* best effort */ }
        }
      } catch (error) {
        logger.debug?.(`egolite: direct CLI activity detection failed: ${safeError(error).message}`);
        if (bridge && activityId !== null) {
          try { bridge.resetActivity(); } catch { /* ignore */ }
        }
        bridge = null;
        activityId = null;
      }
      try {
        return await next();
      } finally {
        if (bridge && activityId !== null) {
          try { bridge.endAgentActivity(activityId); } catch { /* ignore */ }
        }
      }
    });
    return () => {
      if (typeof off === 'function') {
        try { off(); } catch { /* ignore */ }
      }
    };
  }, 'dsh-egolite: direct ego-browser CLI');

  ctx.effect(() => () => {
    // End the UI streams first so every connected panel reconnects (or shows
    // its error state) instead of waiting on a bridge that is being disposed.
    for (const stream of [...streams]) {
      try { stream.bridge.removeSubscriber(stream.sub); } catch { /* ignore */ }
    }
    streams.clear();
    for (const watcher of [...usageStreams]) {
      try { watcher.res.end(); } catch { /* ignore */ }
    }
    usageStreams.clear();
    usedToolSessions.clear();
    void manager.dispose();
  }, 'dsh-egolite: bridges');

  // Never start ego-browser, a task space, or a bridge worker here. The first
  // actual use starts them: an egolite tool call, or opening the Ego Lite panel
  // (whose event-stream subscription calls bridge.addSubscriber -> start()).
  logger.info?.(`DSH Eglite loaded lazily: egolite tool is ready (default task space "${config.taskSpaceName}", per-workspace mappings from ${bindings.file}); ego-browser will start on first use.`);
}
