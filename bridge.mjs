/**
 * DSH Ego Lite bridge.
 *
 * This file runs inside the `ego-browser nodejs` runtime. The CLI does not
 * expose the script's stdout or stdin while the program is alive, so the host
 * plugin and this worker talk over a loopback TCP socket opened by the host.
 *
 * Protocol: newline-delimited JSON. The worker sends `hello`, `state`, `frame`,
 * `response` and `log` records. The host sends `init` and `command` records.
 */
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';

const CONFIG = globalThis.__EGOLITE_BRIDGE__;
if (!CONFIG || typeof CONFIG.port !== 'number') {
  throw new Error('Ego Lite bridge configuration is missing');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let socket;
let stopped = false;
let initialized = false;
let options = {
  taskSpaceName: 'DSH Ego Lite',
  frameQuality: 92,
  frameMaxWidth: 3200,
  frameMaxHeight: 2000,
  frameIntervalMs: 90,
  artifactsDir: '',
};
let task;
let activePage;
let selectedLabel;
let frameSeq = 0;
let lastFrameAt = 0;
let pendingFrame = null;
let streaming = false;
let streamGeneration = 0;
let streamPage;
let stateSignature = '';
let lastState;
let stateLoopRunning = false;
let queue = Promise.resolve();
let totalFramesSent = 0;
let lastFrameBytes = 0;
let currentDialog = null;
let knownTabLabels = null;

function send(message) {
  if (!socket || socket.destroyed || !socket.writable) return false;
  try {
    const line = `${JSON.stringify(message)}\n`;
    if (message.type === 'frame' && socket.writableLength > 4 * 1024 * 1024) return false;
    return socket.write(line);
  } catch {
    return false;
  }
}

function log(level, ...parts) {
  send({ type: 'log', level, message: parts.map((part) => {
    try { return typeof part === 'string' ? part : JSON.stringify(part); } catch { return String(part); }
  }).join(' ') });
}

function errorInfo(error) {
  if (error && typeof error === 'object') {
    return {
      name: error.name || 'Error',
      message: error.message || String(error),
      code: error.code || undefined,
    };
  }
  return { name: 'Error', message: String(error) };
}

function getTabs() {
  return task.tabs().then((tabs) => tabs
    .filter((tab) => typeof tab.label === 'string' && tab.label.length > 0)
    .map((tab) => ({
      label: tab.label,
      title: tab.title || '',
      url: tab.url || '',
      active: tab.active === true,
      openedBy: tab.openedBy || 'unknown',
    })));
}

function formatTabs(tabs, prefixLines = []) {
  const lines = [...prefixLines];
  lines.push('Tabs:');
  for (const tab of tabs) {
    const marker = tab.label === selectedLabel ? '*' : ' ';
    lines.push(`${marker} ${tab.label}${tab.active ? ' (active)' : ''} — ${tab.title || '(untitled)'} — ${tab.url || 'about:blank'}`);
  }
  lines.push(`Selected: ${selectedLabel ?? '(none)'}`);
  return lines.join('\n');
}

async function ensureTaskSpace() {
  const spaces = await listTaskSpaces();
  const wanted = options.taskSpaceName;
  const byName = spaces.find((space) => space.name === wanted);
  const found = byName || spaces.find((space) => String(space.id) === String(wanted));
  if (found) {
    if (found.ownership !== 'agent') {
      throw new Error(`Task space "${wanted}" exists but is not agent-owned (${found.ownership}). Set egolite-browser's taskSpaceName to a fresh name in DSH's plugin configuration.`);
    }
    return await useTaskSpace(found.id ?? found.name);
  }
  return await createTaskSpace(wanted);
}

async function refreshSelectedPage() {
  if (!task) return;
  let tabs = await getTabs();
  if (tabs.length === 0) {
    const page = await task.newPage();
    selectedLabel = page.label;
    activePage = page;
    return;
  }
  if (!tabs.some((tab) => tab.label === selectedLabel)) {
    const next = tabs.find((tab) => tab.active)
      || tabs.find((tab) => tab.label === 'p1')
      || tabs[0];
    selectedLabel = next.label;
    activePage = task.page(selectedLabel);
  }
}

async function startScreencast(page) {
  const generation = ++streamGeneration;
  streaming = true;
  streamPage = page;
  pendingFrame = null;
  try {
    await page.cdp('Page.enable');
  } catch (error) {
    log('debug', 'Page.enable failed', errorInfo(error));
  }
  try {
    await page.cdp('Page.stopScreencast');
  } catch {
    // A page that has never been streamed has nothing to stop.
  }
  try {
    await page.cdp('Page.bringToFront');
  } catch (error) {
    log('debug', 'Page.bringToFront failed', errorInfo(error));
  }
  await page.cdp('Page.startScreencast', {
    format: 'jpeg',
    quality: options.frameQuality,
    maxWidth: options.frameMaxWidth,
    maxHeight: options.frameMaxHeight,
    everyNthFrame: 1,
  });
  void runFrameLoop(generation, page);
}

async function stopScreencast() {
  streaming = false;
  streamGeneration += 1;
  const old = streamPage;
  streamPage = undefined;
  pendingFrame = null;
  if (old) {
    try { await old.cdp('Page.stopScreencast'); } catch { /* page may already be gone */ }
  }
}

async function switchPage(label, { start = true } = {}) {
  const tabs = await getTabs();
  if (!tabs.some((tab) => tab.label === label)) {
    throw new Error(`No page labelled "${label}" exists. Available: ${tabs.map((tab) => tab.label).join(', ') || '(none)'}`);
  }
  await stopScreencast();
  if (currentDialog) {
    currentDialog = null;
    send({ type: 'dialog', dialog: null });
  }
  selectedLabel = label;
  activePage = task.page(label);
  if (start) await startScreencast(activePage);
  stateSignature = '';
  await pushState(true).catch(() => {});
  return tabs;
}

async function runFrameLoop(generation, page) {
  while (streaming && generation === streamGeneration && !stopped) {
    let events = [];
    try {
      events = await page.events();
    } catch (error) {
      if (generation === streamGeneration && !stopped) {
        log('debug', 'events read failed', errorInfo(error));
        await sleep(120);
      }
      continue;
    }
    if (generation !== streamGeneration) break;

    let latest = null;
    for (const event of events) {
      if (!event || typeof event.method !== 'string') continue;
      if (event.method === 'Page.screencastFrame' && event.params) {
        latest = event.params;
        try {
          await page.cdp('Page.screencastFrameAck', { sessionId: event.params.sessionId });
        } catch { /* target may be navigating */ }
      } else if (event.method === 'Page.javascriptDialogOpening') {
        const params = event.params || {};
        currentDialog = {
          type: params.type || 'alert',
          message: params.message || '',
          defaultPrompt: params.defaultPrompt || '',
          url: params.url || '',
        };
        send({ type: 'dialog', dialog: currentDialog });
      } else if (event.method === 'Page.javascriptDialogClosed') {
        currentDialog = null;
        send({ type: 'dialog', dialog: null });
      }
    }
    if (latest) pendingFrame = latest;

    const now = Date.now();
    if (pendingFrame && now - lastFrameAt >= options.frameIntervalMs) {
      const frame = pendingFrame;
      pendingFrame = null;
      lastFrameAt = now;
      frameSeq += 1;
      const data = frame.data || '';
      lastFrameBytes = data.length;
      if (send({
        type: 'frame',
        seq: frameSeq,
        data,
        width: frame.metadata?.deviceWidth ?? null,
        height: frame.metadata?.deviceHeight ?? null,
        ts: Date.now(),
      })) totalFramesSent += 1;
    }
    await sleep(Math.max(12, Math.min(40, Math.floor(options.frameIntervalMs / 2))));
  }
}

async function buildState() {
  let tabs = [];
  try { tabs = await getTabs(); } catch { /* task may be closing */ }
  let info = null;
  if (activePage) {
    try {
      const nextInfo = await activePage.info();
      // A synchronous JS dialog blocks the page context; in that state Ego can
      // report an empty URL/title without throwing. Keep the last good info so
      // the address bar and title do not flash blank behind the dialog.
      info = nextInfo && nextInfo.url ? nextInfo : (lastState?.info ?? nextInfo ?? null);
    } catch {
      // A synchronous JS dialog blocks the page's script context, so info()
      // can fail while a dialog is open. Keep the last known URL/title until
      // the dialog settles instead of flashing an empty address bar.
      info = lastState?.info ?? null;
    }
  }
  let history = null;
  if (activePage) {
    try {
      const raw = await activePage.cdp('Page.getNavigationHistory');
      history = {
        canGoBack: raw.currentIndex > 0,
        canGoForward: raw.currentIndex < raw.entries.length - 1,
      };
    } catch { /* navigation or closing */ }
  }
  return {
    phase: 'live',
    spaceName: options.taskSpaceName,
    spaceId: task?.spaceId ?? null,
    selected: selectedLabel ?? null,
    tabs,
    info,
    history,
    streaming,
    frames: totalFramesSent,
    updatedAt: Date.now(),
  };
}

async function pushState(force = false) {
  if (!initialized) return null;
  const state = await buildState();
  const comparable = {
    phase: state.phase,
    spaceName: state.spaceName,
    spaceId: state.spaceId,
    selected: state.selected,
    tabs: state.tabs,
    history: state.history,
    info: state.info ? {
      url: state.info.url,
      title: state.info.title,
      w: state.info.w,
      h: state.info.h,
      sx: state.info.sx,
      sy: state.info.sy,
    } : null,
    streaming: state.streaming,
  };
  const signature = JSON.stringify(comparable);
  if (!force && signature === stateSignature) return state;
  stateSignature = signature;
  lastState = state;
  send({ type: 'state', state });
  return state;
}

async function stateLoop() {
  if (stateLoopRunning) return;
  stateLoopRunning = true;
  while (!stopped) {
    await sleep(500);
    if (stopped) break;
    try {
      await refreshSelectedPage();
      const tabs = await getTabs();
      if (knownTabLabels === null) {
        knownTabLabels = new Set(tabs.map((tab) => tab.label));
      }
      const fresh = tabs.filter((tab) => !knownTabLabels.has(tab.label));
      knownTabLabels = new Set(tabs.map((tab) => tab.label));
      if (fresh.length > 0) {
        // A link with target=_blank (or window.open) creates a new Ego tab but
        // Ego does not necessarily mark it active for automation. Treat the
        // newest tab as the browser's foreground tab so its content is shown.
        const foreground = fresh.find((tab) => tab.active) || fresh[fresh.length - 1];
        if (foreground && foreground.label !== selectedLabel) {
          await switchPage(foreground.label);
        }
      }
      await pushState(false);
    } catch (error) {
      log('debug', 'state poll failed', errorInfo(error));
    }
  }
  stateLoopRunning = false;
}

function normalizeScope(value) {
  if (value === 'full_page') return 'full_page';
  if (value === 'subtree') return 'subtree';
  return 'only_within_viewport';
}

function clipText(text, maxChars) {
  const limit = Math.max(500, Math.min(200000, Number(maxChars) || 24000));
  if (typeof text !== 'string') text = String(text);
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}\n… [truncated ${text.length - limit} characters; use a narrower root, a smaller maxChars, or page evaluate for targeted data]`;
}

function formatValue(value) {
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value, null, 2); } catch { return String(value); }
}

async function getHistory() {
  const history = await activePage.cdp('Page.getNavigationHistory');
  return history;
}

async function navigateHistory(direction) {
  const history = await getHistory();
  const index = history.currentIndex + direction;
  if (index < 0 || index >= history.entries.length) {
    throw new Error(direction < 0 ? 'There is no previous history entry.' : 'There is no forward history entry.');
  }
  const entry = history.entries[index];
  await activePage.cdp('Page.navigateToHistoryEntry', { entryId: entry.id });
  try { await activePage.waitForLoadState('domcontentloaded', { timeout: 12000 }); } catch { /* keep going; inspect actual state */ }
  await sleep(200);
  const info = await activePage.info().catch(() => null);
  return { entry, info };
}

async function ensureArtifactsDir() {
  if (!options.artifactsDir) return;
  try { fs.mkdirSync(options.artifactsDir, { recursive: true }); } catch { /* screenshot path will report errors */ }
}

function mousePoint(event) {
  const x = Number(event.x);
  const y = Number(event.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Mouse input needs numeric x and y.');
  const info = lastState?.info;
  const maxX = Number(info?.w) > 0 ? Number(info.w) : Infinity;
  const maxY = Number(info?.h) > 0 ? Number(info.h) : Infinity;
  return {
    x: Math.max(0, Math.min(maxX, x)),
    y: Math.max(0, Math.min(maxY, y)),
  };
}

function mouseButton(value) {
  return ['left', 'right', 'middle', 'back', 'forward'].includes(value) ? value : 'left';
}

function cdpModifiers(value) {
  const number = Number(value);
  return Number.isFinite(number) ? (number & 15) : 0;
}

/**
 * Dispatch one raw input event from the embedded panel into the Ego page. Raw
 * CDP input (rather than the agent's Page helpers) preserves modifiers, pointer
 * drags and full-fidelity key events; coordinate mapping happens in the panel.
 */
async function dispatchInputEvent(event) {
  if (!event || typeof event !== 'object') throw new Error('Input event must be an object.');
  const modifiers = cdpModifiers(event.modifiers);
  switch (event.kind) {
    case 'mouseMove': {
      const { x, y } = mousePoint(event);
      await activePage.cdp('Input.dispatchMouseEvent', {
        type: 'mouseMoved', x, y,
        buttons: Number(event.buttons) || 0,
        modifiers,
      });
      return;
    }
    case 'mouseDown': {
      const { x, y } = mousePoint(event);
      await activePage.cdp('Input.dispatchMouseEvent', {
        type: 'mousePressed', x, y,
        button: mouseButton(event.button),
        buttons: Number(event.buttons) || 0,
        clickCount: Math.max(1, Math.min(3, Number(event.clickCount) || 1)),
        modifiers,
      });
      return;
    }
    case 'mouseUp': {
      const { x, y } = mousePoint(event);
      await activePage.cdp('Input.dispatchMouseEvent', {
        type: 'mouseReleased', x, y,
        button: mouseButton(event.button),
        buttons: Number(event.buttons) || 0,
        clickCount: Math.max(1, Math.min(3, Number(event.clickCount) || 1)),
        modifiers,
      });
      return;
    }
    case 'wheel': {
      const { x, y } = mousePoint(event);
      await activePage.cdp('Input.dispatchMouseEvent', {
        type: 'mouseWheel', x, y,
        deltaX: Number(event.deltaX) || 0,
        deltaY: Number(event.deltaY) || 0,
        modifiers,
      });
      return;
    }
    case 'keyDown': {
      const keyCode = Number(event.keyCode) || 0;
      const base = {
        key: String(event.key || ''),
        code: String(event.code || ''),
        windowsVirtualKeyCode: keyCode,
        nativeVirtualKeyCode: keyCode,
        modifiers,
        autoRepeat: event.autoRepeat === true,
        location: Number(event.location) || 0,
      };
      if (typeof event.text === 'string' && event.text.length > 0) {
        await activePage.cdp('Input.dispatchKeyEvent', {
          type: 'keyDown', ...base,
          text: event.text,
          unmodifiedText: typeof event.unmodifiedText === 'string' ? event.unmodifiedText : event.text,
        });
      } else {
        await activePage.cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
      }
      return;
    }
    case 'keyUp': {
      const keyCode = Number(event.keyCode) || 0;
      await activePage.cdp('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: String(event.key || ''),
        code: String(event.code || ''),
        windowsVirtualKeyCode: keyCode,
        nativeVirtualKeyCode: keyCode,
        modifiers,
        location: Number(event.location) || 0,
      });
      return;
    }
    case 'insertText': {
      if (typeof event.text === 'string' && event.text.length > 0) {
        await activePage.cdp('Input.insertText', { text: event.text });
      }
      return;
    }
    default:
      throw new Error(`Unknown input event kind: ${event.kind}`);
  }
}

async function settleDialog(accept, promptText) {
  let handled = false;
  try {
    if (accept) {
      handled = typeof promptText === 'string'
        ? await activePage.acceptDialog(promptText)
        : await activePage.acceptDialog();
    } else {
      handled = await activePage.dismissDialog();
    }
  } catch { /* fall back to raw CDP below */ }
  if (!handled) {
    const params = { accept };
    if (accept && typeof promptText === 'string') params.promptText = promptText;
    await activePage.cdp('Page.handleJavaScriptDialog', params);
  }
  currentDialog = null;
  send({ type: 'dialog', dialog: null });
}

async function closeTabByLabel(label) {
  const tabs = await getTabs();
  if (tabs.length <= 1) throw new Error('Cannot close the last Ego Lite tab. Open another tab first.');
  const target = String(label || selectedLabel || '');
  if (!tabs.some((tab) => tab.label === target)) {
    throw new Error(`No page labelled "${target}" exists. Available: ${tabs.map((tab) => tab.label).join(', ')}`);
  }
  if (target !== selectedLabel) {
    await task.page(target).close();
    stateSignature = '';
    await pushState(true).catch(() => {});
    return `Closed tab ${target}.`;
  }
  const index = tabs.findIndex((tab) => tab.label === target);
  const next = tabs[index + 1] || tabs[index - 1];
  await stopScreencast();
  await task.page(target).close();
  await switchPage(next.label);
  return `Closed tab ${target}. Selected ${next.label}.`;
}

async function runAction(action, args) {
  args = args || {};
  if (!initialized) throw new Error('The Ego Lite bridge is still starting.');
  if (!activePage) throw new Error('No Ego Lite page is selected.');

  switch (action) {
    case 'navigate': {
      const url = String(args.url || '').trim();
      if (!url) throw new Error('navigate requires a non-empty url.');
      await activePage.goto(url, { waitUntil: 'domcontentloaded', timeout: Number(args.timeoutMs) || 30000 });
      const info = await activePage.info().catch(() => null);
      return `Navigated to ${info?.url ?? url}\nTitle: ${info?.title ?? ''}`;
    }
    case 'snapshot': {
      const scope = normalizeScope(args.scope);
      if (scope === 'subtree' && !args.root) throw new Error('A subtree snapshot requires root (a snapshot ref or unique locator).');
      const snapshot = await activePage.snapshot(scope === 'only_within_viewport'
        ? { scope }
        : { scope, ...(scope === 'subtree' ? { root: String(args.root) } : {}) });
      return clipText(snapshot, args.maxChars);
    }
    case 'screenshot': {
      await ensureArtifactsDir();
      let targetPath;
      if (args.path) {
        targetPath = String(args.path);
        if (!path.isAbsolute(targetPath)) throw new Error('screenshot path must be absolute.');
      } else {
        if (!options.artifactsDir) throw new Error('No artifacts directory is configured; pass an absolute screenshot path.');
        targetPath = path.join(options.artifactsDir, `screenshot-${new Date().toISOString().replace(/[:.]/g, '-')}.png`);
      }
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      await activePage.screenshot({ path: targetPath, fullPage: args.fullPage === true });
      const info = await activePage.info().catch(() => null);
      const bytes = fs.existsSync(targetPath) ? fs.statSync(targetPath).size : 0;
      return `Screenshot saved: ${targetPath}\n(${bytes} bytes)\nPage: ${info?.title || '(untitled)'} — ${info?.url || ''}\nInspect it with read_image.`;
    }
    case 'click': {
      if (!args.target) throw new Error('click requires target.');
      const clickOptions = { timeout: Number(args.timeoutMs) || 5000 };
      if (args.button) clickOptions.button = args.button;
      if (args.clickCount) clickOptions.clickCount = Math.max(1, Math.min(3, Number(args.clickCount) || 1));
      if (args.position && typeof args.position === 'object') clickOptions.position = { x: Number(args.position.x), y: Number(args.position.y) };
      if (args.force === true) clickOptions.force = true;
      await activePage.click(String(args.target), clickOptions);
      const info = await activePage.info().catch(() => null);
      return `Clicked ${args.target}.\nPage: ${info?.title || '(untitled)'} — ${info?.url || ''}\nTake a snapshot to verify the result.`;
    }
    case 'fill': {
      if (!args.target) throw new Error('fill requires target.');
      if (typeof args.value !== 'string') throw new Error('fill requires value as a string.');
      await activePage.fill(String(args.target), args.value, {
        clearFirst: args.clearFirst !== false,
        timeout: Number(args.timeoutMs) || 5000,
      });
      return `Filled ${args.target}.`;
    }
    case 'select': {
      if (!args.target) throw new Error('select requires target.');
      if (args.value === undefined) throw new Error('select requires value.');
      await activePage.selectOption(String(args.target), args.value, { timeout: Number(args.timeoutMs) || 5000 });
      return `Selected ${JSON.stringify(args.value)} in ${args.target}.`;
    }
    case 'press': {
      if (!args.key) throw new Error('press requires key.');
      const pressOptions = { timeout: Number(args.timeoutMs) || 5000 };
      if (args.delay !== undefined) pressOptions.delay = Number(args.delay);
      if (args.target) await activePage.press(String(args.target), String(args.key), pressOptions);
      else await activePage.keyboard.press(String(args.key), args.delay === undefined ? undefined : { delay: Number(args.delay) });
      return args.target ? `Pressed ${args.key} on ${args.target}.` : `Pressed ${args.key}.`;
    }
    case 'type': {
      if (typeof args.text !== 'string') throw new Error('type requires text.');
      if (args.delay !== undefined) await activePage.keyboard.type(args.text, { delay: Number(args.delay) });
      else await activePage.keyboard.insertText(args.text);
      return `Typed ${args.text.length} character(s) into the focused element.`;
    }
    case 'hover': {
      if (!args.target) throw new Error('hover requires target.');
      await activePage.hover(String(args.target), { timeout: Number(args.timeoutMs) || 5000 });
      return `Hovered ${args.target}.`;
    }
    case 'scroll': {
      const info = await activePage.info().catch(() => null);
      const x = args.x !== undefined ? Number(args.x) : (info?.w ? info.w / 2 : 500);
      const y = args.y !== undefined ? Number(args.y) : (info?.h ? info.h / 2 : 400);
      const deltaX = Number(args.deltaX) || 0;
      const deltaY = args.deltaY === undefined ? 600 : Number(args.deltaY) || 0;
      await activePage.mouse.move(x, y);
      await activePage.mouse.wheel(deltaX, deltaY);
      return `Scrolled (${deltaX}, ${deltaY}) at viewport point (${Math.round(x)}, ${Math.round(y)}).`;
    }
    case 'evaluate': {
      if (typeof args.expression !== 'string' || !args.expression.trim()) throw new Error('evaluate requires expression.');
      const result = await activePage.evaluate(args.expression);
      return clipText(`Result:\n${formatValue(result)}`, args.maxChars ?? 30000);
    }
    case 'wait_for': {
      const timeout = Math.max(100, Math.min(120000, Number(args.timeoutMs) || 10000));
      if (args.selector) {
        await activePage.waitForSelector(String(args.selector), { state: args.state || 'visible', timeout });
        return `Condition met: selector ${args.selector} is ${args.state || 'visible'}.`;
      }
      if (typeof args.text === 'string' && args.text.length > 0) {
        await activePage.waitForFunction((needle) => !!document.body && document.body.innerText.includes(needle), args.text, { timeout, polling: 200 });
        return `Condition met: page text contains ${JSON.stringify(args.text)}.`;
      }
      throw new Error('wait_for requires selector or text.');
    }
    case 'tabs': {
      return formatTabs(await getTabs());
    }
    case 'new_tab': {
      const page = await task.newPage();
      await switchPage(page.label);
      let info = await page.info().catch(() => null);
      if (args.url) {
        await page.goto(String(args.url), { waitUntil: 'domcontentloaded', timeout: Number(args.timeoutMs) || 30000 });
        info = await page.info().catch(() => null);
      }
      return `Opened tab ${page.label}. It is selected and mirrored in the right panel.\nTitle: ${info?.title || ''}\nURL: ${info?.url || ''}`;
    }
    case 'select_tab': {
      if (!args.label) throw new Error('select_tab requires label.');
      const tabs = await switchPage(String(args.label));
      const tab = tabs.find((item) => item.label === String(args.label));
      return `Selected tab ${args.label} — ${tab?.title || ''} — ${tab?.url || ''}`;
    }
    case 'close_tab': {
      return await closeTabByLabel(args.label);
    }
    case 'back': {
      const { entry, info } = await navigateHistory(-1);
      return `Went back to ${info?.url ?? entry.url}\nTitle: ${info?.title ?? entry.title ?? ''}`;
    }
    case 'forward': {
      const { entry, info } = await navigateHistory(1);
      return `Went forward to ${info?.url ?? entry.url}\nTitle: ${info?.title ?? entry.title ?? ''}`;
    }
    case 'reload': {
      await activePage.reload({ waitUntil: 'domcontentloaded', timeout: Number(args.timeoutMs) || 30000 });
      const info = await activePage.info().catch(() => null);
      if (streaming) await startScreencast(activePage);
      return `Reloaded ${info?.url || ''}\nTitle: ${info?.title || ''}`;
    }
    case 'get_info': {
      const info = await activePage.info().catch(() => null);
      const rawHistory = await activePage.cdp('Page.getNavigationHistory').catch(() => null);
      const lines = [`Selected: ${selectedLabel ?? '(none)'}`];
      if (rawHistory) {
        lines.push(`History: canGoBack=${rawHistory.currentIndex > 0}, canGoForward=${rawHistory.currentIndex < rawHistory.entries.length - 1}`);
      }
      if (currentDialog) {
        lines.push(`Dialog (${currentDialog.type}): ${currentDialog.message || ''}`);
        if (currentDialog.defaultPrompt) lines.push(`Default prompt: ${currentDialog.defaultPrompt}`);
      }
      lines.push(JSON.stringify(info, null, 2));
      return lines.join('\n');
    }
    case 'accept_dialog': {
      await settleDialog(true, typeof args.promptText === 'string' ? args.promptText : undefined);
      return 'Accepted the page dialog.';
    }
    case 'dismiss_dialog': {
      await settleDialog(false);
      return 'Dismissed the page dialog.';
    }
    case 'input_batch': {
      if (!Array.isArray(args.events)) throw new Error('input_batch requires an events array.');
      const events = args.events.slice(0, 512);
      let processed = 0;
      let failed = 0;
      let lastError;
      for (const event of events) {
        try {
          await dispatchInputEvent(event);
          processed += 1;
        } catch (error) {
          failed += 1;
          lastError = error;
        }
      }
      if (failed > 0 && processed === 0) throw lastError || new Error('Input dispatch failed.');
      return `Dispatched ${processed} input event(s)${failed ? `; ${failed} failed` : ''}.`;
    }
    default:
      throw new Error(`Unknown egolite action: ${action}`);
  }
}

async function handleMessage(message) {
  if (!message || typeof message !== 'object') return;
  if (message.type === 'init') {
    try {
      if (initialized) throw new Error('Bridge is already initialized.');
      options = { ...options, ...(message.config || {}) };
      options.frameQuality = Math.max(30, Math.min(95, Number(options.frameQuality) || 92));
      options.frameMaxWidth = Math.max(320, Math.min(3840, Number(options.frameMaxWidth) || 3200));
      options.frameMaxHeight = Math.max(240, Math.min(2160, Number(options.frameMaxHeight) || 2000));
      options.frameIntervalMs = Math.max(50, Math.min(1000, Number(options.frameIntervalMs) || 90));
      if (options.artifactsDir) await ensureArtifactsDir();
      task = await ensureTaskSpace();
      await refreshSelectedPage();
      knownTabLabels = new Set((await getTabs()).map((tab) => tab.label));
      await startScreencast(activePage);
      initialized = true;
      await pushState(true);
      void stateLoop();
      send({
        type: 'response', id: message.id, ok: true,
        value: { spaceId: task.spaceId, spaceName: options.taskSpaceName, selected: selectedLabel },
      });
      log('info', `bridge ready in task space "${options.taskSpaceName}" (${task.spaceId}), selected ${selectedLabel}`);
    } catch (error) {
      send({ type: 'response', id: message.id, ok: false, error: errorInfo(error) });
    }
    return;
  }
  if (message.type === 'command') {
    try {
      const value = await runAction(String(message.action), message.args || {});
      await pushState(true).catch(() => {});
      send({ type: 'response', id: message.id, ok: true, value });
    } catch (error) {
      await pushState(true).catch(() => {});
      send({ type: 'response', id: message.id, ok: false, error: errorInfo(error) });
    }
    return;
  }
  if (message.type === 'ping') {
    send({ type: 'pong', id: message.id, state: lastState ? { phase: lastState.phase, selected: lastState.selected } : null });
  }
}

function enqueue(message) {
  queue = queue.then(() => handleMessage(message)).catch((error) => {
    log('error', 'message handler failed', errorInfo(error));
  });
}

let buffer = '';
function connect() {
  socket = net.connect({ host: CONFIG.host || '127.0.0.1', port: CONFIG.port });
  socket.setNoDelay(true);
  socket.on('connect', () => {
    send({ type: 'hello', protocol: 1, token: CONFIG.token, pid: process.pid });
  });
  socket.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index);
      buffer = buffer.slice(index + 1);
      if (!line.trim()) continue;
      let message;
      try { message = JSON.parse(line); } catch { continue; }
      enqueue(message);
    }
  });
  socket.on('error', () => { /* the close event below performs cleanup */ });
  socket.on('close', () => {
    stopped = true;
    streaming = false;
    streamGeneration += 1;
    process.exit(0);
  });
}

connect();
