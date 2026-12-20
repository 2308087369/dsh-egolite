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
    : 'DSH Ego Lite';
  return {
    taskSpaceName,
    autoStart: input.autoStart !== false,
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
 * One bridge = one supervised `ego-browser nodejs` worker in one task space.
 * It owns the loopback TCP server the worker connects back to, plus the latest
 * frame/state for UI subscribers.
 */
class EgoBridge {
  constructor(logger, config) {
    this.logger = logger;
    this.config = config;
    this.artifactDir = path.join(os.tmpdir(), 'dsh-egolite');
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
  }

  /** Current snapshot for a UI subscriber or the tool. */
  snapshot() {
    return {
      phase: this.phase,
      error: this.error,
      state: this.state,
      frame: this.latestFrame ? { seq: this.latestFrame.seq, data: this.latestFrame.data, width: this.latestFrame.width, height: this.latestFrame.height, ts: this.latestFrame.ts } : null,
      dialog: this.dialog,
      autoStart: this.config.autoStart,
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
      // A client is looking again: restart the bridge on demand.
      void this.start();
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

  async start() {
    if (this.disposed) throw new Error('The Ego Lite bridge is disposed.');
    if (this.phase === 'live' && this.readyPromise) return this.readyPromise;
    if (this.readyPromise && !['idle', 'error'].includes(this.phase)) return this.readyPromise;
    this.clearRestart();
    this.phase = 'starting';
    this.error = null;
    this.dialog = null;
    this.helloSeen = false;
    this.buffer = '';
    this.stderr = '';
    this.startedAt = Date.now();
    this.broadcast({ type: 'status', phase: 'starting', error: null, state: this.state });
    this.readyPromise = new Promise((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });
    // Prevent an unhandled rejection when nobody is awaiting (e.g. background auto-start).
    this.readyPromise.catch(() => {});
    try {
      await this.startServerAndChild();
    } catch (error) {
      this.fail(error);
      throw error;
    }
    return this.readyPromise;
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
      if (!this.disposed && this.config.autoStart) void this.start().catch(() => {});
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

  async request(action, args = {}, timeoutMs = 60000) {
    if (this.phase === 'idle' || this.phase === 'error' || !this.readyPromise) {
      await this.start();
    } else if (this.phase === 'starting') {
      await this.readyPromise;
    }
    if (this.phase !== 'live') throw new Error(this.error?.message || 'Ego Lite is not connected.');
    const id = this.nextRequestId++;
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

function createToolDescription(config) {
  return [
    'Control the live Ego Lite browser page mirrored in the right sidebar. This is a real Chromium browser running in the Ego Lite app; every action is reflected immediately in the right-side panel.',
    `The panel mirrors the agent-owned Ego Lite task space "${config.taskSpaceName}". Use this tool for browsing instead of opening another browser or a different task space.`,
    'Workflow: use navigate to open a page, snapshot to read its accessible structure and element refs, then click/fill/press/type/scroll with those refs or CSS/text locators. Take a fresh snapshot after actions that change the page; refs may be reused only while the page is unchanged. Use screenshot and read_image when layout, images, or visual verification matters. Use evaluate for targeted page data or unsupported interactions.',
    'Actions: navigate, snapshot, click, fill, select, press, type, hover, scroll, evaluate, wait_for, screenshot, tabs, new_tab, select_tab, close_tab, back, forward, reload, accept_dialog, dismiss_dialog, get_info.',
    'A user may also operate the embedded browser directly. A synchronous page dialog (alert/confirm/prompt) blocks the page: inspect it with get_info, then use accept_dialog (with promptText for a prompt) or dismiss_dialog.',
  ].join('\n');
}

function createTool(config, bridge) {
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
    async execute(rawArgs) {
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
      return await bridge.request(action, rest, timeout);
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
  const bridge = new EgoBridge(logger, config);
  let toolDispose = null;
  let closeRoutes = [];
  const uiCommands = new Set([
    'navigate', 'back', 'forward', 'select_tab', 'new_tab', 'close_tab',
    'accept_dialog', 'dismiss_dialog',
  ]);
  const writeJson = (res, status, payload) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(payload));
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
    const sub = bridge.addSubscriber(res);
    const heartbeat = setInterval(() => {
      try { if (!sub.blocked) sub.res.write(JSON.stringify({ type: 'ping', t: Date.now() }) + '\n'); } catch { /* ignore */ }
    }, 15000);
    heartbeat.unref?.();
    const cleanup = () => {
      clearInterval(heartbeat);
      bridge.removeSubscriber(sub);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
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
        try {
          if (payload.action === 'reconnect') {
            await bridge.reconnect();
            res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
            res.end(JSON.stringify({ ok: true }));
            return;
          }
          if (payload.action === 'reload') {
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
            const value = await bridge.request(command, args, timeout);
            writeJson(res, 200, { ok: true, result: value });
            return;
          }
          if (payload.action === 'input') {
            if (!Array.isArray(payload.events) || payload.events.length === 0 || payload.events.length > 512) {
              writeJson(res, 400, { ok: false, error: 'input requires 1–512 events.' });
              return;
            }
            await bridge.request('input_batch', { events: payload.events }, 30000);
            writeJson(res, 200, { ok: true });
            return;
          }
          if (payload.action === 'wake') {
            void bridge.start().catch((error) => {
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
    return () => {
      for (const close of closeRoutes.splice(0)) {
        try { close(); } catch { /* ignore */ }
      }
    };
  }, 'dsh-egolite: HTTP routes');

  ctx.effect(() => {
    const dispose = ctx.tools.register(createTool(config, bridge));
    toolDispose = dispose;
    return () => {
      try { dispose(); } catch { /* ignore */ }
      if (toolDispose === dispose) toolDispose = null;
    };
  }, 'dsh-egolite: tool');

  ctx.effect(() => () => {
    void bridge.dispose();
  }, 'dsh-egolite: bridge');

  if (config.autoStart) {
    // Do not block plugin activation if Ego Lite is not running yet; the UI and
    // tool surface the error and can reconnect later.
    void bridge.start().catch((error) => {
      logger.warn?.(`egolite auto-start failed: ${safeError(error).message}`);
    });
  }
  logger.info?.('DSH Eglite loaded: right-sidebar Ego Lite page and egolite tool are ready.');
}
