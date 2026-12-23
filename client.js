window.__ModuleLoader__.load({
  // Must equal the npm package name: DSH looks the browser module up by it.
  id: 'dsh-plugin-egolite',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useId, useRef, useState, useSyncExternalStore } = React;

    const NAMESPACE = 'egolite';
    const KIND = 'egolite';
    // Stable internal tab id (independent of the npm package name, so saved
    // sidebar layouts keep restoring across package renames).
    const TAB_ID = 'dsh-egolite';

    const en = {
      'tabTitle': 'Ego Lite',
      'guide.title': 'Ego Lite browser',
      'guide.description': 'A live browser page the agent can control.',
      'status.live': 'Connected',
      'status.starting': 'Starting Ego Lite',
      'status.connecting': 'Connecting',
      'status.reconnecting': 'Reconnecting',
      'status.error': 'Not connected',
      'status.idle': 'Starting Ego Lite',
      'action.reload': 'Reload page',
      'action.reconnect': 'Reconnect',
      'mode.aria': 'Browsing mode',
      'mode.embed': 'Embedded',
      'mode.mirror': 'Read-only',
      'mode.embed.tip': 'Embedded mode: interact directly with the Ego Lite page in this panel.',
      'mode.mirror.tip': 'Read-only mirror mode: view only; the agent operates the page.',
      'address.label': 'Address bar',
      'address.placeholder': 'URL',
      'address.go': 'Open address',
      'nav.back': 'Back',
      'nav.forward': 'Forward',
      'tab.new': 'New tab',
      'tab.close': 'Close tab',
      'tab.closeAria': 'Close tab {title}',
      'tab.untitled': 'Untitled',
      'tabs.aria': 'Ego Lite tabs',
      'keyboard.label': 'Keyboard input to the Ego Lite page',
      'dialog.aria': 'Page dialog',
      'dialog.accept': 'OK',
      'dialog.cancel': 'Cancel',
      'dialog.blocked': 'Switch to embedded mode to respond to this page dialog.',
      'error.navigateFailed': 'Navigation failed',
      'error.tabFailed': 'Tab action failed',
      'error.dialogFailed': 'Dialog action failed',
      'dialog.title': 'Page dialog',
      'loading.navigate': 'Opening page…',
      'loading.history': 'Navigating…',
      'loading.tab': 'Updating tabs…',
      'shortcuts.tip': 'Ctrl/Cmd+L: focus address bar · Ctrl/Cmd+T: new tab · Ctrl/Cmd+W: close tab · Ctrl/Cmd+R or F5: reload · Alt+←/→: back/forward · Ctrl/Cmd+V: paste text into the page',
      'quality.tip': 'Raw frame: {w}×{h} device pixels · live CDP stream',
      'help.button': 'Keyboard shortcuts',
      'help.title': 'Keyboard shortcuts',
      'help.close': 'Close keyboard shortcuts',
      'help.address': 'Focus address bar',
      'help.newTab': 'New tab',
      'help.closeTab': 'Close current tab',
      'help.reload': 'Reload page',
      'help.history': 'Back / Forward',
      'help.paste': 'Paste text into page',
      'help.pageTab': 'Move focus inside page',
      'frame.aria': 'Ego Lite live browser page. Remote content is rendered as an image; ask the agent to use egolite snapshot for accessible text.',
      'readonly.tooltip': 'Read-only live mirror. Ask the agent in chat to operate this page.',
      'url.waiting': 'Waiting for a page…',
      'loading.title': 'Opening Ego Lite…',
      'error.title': 'Ego Lite is not connected',
      'error.body': 'Make sure Ego Lite is installed and running, then reconnect.',
      'error.retry': 'Reconnect',
      'error.detail': 'Technical detail',
      'error.reloadFailed': 'Reload failed',
      'error.reconnectFailed': 'Reconnect failed',
      'frame.alt': 'Live Ego Lite browser page',
      'frame.stale': 'Last frame · updating',
      'space.aria': 'Ego task space for this DSH workspace',
      'space.hint': 'Each DSH workspace can use its own Ego task space. Pages, tabs and the egolite tool follow this mapping.',
      'space.default': 'Default · {space}',
      'space.defaultEmpty': 'Default task space',
      'space.refresh': 'Refresh task spaces',
      'space.loading': 'Loading task spaces…',
      'space.switching': 'Switching task space…',
      'space.error': 'Could not switch the Ego task space',
      'space.listError': 'Could not list Ego task spaces',
      'space.missing': 'not found in Ego',
      'space.ownership.user': 'user-owned',
      'space.ownership.other': 'not agent-owned',
      'agent.controlling': 'Agent operating',
      'agent.fx.hide': 'Hide agent control effects',
      'agent.fx.show': 'Show agent control effects',
    };

    const zh = {
      'tabTitle': 'Ego Lite',
      'guide.title': 'Ego Lite 浏览器',
      'guide.description': '由 agent 实时控制的浏览器页面。',
      'status.live': '已连接',
      'status.starting': '正在启动 Ego Lite',
      'status.connecting': '正在连接',
      'status.reconnecting': '正在重连',
      'status.error': '未连接',
      'status.idle': '正在启动 Ego Lite',
      'action.reload': '刷新页面',
      'action.reconnect': '重新连接',
      'mode.aria': '浏览模式',
      'mode.embed': '嵌入',
      'mode.mirror': '只读',
      'mode.embed.tip': '嵌入模式：可直接在此面板中操作 Ego Lite 页面。',
      'mode.mirror.tip': '只读模式：画面只读，页面由 Agent 操作。',
      'address.label': '地址栏',
      'address.placeholder': '网址',
      'address.go': '打开网址',
      'nav.back': '后退',
      'nav.forward': '前进',
      'tab.new': '新建标签页',
      'tab.close': '关闭标签页',
      'tab.closeAria': '关闭标签页 {title}',
      'tab.untitled': '未命名',
      'tabs.aria': 'Ego Lite 标签页',
      'keyboard.label': '输入到 Ego Lite 页面的键盘输入',
      'dialog.aria': '页面对话框',
      'dialog.accept': '确定',
      'dialog.cancel': '取消',
      'dialog.blocked': '切换到嵌入模式后可处理此页面对话框。',
      'error.navigateFailed': '导航失败',
      'error.tabFailed': '标签页操作失败',
      'error.dialogFailed': '对话框操作失败',
      'dialog.title': '页面对话框',
      'loading.navigate': '正在打开网页…',
      'loading.history': '正在导航…',
      'loading.tab': '正在更新标签页…',
      'shortcuts.tip': 'Ctrl/Cmd+L 聚焦地址栏 · Ctrl/Cmd+T 新建标签页 · Ctrl/Cmd+W 关闭标签页 · Ctrl/Cmd+R 或 F5 刷新 · Alt+←/→ 后退/前进 · Ctrl/Cmd+V 粘贴文本到页面',
      'quality.tip': '原始画面 {w}×{h} 设备像素 · CDP 实时流',
      'help.button': '键盘快捷键',
      'help.title': '键盘快捷键',
      'help.close': '关闭快捷键说明',
      'help.address': '聚焦地址栏',
      'help.newTab': '新建标签页',
      'help.closeTab': '关闭当前标签页',
      'help.reload': '刷新页面',
      'help.history': '后退 / 前进',
      'help.paste': '粘贴文本到页面',
      'help.pageTab': '页面内焦点',
      'frame.aria': 'Ego Lite 实时浏览器页面。远程页面以图像呈现；需要可访问文本时可让 Agent 使用 egolite snapshot。',
      'readonly.tooltip': '只读实时镜像。请在对话中让 Agent 操作页面。',
      'url.waiting': '等待页面加载…',
      'loading.title': '正在打开 Ego Lite…',
      'error.title': 'Ego Lite 未连接',
      'error.body': '请确认 Ego Lite 已安装并正在运行，然后重新连接。',
      'error.retry': '重新连接',
      'error.detail': '技术详情',
      'error.reloadFailed': '刷新页面失败',
      'error.reconnectFailed': '重新连接失败',
      'frame.alt': 'Ego Lite 实时浏览器页面',
      'frame.stale': '上次画面 · 正在更新',
      'space.aria': '当前 DSH 工作区使用的 Ego 任务空间',
      'space.hint': '每个 DSH 工作区可以使用独立的 Ego 任务空间；页面、标签页和 egolite 工具都按此映射工作。',
      'space.default': '默认 · {space}',
      'space.defaultEmpty': '默认任务空间',
      'space.refresh': '刷新任务空间列表',
      'space.loading': '正在读取任务空间…',
      'space.switching': '正在切换任务空间…',
      'space.error': '切换 Ego 任务空间失败',
      'space.listError': '无法读取 Ego 任务空间列表',
      'space.missing': 'Ego 中未找到',
      'space.ownership.user': '用户空间',
      'space.ownership.other': '非 Agent 空间',
      'agent.controlling': 'Agent 正在操作',
      'agent.fx.hide': '隐藏 Agent 受控特效',
      'agent.fx.show': '显示 Agent 受控特效',
    };

    function fill(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
    }

    function apiPath(relative) {
      const clean = String(relative).replace(/^\/+/, '');
      if (typeof document === 'undefined') return `/${clean}`;
      try { return new URL(clean, document.baseURI).pathname; } catch { return `/${clean}`; }
    }

    function messageOf(error) {
      if (!error) return '';
      if (typeof error === 'string') return error;
      return error.message || error.name || String(error);
    }

    function EgoMark(props) {
      const size = props.size ?? 24;
      return h('svg', {
        width: size, height: size, viewBox: '0 0 36 36', fill: 'none',
        'aria-hidden': true, focusable: false, className: props.className, style: props.style,
      },
      h('rect', { x: 4.5, y: 6.5, width: 27, height: 23, rx: 5.5, fill: '#3367F5' }),
      h('path', { d: 'M4.5 12.2C4.5 9.06 7.05 6.5 10.2 6.5h15.6c3.15 0 5.7 2.56 5.7 5.7v1.55H4.5V12.2Z', fill: '#2346B8' }),
      h('circle', { cx: 9.3, cy: 9.9, r: 1.15, fill: '#C9D8FF' }),
      h('circle', { cx: 13.1, cy: 9.9, r: 1.15, fill: '#C9D8FF' }),
      h('circle', { cx: 16.9, cy: 9.9, r: 1.15, fill: '#C9D8FF' }),
      h('rect', { x: 7.7, y: 16.1, width: 20.6, height: 10.4, rx: 2.2, fill: '#F6F9FF' }),
      h('path', { d: 'M13.5 18.2 23.1 22l-4.3 1.15-1.8 4.05-3.5-8.99Z', fill: '#2346B8' }));
    }

    function ReloadIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M13.2 6.2A5.4 5.4 0 1 0 13.4 9.4', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round' }),
        h('path', { d: 'M13.3 2.9v3.4H9.9', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }

    function ReconnectIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M6.5 3.6 4.3 5.8a3.1 3.1 0 0 0 0 4.4l1.1 1.1', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round' }),
        h('path', { d: 'M9.5 12.4l2.2-2.2a3.1 3.1 0 0 0 0-4.4L10.6 4.7', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round' }),
        h('path', { d: 'M6.1 9.9h3.8', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round' }));
    }

    function KeyboardIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 18 18', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 1.5, y: 4, width: 15, height: 10, rx: 2.5, stroke: 'currentColor', strokeWidth: 1.3 }),
        h('path', { d: 'M5 7.2h.01M8 7.2h.01M11 7.2h.01M13.3 7.2h.01M5.5 10.5h7', stroke: 'currentColor', strokeWidth: 1.55, strokeLinecap: 'round' }));
    }

    const CSS = `
.egolite-root {
  --egl-blue: var(--dsw-alias-brand-primary, #3367f5);
  --egl-ink: var(--dsw-alias-label-primary);
  --egl-dim: var(--dsw-alias-label-secondary);
  --egl-line: var(--dsw-alias-border-l3, var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.28)));
  --egl-surface: var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.08));
  --egl-hover: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.16)));
  position: relative; display: flex; flex: 1 1 auto; flex-direction: column; height: 100%; min-height: 0; min-width: 0;
  color: var(--egl-ink); background: var(--dsw-alias-bg-base);
  font: var(--dsw-font-xxs-12, 12px/1.4 system-ui, sans-serif);
  container-type: inline-size;
}

/* ── Chrome: exactly two rows (title bar + browser toolbar) ─────────────── */
.egolite-chrome {
  position: relative; z-index: 4; display: flex; flex: 0 0 auto; flex-direction: column;
  background: linear-gradient(180deg, color-mix(in srgb, var(--egl-surface) 55%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base));
  border-bottom: 1px solid var(--egl-line);
  box-shadow: 0 3px 12px -10px rgba(0, 0, 0, 0.45);
}
.egolite-topbar, .egolite-toolbar {
  display: flex; align-items: center; flex: 0 0 auto; box-sizing: border-box;
  height: 42px; min-width: 0; padding: 0 8px; gap: 8px;
}
.egolite-topbar { padding-left: 10px; gap: 7px; border-bottom: 0.5px solid color-mix(in srgb, var(--egl-line) 75%, transparent); }
.egolite-toolbar { padding-left: 6px; gap: 4px; }
.egolite-brand { display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; font-weight: 600; letter-spacing: 0.01em; color: var(--egl-ink); }
.egolite-brand svg { filter: drop-shadow(0 2px 4px color-mix(in srgb, var(--egl-blue) 35%, transparent)); }
.egolite-brand-name { white-space: nowrap; }
.egolite-status-pill {
  display: inline-flex; align-items: center; gap: 5px; flex: 0 1 auto; min-width: 0; height: 22px; padding: 0 8px 0 7px;
  box-sizing: border-box; border-radius: 999px; color: var(--egl-dim); background: var(--egl-surface);
  border: 0.5px solid var(--egl-line); font: var(--dsw-font-xxxs-11, 11px/1.4 system-ui, sans-serif);
  transition: background-color 0.22s ease, color 0.22s ease, border-color 0.22s ease;
}
.egolite-status { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.egolite-dot { display: block; flex: 0 0 auto; width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); transition: background-color 0.22s ease, box-shadow 0.22s ease; }
.egolite-dot.is-live { background: var(--dsw-alias-state-success-primary); box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--dsw-alias-state-success-primary) 18%, transparent); }
.egolite-dot.is-error { background: var(--dsw-alias-state-error-primary); }
.egolite-dot.is-starting { background: var(--dsw-alias-state-warn-primary); animation: egolite-pulse 1.25s ease-in-out infinite; }
.egolite-status-pill.is-agent {
  color: var(--egl-blue); border-color: color-mix(in srgb, var(--egl-blue) 38%, transparent);
  background: color-mix(in srgb, var(--egl-blue) 11%, transparent);
}
.egolite-status-pill.is-agent .egolite-dot { background: var(--egl-blue); box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--egl-blue) 20%, transparent); animation: egolite-pulse 0.9s ease-in-out infinite; }
@keyframes egolite-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.82); } }
.egolite-spacer { flex: 1 1 auto; min-width: 0; }
.egolite-title {
  flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--egl-dim); font-weight: 500; margin-left: 1px;
}
.egolite-quality {
  display: inline-flex; align-items: center; flex: 0 0 auto; height: 20px; padding: 0 7px; border-radius: 6px;
  border: 0.5px solid var(--egl-line); color: var(--egl-dim); background: var(--egl-surface);
  font: 10.5px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: 0.03em; white-space: nowrap;
}
.egolite-quality.is-hd {
  color: var(--egl-blue); border-color: color-mix(in srgb, var(--egl-blue) 32%, transparent);
  background: color-mix(in srgb, var(--egl-blue) 8%, transparent);
}

/* Segmented mode switch with a sliding thumb */
.egolite-modes {
  position: relative; display: inline-grid; grid-template-columns: 1fr 1fr; align-items: center; flex: 0 0 auto;
  height: 28px; padding: 2px; box-sizing: border-box; background: var(--egl-surface);
  border: 0.5px solid var(--egl-line); border-radius: 999px;
}
.egolite-modes-thumb {
  position: absolute; top: 2px; bottom: 2px; left: 2px; width: calc(50% - 2px); border-radius: 999px;
  background: var(--egl-blue); box-shadow: 0 1px 5px color-mix(in srgb, var(--egl-blue) 45%, transparent);
  transition: transform 0.26s cubic-bezier(0.3, 0.7, 0.3, 1.1); pointer-events: none;
}
.egolite-modes[data-mode="mirror"] .egolite-modes-thumb { transform: translateX(100%); }
.egolite-mode-button {
  position: relative; z-index: 1; height: 24px; padding: 0 10px; border: 0; border-radius: 999px; background: transparent;
  color: var(--egl-dim); font: var(--dsw-font-xxxs-11, 11px/1.4 system-ui, sans-serif); white-space: nowrap; cursor: pointer;
  transition: color 0.2s ease;
}
.egolite-mode-button.is-active { color: var(--dsw-alias-bg-base); font-weight: 600; }
.egolite-mode-button:hover:not(.is-active) { color: var(--egl-ink); }
.egolite-mode-button:focus-visible { outline: 1.5px solid var(--egl-blue); outline-offset: 1px; }

/* Task-space combobox */
.egolite-space-field {
  position: relative; display: inline-flex; align-items: center; gap: 4px; flex: 0 1 auto; min-width: 104px; max-width: 228px;
  height: 28px; padding: 0 3px 0 7px; box-sizing: border-box; color: var(--egl-dim); background: var(--egl-surface);
  border: 0.5px solid var(--egl-line); border-radius: 8px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
}
.egolite-space-field:hover { border-color: color-mix(in srgb, var(--egl-blue) 38%, var(--egl-line)); }
.egolite-space-field:focus-within { border-color: var(--egl-blue); box-shadow: 0 0 0 2px color-mix(in srgb, var(--egl-blue) 22%, transparent); }
.egolite-space-icon { display: inline-flex; flex: 0 0 auto; opacity: 0.85; }
.egolite-space-select {
  appearance: none; -webkit-appearance: none; flex: 1 1 auto; min-width: 0; height: 26px; margin: 0; padding: 0 16px 0 0;
  border: 0; outline: none; color: var(--egl-ink); background-color: transparent; cursor: pointer;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M2 3.7 5 6.8 8 3.7' fill='none' stroke='%23858b94' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 1px center; background-size: 10px 10px;
  font: var(--dsw-font-xxxs-11, 11px/1.4 system-ui, sans-serif); text-overflow: ellipsis; transition: opacity 0.15s ease;
}
.egolite-space-select:disabled { opacity: 0.55; cursor: default; }
.egolite-space-refresh { width: 22px; height: 22px; border-radius: 6px; }
.egolite-space-refresh.is-static { display: inline-flex; align-items: center; justify-content: center; pointer-events: none; }

.egolite-divider { flex: 0 0 auto; width: 1px; height: 15px; margin: 0 2px; background: var(--egl-line); opacity: 0.8; }
.egolite-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 1px; }
.egolite-icon-button {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 28px; height: 28px; padding: 0;
  color: var(--egl-dim); background: transparent; border: 0; border-radius: 8px; cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, transform 0.1s ease;
}
.egolite-icon-button:hover:not(:disabled) { color: var(--egl-ink); background: var(--egl-hover); }
.egolite-icon-button:active:not(:disabled) { transform: scale(0.9); }
.egolite-icon-button:focus-visible { outline: 1.5px solid var(--egl-blue); outline-offset: -1px; }
.egolite-icon-button:disabled { opacity: 0.38; cursor: default; }
.egolite-fx-toggle.is-on { color: var(--egl-blue); background: color-mix(in srgb, var(--egl-blue) 11%, transparent); }
.egolite-fx-toggle.is-on:hover:not(:disabled) { color: var(--egl-blue); background: color-mix(in srgb, var(--egl-blue) 18%, transparent); }

/* Row 2: navigation + address + tabs */
.egolite-nav-group { display: inline-flex; align-items: center; flex: 0 0 auto; gap: 1px; }
.egolite-address-form { display: flex; align-items: center; gap: 4px; flex: 1 1 100px; min-width: 56px; margin: 0; }
.egolite-address {
  display: block; flex: 1 1 auto; min-width: 0; height: 28px; line-height: 27px; box-sizing: border-box; padding: 0 10px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--egl-dim); background: var(--egl-surface);
  border: 1px solid transparent; border-radius: 8px;
  font: 11px/27px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; user-select: text;
}
.egolite-address-input {
  display: block; flex: 1 1 auto; min-width: 0; height: 28px; line-height: 27px; box-sizing: border-box; padding: 0 10px; margin: 0;
  color: var(--egl-ink); background: var(--egl-surface); border: 1px solid transparent; border-radius: 8px;
  font: var(--dsw-font-xxs-12, 12px/1.4 system-ui, sans-serif); outline: none; text-overflow: ellipsis;
  transition: background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.egolite-address-input::placeholder { color: var(--egl-dim); opacity: 0.9; }
.egolite-address-input:hover:not(:disabled) { border-color: var(--egl-line); }
.egolite-address-input:focus {
  background: var(--dsw-alias-bg-base); border-color: var(--egl-blue);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--egl-blue) 20%, transparent);
}
.egolite-address-input:disabled { opacity: 0.55; }
.egolite-go {
  width: 26px; height: 26px; border-radius: 8px; background: var(--egl-blue); color: var(--dsw-alias-bg-base);
  animation: egolite-pop 0.16s ease-out;
}
.egolite-icon-button.egolite-go:hover:not(:disabled) { background: var(--egl-blue); color: var(--dsw-alias-bg-base); filter: brightness(1.1); }
.egolite-tabstrip {
  display: flex; align-items: center; gap: 3px; flex: 0 1 auto; min-width: 0; max-width: 46%; overflow-x: auto; overflow-y: hidden;
  padding: 2px 0; scrollbar-width: none; -ms-overflow-style: none;
}
.egolite-tabstrip::-webkit-scrollbar { display: none; }
.egolite-tabitem {
  display: inline-flex; align-items: center; flex: 0 1 auto; min-width: 0; max-width: 188px; height: 26px; padding-left: 1px;
  border-radius: 7px; border: 0.5px solid transparent; color: var(--egl-dim);
  transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}
.egolite-tabitem.is-active { flex-shrink: 0.35; }
.egolite-tabitem:hover { color: var(--egl-ink); background: color-mix(in srgb, var(--egl-hover) 70%, transparent); }
.egolite-tabitem.is-active { color: var(--egl-ink); background: var(--egl-surface); border-color: var(--egl-line); }
.egolite-tab-select {
  display: inline-flex; align-items: center; gap: 5px; flex: 0 1 auto; min-width: 0; height: 25px; padding: 0 4px 0 4px;
  overflow: hidden;
  border: 0; background: transparent; color: inherit; cursor: pointer; font: var(--dsw-font-xxxs-11, 11px/1.4 system-ui, sans-serif);
}
.egolite-tab-select:disabled { opacity: 0.55; cursor: default; }
.egolite-tab-select:focus-visible { outline: 1.5px solid var(--egl-blue); outline-offset: -1px; border-radius: 6px; }
.egolite-tab-label {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; min-width: 20px; height: 16px; padding: 0 4px;
  box-sizing: border-box; border-radius: 4px; background: color-mix(in srgb, var(--egl-dim) 12%, transparent); color: var(--egl-dim);
  font: 10px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: 0.02em;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.egolite-tabitem.is-active .egolite-tab-label { background: color-mix(in srgb, var(--egl-blue) 15%, transparent); color: var(--egl-blue); }
.egolite-tab-title { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.egolite-tab-close {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 18px; height: 18px; margin: 0 3px 1px 0; padding: 0;
  border: 0; border-radius: 5px; background: transparent; color: var(--egl-dim); font: 13px/1 system-ui, sans-serif; cursor: pointer;
  opacity: 0; transition: opacity 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}
.egolite-tabitem:hover .egolite-tab-close, .egolite-tabitem.is-active .egolite-tab-close, .egolite-tabitem:focus-within .egolite-tab-close { opacity: 1; }
.egolite-tab-close:hover:not(:disabled) { color: var(--egl-ink); background: var(--egl-hover); }
.egolite-tab-close:focus-visible { opacity: 1; outline: 1.5px solid var(--egl-blue); outline-offset: -1px; }
.egolite-tab-close:disabled { cursor: default; }
.egolite-tab-add {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 26px; height: 26px; padding: 0 0 1px;
  border: 0; border-radius: 7px; background: transparent; color: var(--egl-dim); font: 17px/1 system-ui, sans-serif; cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, transform 0.1s ease;
}
.egolite-tab-add:hover:not(:disabled) { color: var(--egl-ink); background: var(--egl-hover); }
.egolite-tab-add:active:not(:disabled) { transform: scale(0.9); }
.egolite-tab-add:focus-visible { outline: 1.5px solid var(--egl-blue); outline-offset: -1px; }
.egolite-tab-add:disabled { opacity: 0.4; cursor: default; }

/* Error strips (only shown when something actually failed) */
.egolite-alert {
  display: flex; align-items: flex-start; gap: 6px; flex: 0 0 auto; padding: 6px 10px;
  color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-base));
  border-bottom: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 26%, var(--egl-line));
  font: var(--dsw-font-xxxs-11, 11px/1.45 system-ui, sans-serif); overflow-wrap: anywhere;
  animation: egolite-slide-down 0.2s cubic-bezier(0.2, 0.8, 0.3, 1);
}
.egolite-alert-dot { flex: 0 0 auto; width: 6px; height: 6px; margin-top: 4px; border-radius: 50%; background: currentColor; }

/* Stage */
.egolite-body { position: relative; display: flex; flex: 1 1 auto; align-items: center; justify-content: center; min-height: 0; min-width: 0; overflow: hidden; background: var(--dsw-alias-bg-layer-1); }
.egolite-body:focus-visible { outline: 1.5px solid var(--egl-blue); outline-offset: -2px; }
.egolite-body.is-embed { touch-action: none; user-select: none; cursor: default; background: var(--dsw-alias-bg-base); }
.egolite-body.is-embed:focus-within { box-shadow: inset 0 0 0 1.5px var(--egl-blue); }
.egolite-progress { position: absolute; top: 0; left: 0; right: 0; height: 2px; z-index: 14; overflow: hidden; pointer-events: none; }
.egolite-progress::after {
  content: ''; position: absolute; top: 0; left: -35%; width: 35%; height: 100%;
  background: linear-gradient(90deg, transparent, var(--egl-blue), transparent); border-radius: 999px;
  animation: egolite-progress-slide 1.1s ease-in-out infinite;
}
@keyframes egolite-progress-slide { from { left: -35%; } to { left: 100%; } }
.egolite-frame {
  display: block; width: 100%; height: 100%; max-width: 100%; max-height: 100%;
  object-fit: contain; object-position: center top; user-select: none; -webkit-user-drag: none;
  background: var(--dsw-alias-bg-base);
  transition: opacity 160ms ease, filter 160ms ease; animation: egolite-frame-in 0.3s ease-out;
}
@keyframes egolite-frame-in { from { opacity: 0; } to { opacity: 1; } }
.egolite-body.is-stale .egolite-frame { opacity: 0.42; filter: saturate(0.7); }
.egolite-overlay {
  position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 12;
  display: inline-flex; align-items: center; gap: 6px; max-width: calc(100% - 24px); padding: 4px 11px;
  color: var(--egl-ink); background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-2));
  border: 0.5px solid var(--egl-line); border-radius: 999px;
  box-shadow: 0 4px 16px -4px rgba(0, 0, 0, 0.24); backdrop-filter: blur(8px);
  font: var(--dsw-font-xxxs-11, 11px/1.4 system-ui, sans-serif); pointer-events: none; white-space: nowrap;
}
.egolite-empty {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 9px;
  box-sizing: border-box; width: 100%; max-width: 330px; padding: 24px; text-align: center;
}
.egolite-empty-mark { display: flex; align-items: center; justify-content: center; width: 42px; height: 42px; border-radius: 12px; background: var(--egl-surface); animation: egolite-breathe 2.4s ease-in-out infinite; }
.egolite-empty-title { margin: 2px 0 0; font: var(--dsw-font-xs-13, 13px/1.4 system-ui, sans-serif); font-weight: 600; color: var(--egl-ink); }
.egolite-empty-text { margin: 0; color: var(--egl-dim); font: var(--dsw-font-xxs-12, 12px/1.5 system-ui, sans-serif); }
.egolite-error-detail {
  box-sizing: border-box; width: 100%; max-height: 150px; margin: 2px 0 0; padding: 8px 9px; overflow: auto;
  color: var(--egl-dim); background: var(--egl-surface); border: 0.5px solid var(--egl-line); border-radius: 8px;
  font: var(--dsw-font-xxxs-11, 11px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  white-space: pre-wrap; overflow-wrap: anywhere; text-align: left; user-select: text;
}
.egolite-retry {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px; margin-top: 3px;
  color: var(--dsw-alias-bg-base); background: var(--egl-blue); border: 0; border-radius: 8px; font: inherit; font-weight: 500; cursor: pointer;
  transition: filter 0.15s ease, transform 0.1s ease;
}
.egolite-retry:hover { filter: brightness(1.08); }
.egolite-retry:active { transform: scale(0.96); }
.egolite-retry:focus-visible { outline: 2px solid var(--egl-blue); outline-offset: 2px; }
.egolite-retry:disabled { opacity: 0.55; cursor: default; }
.egolite-spinner { width: 18px; height: 18px; border: 2px solid var(--egl-line); border-top-color: var(--egl-blue); border-radius: 50%; animation: egolite-spin 0.8s linear infinite; }
@keyframes egolite-spin { to { transform: rotate(360deg); } }
@keyframes egolite-breathe { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
@keyframes egolite-pop { from { opacity: 0; transform: scale(0.8); } to { opacity: 1; transform: scale(1); } }
@keyframes egolite-slide-down { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }

/* Agent-in-control effect: orbiting border + breathing glow + light sweep + floating pill */
.egolite-agent-fx { position: absolute; inset: 0; z-index: 6; overflow: hidden; pointer-events: none; }
.egolite-agent-border {
  position: absolute; inset: 0; padding: 2px; box-sizing: border-box; overflow: hidden;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
}
.egolite-agent-border::before {
  content: ''; position: absolute; left: 50%; top: 50%; width: 300vmax; height: 300vmax; margin: -150vmax 0 0 -150vmax;
  background: conic-gradient(from 0deg, transparent 0deg 196deg, color-mix(in srgb, var(--egl-blue) 80%, transparent) 278deg, #8fe1ff 326deg, transparent 360deg);
  animation: egolite-orbit 2.1s linear infinite;
}
@keyframes egolite-orbit { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
.egolite-agent-glow {
  position: absolute; inset: 0;
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--egl-blue) 48%, transparent), inset 0 0 26px color-mix(in srgb, var(--egl-blue) 22%, transparent);
  animation: egolite-breathe 2.4s ease-in-out infinite;
}
.egolite-agent-scan { position: absolute; inset: 0; overflow: hidden; }
.egolite-agent-scan::after {
  content: ''; position: absolute; left: 0; right: 0; top: 0; height: 36%;
  background: linear-gradient(180deg, transparent, color-mix(in srgb, var(--egl-blue) 8%, transparent) 62%, color-mix(in srgb, #8fe1ff 15%, transparent) 96%, transparent);
  transform: translateY(-110%); animation: egolite-scan 2.8s cubic-bezier(0.35, 0.1, 0.3, 1) infinite;
}
@keyframes egolite-scan { 0% { transform: translateY(-110%); } 72%, 100% { transform: translateY(285%); } }
.egolite-agent-pill {
  position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 2;
  display: inline-flex; align-items: center; gap: 6px; height: 26px; max-width: calc(100% - 24px); padding: 0 11px 0 8px;
  box-sizing: border-box; border-radius: 999px; color: #f6f9ff; white-space: nowrap; pointer-events: none;
  background: linear-gradient(135deg, rgba(30, 62, 158, 0.94), rgba(62, 118, 246, 0.94));
  border: 0.5px solid rgba(255, 255, 255, 0.3);
  box-shadow: 0 8px 22px -8px rgba(28, 66, 190, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(8px); font: var(--dsw-font-xxxs-11, 11px/1.4 system-ui, sans-serif); font-weight: 500;
  animation: egolite-pill-in 0.26s cubic-bezier(0.2, 0.9, 0.3, 1.15);
}
@keyframes egolite-pill-in { from { opacity: 0; transform: translate(-50%, -8px) scale(0.94); } to { opacity: 1; transform: translate(-50%, 0) scale(1); } }
.egolite-agent-pill svg { flex: 0 0 auto; }
.egolite-agent-pill-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.egolite-agent-action {
  display: inline-flex; align-items: center; flex: 0 0 auto; height: 17px; padding: 0 6px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.2); font: 10px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: 0.02em;
}
.egolite-agent-dots { display: inline-flex; align-items: center; gap: 2px; flex: 0 0 auto; }
.egolite-agent-dots i { display: block; width: 3.5px; height: 3.5px; border-radius: 50%; background: #fff; opacity: 0.5; animation: egolite-dot-wave 1.1s ease-in-out infinite; }
.egolite-agent-dots i:nth-child(2) { animation-delay: 0.15s; }
.egolite-agent-dots i:nth-child(3) { animation-delay: 0.3s; }
@keyframes egolite-dot-wave { 0%, 60%, 100% { transform: translateY(0); opacity: 0.5; } 30% { transform: translateY(-3px); opacity: 1; } }

.egolite-key-input {
  position: absolute; left: 0; top: 0; width: 1px; height: 1px; padding: 0; margin: 0;
  border: 0; opacity: 0; resize: none; pointer-events: none; font-size: 16px;
}
.egolite-dialog-backdrop {
  position: absolute; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center;
  box-sizing: border-box; padding: 20px; background: rgba(0, 0, 0, 0.34); animation: egolite-frame-in 0.16s ease-out;
}
.egolite-dialog {
  display: flex; flex-direction: column; gap: 9px; box-sizing: border-box; width: min(360px, 100%);
  max-height: 100%; padding: 14px 14px 12px; overflow: auto; color: var(--egl-ink);
  background: var(--dsw-alias-bg-overlay); border: 0.5px solid var(--egl-line);
  border-radius: 12px; box-shadow: 0 10px 34px rgba(0, 0, 0, 0.22);
  font: var(--dsw-font-xxs-12, 12px/1.5 system-ui, sans-serif); animation: egolite-pop 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.1);
}
.egolite-dialog-title { margin: 0; color: var(--egl-ink); font: var(--dsw-font-xs-13, 13px/1.4 system-ui, sans-serif); font-weight: 600; }
.egolite-dialog-message { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: var(--dsw-font-xs-13, 13px/1.5 system-ui, sans-serif); font-weight: 500; }
.egolite-dialog-input {
  box-sizing: border-box; width: 100%; height: 30px; padding: 0 8px; color: var(--egl-ink);
  background: var(--egl-surface); border: 0.5px solid var(--egl-line); border-radius: 8px; font: inherit; outline: none;
}
.egolite-dialog-input:focus { border-color: var(--egl-blue); box-shadow: 0 0 0 2px color-mix(in srgb, var(--egl-blue) 20%, transparent); }
.egolite-dialog-hint { margin: 0; color: var(--egl-dim); font: var(--dsw-font-xxxs-11, 11px/1.4 system-ui, sans-serif); }
.egolite-dialog-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; margin-top: 2px; }
.egolite-dialog-button {
  display: inline-flex; align-items: center; height: 28px; padding: 0 12px; border-radius: 8px;
  border: 0.5px solid var(--egl-line); background: var(--egl-surface); color: var(--egl-ink); font: inherit; cursor: pointer;
  transition: background-color 0.15s ease, filter 0.15s ease, transform 0.1s ease;
}
.egolite-dialog-button:hover:not(:disabled) { background: var(--egl-hover); }
.egolite-dialog-button:active:not(:disabled) { transform: scale(0.97); }
.egolite-dialog-button.is-primary { border-color: var(--egl-blue); background: var(--egl-blue); color: var(--dsw-alias-bg-base); }
.egolite-dialog-button.is-primary:hover:not(:disabled) { background: var(--egl-blue); filter: brightness(1.08); }
.egolite-dialog-button:focus-visible { outline: 2px solid var(--egl-blue); outline-offset: 1px; }
.egolite-dialog-button:disabled { opacity: 0.48; cursor: default; }

/* Shortcuts popover */
.egolite-help-layer { position: absolute; inset: 0; z-index: 40; display: flex; justify-content: flex-end; align-items: flex-start; }
.egolite-help-backdrop { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.05); }
.egolite-help {
  position: relative; box-sizing: border-box; width: min(300px, calc(100% - 16px)); margin: 48px 8px 0 0;
  padding: 10px 12px 8px; background: var(--dsw-alias-bg-overlay); border: 0.5px solid var(--egl-line);
  border-radius: 12px; box-shadow: 0 14px 38px -8px rgba(0, 0, 0, 0.3);
  font: var(--dsw-font-xxs-12, 12px/1.45 system-ui, sans-serif); color: var(--egl-ink);
  animation: egolite-help-in 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.08);
}
@keyframes egolite-help-in { from { opacity: 0; transform: translateY(-6px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
.egolite-help-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.egolite-help-title { margin: 0; font: inherit; font-weight: 600; }
.egolite-help-close {
  display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0 0 2px;
  border: 0; border-radius: 6px; background: transparent; color: var(--egl-dim); font: 17px/1 system-ui, sans-serif; cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.egolite-help-close:hover { color: var(--egl-ink); background: var(--egl-hover); }
.egolite-help-close:focus-visible { outline: 1.5px solid var(--egl-blue); outline-offset: 1px; }
.egolite-help-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 0; border-top: 0.5px solid color-mix(in srgb, var(--egl-line) 70%, transparent); }
.egolite-help-head + .egolite-help-row { border-top: 0; }
.egolite-help-label { color: var(--egl-dim); }
.egolite-help-key {
  flex: 0 0 auto; padding: 1px 6px; color: var(--egl-ink); background: var(--egl-surface);
  border: 0.5px solid var(--egl-line); border-radius: 5px; white-space: nowrap;
  font: var(--dsw-font-xxxs-11, 11px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
}

/* Reduced motion: keep the agent-control boundary, drop the movement */
@media (prefers-reduced-motion: reduce) {
  .egolite-spinner { animation: none; opacity: 0.85; }
  .egolite-frame, .egolite-icon-button, .egolite-dialog-button, .egolite-retry, .egolite-tab-add, .egolite-tab-close, .egolite-tabitem, .egolite-mode-button, .egolite-modes-thumb, .egolite-address-input, .egolite-status-pill, .egolite-dot, .egolite-tab-label { transition: none; animation: none; }
  .egolite-progress::after { animation: none; left: 0; width: 100%; opacity: 0.6; }
  .egolite-agent-border::before { animation: none; background: conic-gradient(from 150deg, transparent 0deg 196deg, var(--egl-blue) 280deg, #8fe1ff 326deg, transparent 360deg); }
  .egolite-agent-glow { animation: none; opacity: 0.95; }
  .egolite-agent-scan { display: none; }
  .egolite-agent-pill { animation: none; }
  .egolite-agent-dots i, .egolite-status-pill.is-agent .egolite-dot, .egolite-dot.is-starting, .egolite-empty-mark { animation: none; opacity: 0.9; }
  .egolite-icon-button:active:not(:disabled), .egolite-tab-add:active:not(:disabled) { transform: none; }
  .egolite-dialog-backdrop, .egolite-dialog, .egolite-help, .egolite-alert { animation: none; }
}

/* Narrow panes: drop secondary labels first, never the controls */
@container (max-width: 860px) {
  .egolite-title, .egolite-quality { display: none; }
}
@container (max-width: 680px) {
  .egolite-brand-name { display: none; }
  .egolite-space-field { max-width: 172px; }
  .egolite-tabstrip { max-width: 42%; }
}
@container (max-width: 560px) {
  .egolite-space-field { max-width: 140px; min-width: 96px; }
  .egolite-tabstrip { max-width: 38%; }
  .egolite-topbar { gap: 5px; padding-left: 8px; padding-right: 6px; }
  .egolite-toolbar { gap: 3px; padding-left: 4px; padding-right: 5px; }
}
@container (max-width: 470px) {
  .egolite-status { display: none; }
  /* Keep the pill's dot centred: with no text it would otherwise stay a wide oval. */
  .egolite-status-pill { padding: 0; gap: 0; width: 22px; justify-content: center; flex: 0 0 auto; }
  .egolite-status-pill .egolite-dot { width: 8px; height: 8px; }
  .egolite-mode-button { padding: 0 6px; }
  .egolite-space-field { max-width: 108px; min-width: 80px; }
  .egolite-tabstrip { max-width: 35%; }
  .egolite-icon-button { width: 25px; }
  .egolite-topbar { gap: 4px; }
}
@container (max-width: 390px) {
  .egolite-brand { display: none; }
  .egolite-status-pill { display: none; }
  .egolite-space-icon { display: none; }
  .egolite-space-field { max-width: 76px; min-width: 66px; padding-left: 5px; }
  .egolite-mode-button { padding: 0 4px; }
  .egolite-icon-button { width: 24px; }
  .egolite-divider { display: none; }
  .egolite-topbar { gap: 4px; padding: 0 5px; }
  .egolite-actions { gap: 0; }
  .egolite-address-form { flex-basis: 68px; }
}
`;

    function createLiveClient(initialSessionId) {
      let sessionId = typeof initialSessionId === 'string' && initialSessionId.trim() ? initialSessionId.trim() : null;
      let snapshot = { stream: 'idle', phase: 'idle', streamError: null, error: null, state: null, frame: null, dialog: null, target: null, activity: null };
      const listeners = new Set();
      let controller = null;
      let retryTimer = null;
      let attempt = 0;
      let generation = 0;
      let disposed = false;
      let inputQueue = [];
      let inputTimer = null;
      let inputInFlight = false;

      const emit = (patch) => {
        snapshot = { ...snapshot, ...patch };
        for (const listener of [...listeners]) listener();
      };

      function frameFrom(message) {
        if (!message || typeof message.data !== 'string') return null;
        return { seq: message.seq, dataUrl: `data:image/jpeg;base64,${message.data}`, width: message.width, height: message.height, ts: message.ts };
      }

      function applyMessage(message) {
        if (!message || typeof message !== 'object') return;
        if (message.type === 'target') {
          emit({ target: message.target || null });
          return;
        }
        if (message.type === 'snapshot') {
          emit({
            phase: message.phase || 'idle',
            error: message.error || null,
            state: message.state || null,
            frame: frameFrom(message.frame),
            dialog: message.dialog || null,
            activity: message.activity && typeof message.activity === 'object' ? message.activity : null,
          });
          return;
        }
        if (message.type === 'activity') {
          // Who is driving the browser right now: the host broadcasts an
          // `activity` entry for each egolite tool call, restarts its
          // five-minute idle window on each new call, and sends null after
          // five minutes without one. UI-originated commands and a human
          // takeover clear it immediately in the host.
          emit({ activity: message.activity && typeof message.activity === 'object' ? message.activity : null });
          return;
        }
        if (message.type === 'status') {
          emit({
            phase: message.phase || snapshot.phase,
            error: message.error || null,
            ...(message.state !== undefined ? { state: message.state } : {}),
            ...(message.phase !== 'live' ? { dialog: null } : {}),
          });
          return;
        }
        if (message.type === 'state') {
          emit({ state: message.state || null });
          return;
        }
        if (message.type === 'frame') {
          const frame = frameFrom(message);
          if (frame) emit({ frame });
          return;
        }
        if (message.type === 'dialog') {
          emit({ dialog: message.dialog || null });
          return;
        }
      }

      function stop() {
        generation += 1;
        if (controller) { try { controller.abort(); } catch { /* ignore */ } controller = null; }
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
        if (inputTimer) { clearTimeout(inputTimer); inputTimer = null; }
        inputQueue = [];
        inputInFlight = false;
        attempt = 0;
        if (!disposed) emit({ stream: 'idle' });
      }

      function scheduleRetry(delay) {
        if (disposed || listeners.size === 0 || retryTimer) return;
        const wait = delay ?? Math.min(5000, 900 * Math.pow(1.7, Math.min(attempt, 4)));
        attempt += 1;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void connect();
        }, wait);
      }

      async function connect() {
        if (disposed || listeners.size === 0) return;
        if (controller) { try { controller.abort(); } catch { /* ignore */ } controller = null; }
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
        const mine = ++generation;
        const ctrl = new AbortController();
        controller = ctrl;
        emit({ stream: attempt > 0 ? 'reconnecting' : 'connecting', streamError: null });
        let response;
        try {
          const query = sessionId ? `?session=${encodeURIComponent(sessionId)}` : '';
          response = await fetch(apiPath('/dsh-egolite/events') + query, {
            signal: ctrl.signal,
            cache: 'no-store',
            headers: { accept: 'application/x-ndjson' },
          });
        } catch (error) {
          if (ctrl.signal.aborted || mine !== generation) return;
          emit({ stream: 'reconnecting', streamError: messageOf(error) });
          scheduleRetry();
          return;
        }
        if (mine !== generation) return;
        if (!response.ok || !response.body) {
          emit({ stream: 'reconnecting', streamError: `HTTP ${response.status}` });
          scheduleRetry(3000);
          return;
        }
        attempt = 0;
        emit({ stream: 'open', streamError: null });
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let index;
            while ((index = buffer.indexOf('\n')) >= 0) {
              const line = buffer.slice(0, index);
              buffer = buffer.slice(index + 1);
              if (!line.trim()) continue;
              let message;
              try { message = JSON.parse(line); } catch { continue; }
              if (mine !== generation) return;
              applyMessage(message);
            }
          }
        } catch (error) {
          if (ctrl.signal.aborted || mine !== generation) return;
          emit({ stream: 'reconnecting', streamError: messageOf(error) });
        }
        if (mine !== generation) return;
        if (controller === ctrl) controller = null;
        emit({ stream: 'reconnecting' });
        scheduleRetry();
      }

      async function postAction(payload) {
        const response = await fetch(apiPath('/dsh-egolite/action'), {
          method: 'POST',
          cache: 'no-store',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(sessionId && payload && payload.sessionId === undefined ? { ...payload, sessionId } : payload),
        });
        let body = null;
        try { body = await response.json(); } catch { /* ignore */ }
        if (!response.ok || body?.ok === false) {
          throw new Error(body?.error || `Request failed (HTTP ${response.status})`);
        }
        return body;
      }

      async function requestAction(action) { return await postAction({ action }); }

      /** Read the Ego task-space catalog together with this session's current target. */
      async function loadSpaces(refresh = false) {
        const query = new URLSearchParams();
        if (sessionId) query.set('session', sessionId);
        if (refresh) query.set('refresh', '1');
        const suffix = query.toString() ? `?${query.toString()}` : '';
        const response = await fetch(apiPath('/dsh-egolite/spaces') + suffix, {
          cache: 'no-store',
          headers: { accept: 'application/json' },
        });
        let body = null;
        try { body = await response.json(); } catch { /* ignore */ }
        if (!response.ok) throw new Error(body?.error || `Request failed (HTTP ${response.status})`);
        if (body?.target) emit({ target: body.target });
        return body;
      }

      /**
       * Bind this DSH session's workspace to an Ego task space ('' = default).
       * The host ends this session's event stream when the mapping changes, so
       * reconnect right away to stream the newly mapped task space.
       */
      async function setSpace(spaceName) {
        const body = await postAction({ action: 'map', spaceName: spaceName || '' });
        if (body?.target) emit({ target: body.target });
        if (!disposed) {
          emit({ phase: 'idle', error: null, state: null, frame: null, dialog: null });
          if (listeners.size > 0) void connect();
        }
        return body;
      }

      async function reloadPage() { return await requestAction('reload'); }

      async function command(name, args = {}) {
        const body = await postAction({ action: 'command', command: name, args });
        return body?.result;
      }

      async function flushInput() {
        inputTimer = null;
        if (inputInFlight || inputQueue.length === 0 || disposed) return;
        if (snapshot.stream !== 'open' || snapshot.phase !== 'live') {
          inputQueue = [];
          return;
        }
        const batch = inputQueue.splice(0, 128);
        inputInFlight = true;
        try {
          await postAction({ action: 'input', events: batch });
        } catch { /* A dropped input batch must not break the live stream. */ }
        finally {
          inputInFlight = false;
          if (!disposed && inputQueue.length > 0) {
            inputTimer = setTimeout(flushInput, 0);
          }
        }
      }

      function sendInput(events) {
        if (disposed || !Array.isArray(events) || events.length === 0) return;
        if (snapshot.stream !== 'open' || snapshot.phase !== 'live') return;
        for (const event of events) {
          if (!event || typeof event !== 'object') continue;
          // Consecutive mouse moves add no information beyond the latest
          // pointer position before the next real event.
          if (event.kind === 'mouseMove') {
            const last = inputQueue[inputQueue.length - 1];
            if (last && last.kind === 'mouseMove') {
              inputQueue[inputQueue.length - 1] = event;
              continue;
            }
          }
          inputQueue.push(event);
        }
        if (inputQueue.length > 400) inputQueue.splice(0, inputQueue.length - 400);
        if (inputTimer === null && !inputInFlight) {
          inputTimer = setTimeout(flushInput, 12);
        }
      }

      async function reconnect() {
        attempt = 0;
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
        // Tell the host to rebuild its worker; it also ends this stream.
        try { await requestAction('reconnect'); } catch { /* the stream reconnect below is the real retry */ }
        if (disposed || listeners.size === 0) return;
        // connect() owns the long-lived NDJSON reader and only settles when the
        // stream ends; start it without awaiting so the button's busy state
        // clears as soon as the host reports the rebuilt worker is ready.
        void connect();
      }

      function subscribe(listener) {
        listeners.add(listener);
        if (listeners.size === 1) void connect();
        return () => {
          listeners.delete(listener);
          if (listeners.size === 0) stop();
        };
      }

      function getSnapshot() { return snapshot; }

      function dispose() {
        disposed = true;
        stop();
        listeners.clear();
      }

      return { subscribe, getSnapshot, reloadPage, reconnect, command, sendInput, loadSpaces, setSpace, dispose };
    }

    function deriveStatus(snap) {
      if (snap.stream !== 'open') {
        if (snap.stream === 'idle') return 'idle';
        return snap.stream === 'connecting' ? 'connecting' : 'reconnecting';
      }
      if (snap.phase === 'live') return 'live';
      if (snap.phase === 'error') return 'error';
      return 'starting';
    }

    const MODE_KEY = 'dsh-egolite.mode.v1';
    function initialMode() {
      try {
        return window.localStorage.getItem(MODE_KEY) === 'mirror' ? 'mirror' : 'embed';
      } catch {
        return 'embed';
      }
    }
    function persistMode(mode) {
      try { window.localStorage.setItem(MODE_KEY, mode); } catch { /* view preference only */ }
    }

    const FX_KEY = 'dsh-egolite.agentFx.v1';
    function initialFx() {
      try {
        return window.localStorage.getItem(FX_KEY) !== 'off';
      } catch {
        return true;
      }
    }
    function persistFx(enabled) {
      try { window.localStorage.setItem(FX_KEY, enabled ? 'on' : 'off'); } catch { /* view preference only */ }
    }

    function AgentIcon() {
      return h('svg', { width: 17, height: 17, viewBox: '0 0 18 18', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M9 1.8 10.7 6.7 15.6 8.4 10.7 10.1 9 15 7.3 10.1 2.4 8.4 7.3 6.7 9 1.8Z', fill: 'currentColor', opacity: 0.95 }),
        h('circle', { cx: 14.4, cy: 3.4, r: 1.05, fill: 'currentColor', opacity: 0.7 }));
    }

    function FxIcon(props) {
      return props.off
        ? h('svg', { width: 17, height: 17, viewBox: '0 0 18 18', fill: 'none', 'aria-hidden': true },
          h('path', { d: 'M2.2 2.2 15.8 15.8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
          h('path', { d: 'M7.1 3 8.2 6l1.4 3 3 1.4-2 0.9m-2.3 0.7-1.4 3.1-1.5-3.9L2.6 9.3l3-1.4', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.8 }),
          h('path', { d: 'M14.4 1.8v2.6M13.1 3.1h2.6', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', opacity: 0.8 }))
        : h('svg', { width: 17, height: 17, viewBox: '0 0 18 18', fill: 'none', 'aria-hidden': true },
          h('path', { d: 'M8 1.5 9.6 6.2 14.3 7.8 9.6 9.4 8 14.1 6.4 9.4 1.7 7.8 6.4 6.2 8 1.5Z', fill: 'currentColor' }),
          h('path', { d: 'M14.3 10.6 15 12.6 17 13.3 15 14 14.3 16 13.6 14 11.6 13.3 13.6 12.6 14.3 10.6Z', fill: 'currentColor', opacity: 0.72 }));
    }

    function SpaceIcon() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 1.3, y: 2.1, width: 11.4, height: 9.8, rx: 2.4, stroke: 'currentColor', strokeWidth: 1.25 }),
        h('path', { d: 'M1.6 5.3h10.8', stroke: 'currentColor', strokeWidth: 1.15 }),
        h('circle', { cx: 3.8, cy: 3.7, r: 0.55, fill: 'currentColor' }),
        h('circle', { cx: 5.6, cy: 3.7, r: 0.55, fill: 'currentColor' }));
    }

    function BackIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M9.7 3.2 4.9 8l4.8 4.8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }

    function ForwardIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M6.3 3.2 11.1 8l-4.8 4.8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }

    function GoIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M3.2 8h8.6M8.2 3.8 12.5 8l-4.3 4.2', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }

    function eventModifiers(event) {
      return (event.altKey ? 1 : 0) | (event.ctrlKey ? 2 : 0) | (event.metaKey ? 4 : 0) | (event.shiftKey ? 8 : 0);
    }

    function eventButtons(event) {
      return Number(event.buttons) & 7;
    }

    function pointerButtonName(button) {
      if (button === 1) return 'middle';
      if (button === 2) return 'right';
      if (button === 3) return 'back';
      if (button === 4) return 'forward';
      return 'left';
    }

    function normalizeAddress(input) {
      const value = String(input || '').trim();
      if (!value) return '';
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return value;
      if (/^localhost(:\d+)?(\/.*)?$/i.test(value) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(value)) {
        return `http://${value}`;
      }
      return `https://${value}`;
    }

    function tabOrder(a, b) {
      const left = /^p(\d+)$/.exec(a.label || '');
      const right = /^p(\d+)$/.exec(b.label || '');
      if (left && right) return Number(left[1]) - Number(right[1]);
      return String(a.label || '').localeCompare(String(b.label || ''));
    }

    function EgoPanel(props) {
      const { live, translate } = props;
      const t = props.t || translate || ((key) => en[key] ?? key);
      const snap = useSyncExternalStore(live.subscribe, live.getSnapshot, live.getSnapshot);
      const [busy, setBusy] = useState(null);
      const [actionError, setActionError] = useState(null);
      const [readonlyHint, setReadonlyHint] = useState(false);
      const [mode, setMode] = useState(initialMode);
      const [addressDraft, setAddressDraft] = useState('');
      const [addressEditing, setAddressEditing] = useState(false);
      const [dialogInput, setDialogInput] = useState('');
      const [helpOpen, setHelpOpen] = useState(false);
      const [framePx, setFramePx] = useState(null);
      const [spaces, setSpaces] = useState({ loading: true, items: null, error: null, bindings: [] });
      const [spacePending, setSpacePending] = useState(null);
      const [spaceBusy, setSpaceBusy] = useState(false);
      const [spaceError, setSpaceError] = useState(null);
      const [fxEnabled, setFxEnabled] = useState(initialFx);
      const mountedRef = useRef(true);
      const hintTimer = useRef(null);
      const bodyRef = useRef(null);
      const keyInputRef = useRef(null);
      const addressInputRef = useRef(null);
      const dialogInputRef = useRef(null);
      const dialogAcceptRef = useRef(null);
      const helpCloseRef = useRef(null);
      const dragRef = useRef(null);
      const lastClickRef = useRef(null);
      const frameRef = useRef(null);
      const infoRef = useRef(null);
      const dialogRef = useRef(null);
      const interactiveRef = useRef(false);
      const rootRef = useRef(null);
      const dialogTitleId = useId();
      const dialogDescId = useId();
      const spaceSelectId = useId();

      useEffect(() => () => {
        mountedRef.current = false;
        if (hintTimer.current) clearTimeout(hintTimer.current);
      }, []);
      useEffect(() => {
        if (!actionError) return undefined;
        const timer = setTimeout(() => { if (mountedRef.current) setActionError(null); }, 6000);
        return () => clearTimeout(timer);
      }, [actionError]);
      useEffect(() => {
        let cancelled = false;
        live.loadSpaces(false).then((body) => {
          if (cancelled || !mountedRef.current) return;
          setSpaces({
            loading: false,
            items: Array.isArray(body?.spaces) ? body.spaces : null,
            error: body?.error || null,
            bindings: Array.isArray(body?.bindings) ? body.bindings : [],
          });
        }).catch((error) => {
          if (cancelled || !mountedRef.current) return;
          setSpaces({ loading: false, items: null, error: messageOf(error), bindings: [] });
        });
        return () => { cancelled = true; };
      }, [live]);

      const status = deriveStatus(snap);
      const info = snap.state?.info || null;
      const tabs = [...(snap.state?.tabs || [])].sort(tabOrder);
      const title = info?.title || '';
      const url = info?.url || '';
      const selected = snap.state?.selected || '';
      const history = snap.state?.history || { canGoBack: false, canGoForward: false };
      const dialog = snap.dialog || null;
      const embed = mode === 'embed';
      const errorMessage = messageOf(snap.error) || snap.streamError || '';
      const hasFrame = !!snap.frame?.dataUrl;
      const streamFailed = !hasFrame && !!snap.streamError && snap.phase !== 'live'
        && (status === 'connecting' || status === 'reconnecting');
      const showError = status === 'error' || streamFailed;
      const isNewTab = status === 'live' && !!url
        && (/^chrome:\/\/(new-tab-page|newtab)/i.test(url) || url === 'about:blank');
      const busyNavigation = busy === 'navigate' || busy === 'history' || busy === 'tab';
      const busyLabel = busy === 'navigate' ? t('loading.navigate')
        : busy === 'history' ? t('loading.history')
          : busy === 'tab' ? t('loading.tab') : '';
      const stageBusy = status !== 'live' || busyNavigation;
      const addressDirty = addressEditing || addressDraft.trim() !== url;
      const frameIsHD = !!framePx && framePx.w >= 1600;
      const qualityLabel = framePx ? `${frameIsHD ? 'HD' : 'SD'} ${framePx.w}×${framePx.h}` : null;
      const qualityTitle = framePx ? fill(t('quality.tip'), { w: framePx.w, h: framePx.h }) : '';

      frameRef.current = snap.frame;
      infoRef.current = info;
      dialogRef.current = dialog;
      interactiveRef.current = embed && status === 'live' && hasFrame && !dialog && !showError;

      useEffect(() => {
        persistMode(mode);
        setReadonlyHint(false);
        setHelpOpen(false);
        if (mode === 'mirror') {
          setAddressEditing(false);
          try { keyInputRef.current?.blur(); } catch { /* ignore */ }
        }
      }, [mode]);

      useEffect(() => {
        persistFx(fxEnabled);
      }, [fxEnabled]);

      useEffect(() => {
        if (!addressEditing) setAddressDraft(url);
      }, [url, addressEditing]);

      useEffect(() => {
        if (!helpOpen) return undefined;
        const timer = setTimeout(() => {
          try { helpCloseRef.current?.focus(); } catch { /* ignore */ }
        }, 0);
        return () => clearTimeout(timer);
      }, [helpOpen]);

      useEffect(() => {
        if (!dialog) return undefined;
        setHelpOpen(false);
        setDialogInput(dialog.defaultPrompt || '');
        try {
          if (document.activeElement === keyInputRef.current) keyInputRef.current.blur();
        } catch { /* ignore */ }
        const timer = setTimeout(() => {
          if (dialog.type === 'prompt' && dialogInputRef.current) dialogInputRef.current.focus();
          else if (dialogAcceptRef.current) dialogAcceptRef.current.focus();
        }, 0);
        return () => clearTimeout(timer);
      }, [dialog?.type, dialog?.message, dialog?.defaultPrompt]);

      // Map a point from the window (CSS pixels) to the remote page's viewport
      // coordinates. The image uses object-fit: contain with object-position:
      // center top, so the rendered picture's origin is the stage's top center.
      const mapPoint = (clientX, clientY, clamp) => {
        const frame = frameRef.current;
        const element = bodyRef.current;
        const viewInfo = infoRef.current;
        const fw = Number(frame?.width || viewInfo?.w || 0);
        const fh = Number(frame?.height || viewInfo?.h || 0);
        const rect = element?.getBoundingClientRect?.();
        if (!rect || !Number.isFinite(fw) || fw <= 0 || !Number.isFinite(fh) || fh <= 0 || rect.width <= 0 || rect.height <= 0) return null;
        const scale = Math.min(rect.width / fw, rect.height / fh);
        const offX = rect.left + (rect.width - fw * scale) / 2;
        const offY = rect.top;
        let x = (clientX - offX) / scale;
        let y = (clientY - offY) / scale;
        if (clamp) {
          x = Math.max(0, Math.min(fw, x));
          y = Math.max(0, Math.min(fh, y));
        } else if (x < 0 || y < 0 || x > fw || y > fh) {
          return null;
        }
        return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
      };

      useEffect(() => {
        const element = bodyRef.current;
        if (!element || mode !== 'embed' || !hasFrame || showError) return undefined;
        const onWheel = (event) => {
          if (!interactiveRef.current) return;
          const point = mapPoint(event.clientX, event.clientY, false);
          if (!point) return;
          event.preventDefault();
          live.sendInput([{
            kind: 'wheel', x: point.x, y: point.y,
            deltaX: event.deltaX, deltaY: event.deltaY, modifiers: eventModifiers(event),
          }]);
        };
        element.addEventListener('wheel', onWheel, { passive: false });
        return () => element.removeEventListener('wheel', onWheel);
      }, [live, mode, hasFrame, showError]);

      const showReadonlyHint = () => {
        if (!mountedRef.current) return;
        setReadonlyHint(true);
        if (hintTimer.current) clearTimeout(hintTimer.current);
        hintTimer.current = setTimeout(() => {
          if (mountedRef.current) setReadonlyHint(false);
        }, 2800);
      };

      const changeMode = (next) => {
        if (next === mode) return;
        if (next === 'mirror') {
          setAddressEditing(false);
          try { keyInputRef.current?.blur(); } catch { /* ignore */ }
        }
        setMode(next);
        setReadonlyHint(false);
        setActionError(null);
      };

      const reload = async () => {
        if (busy) return;
        setBusy('reload');
        setActionError(null);
        try {
          await live.reloadPage();
        } catch (error) {
          if (mountedRef.current) setActionError(`${t('error.reloadFailed')}: ${messageOf(error)}`);
        } finally {
          if (mountedRef.current) setBusy(null);
        }
      };

      const reconnect = async () => {
        if (busy) return;
        setBusy('reconnect');
        setActionError(null);
        try {
          await live.reconnect();
        } catch (error) {
          if (mountedRef.current) setActionError(`${t('error.reconnectFailed')}: ${messageOf(error)}`);
        } finally {
          if (mountedRef.current) setBusy(null);
        }
      };

      const changeSpace = async (value) => {
        if (spaceBusy || !target) return;
        const next = value && value !== defaultSpace ? value : '';
        if (next === (spaceMapped || '')) {
          setSpacePending(null);
          return;
        }
        setSpacePending(value);
        setSpaceBusy(true);
        setSpaceError(null);
        try {
          const body = await live.setSpace(next);
          if (!mountedRef.current) return;
          if (Array.isArray(body?.bindings)) {
            setSpaces((previous) => ({ ...previous, bindings: body.bindings }));
          }
          setAddressEditing(false);
          try { keyInputRef.current?.blur(); } catch { /* ignore */ }
        } catch (error) {
          if (mountedRef.current) setSpaceError(`${t('space.error')}: ${messageOf(error)}`);
        } finally {
          if (mountedRef.current) {
            setSpacePending(null);
            setSpaceBusy(false);
          }
        }
      };

      const refreshSpaces = async () => {
        if (spaces.loading || spaceBusy) return;
        setSpaces((previous) => ({ ...previous, loading: true }));
        setSpaceError(null);
        try {
          const body = await live.loadSpaces(true);
          if (!mountedRef.current) return;
          setSpaces({
            loading: false,
            items: Array.isArray(body?.spaces) ? body.spaces : null,
            error: body?.error || null,
            bindings: Array.isArray(body?.bindings) ? body.bindings : [],
          });
        } catch (error) {
          if (mountedRef.current) setSpaces((previous) => ({ ...previous, loading: false, error: messageOf(error) }));
        }
      };

      const focusAddress = () => {
        setAddressEditing(true);
        setAddressDraft(url);
        setTimeout(() => {
          try {
            addressInputRef.current?.focus();
            addressInputRef.current?.select?.();
          } catch { /* ignore */ }
        }, 0);
      };

      const focusPage = () => {
        setTimeout(() => {
          try { keyInputRef.current?.focus({ preventScroll: true }); } catch { /* ignore */ }
        }, 0);
      };

      const captureFrameSize = (event) => {
        const w = event.currentTarget?.naturalWidth || 0;
        const h = event.currentTarget?.naturalHeight || 0;
        if (!w || !h) return;
        setFramePx((previous) => (previous && previous.w === w && previous.h === h ? previous : { w, h }));
      };

      const closeHelp = () => {
        setHelpOpen(false);
        if (embed) focusPage();
      };

      const submitAddress = async (event) => {
        if (event) event.preventDefault();
        if (busy) return;
        const target = normalizeAddress(addressDraft);
        if (!target) return;
        setBusy('navigate');
        setActionError(null);
        try {
          await live.command('navigate', { url: target });
          if (mountedRef.current) {
            setAddressEditing(false);
            try { addressInputRef.current?.blur(); } catch { /* ignore */ }
            focusPage();
          }
        } catch (error) {
          if (mountedRef.current) setActionError(`${t('error.navigateFailed')}: ${messageOf(error)}`);
        } finally {
          if (mountedRef.current) setBusy(null);
        }
      };

      const goHistory = async (direction) => {
        if (busy) return;
        setBusy('history');
        setActionError(null);
        setAddressEditing(false);
        try {
          await live.command(direction < 0 ? 'back' : 'forward', {});
          if (mountedRef.current) focusPage();
        } catch (error) {
          if (mountedRef.current) setActionError(`${t('error.navigateFailed')}: ${messageOf(error)}`);
        } finally {
          if (mountedRef.current) setBusy(null);
        }
      };

      const selectTab = async (label) => {
        if (busy || label === selected) return;
        setBusy('tab');
        setActionError(null);
        setAddressEditing(false);
        try {
          await live.command('select_tab', { label });
          if (mountedRef.current) focusPage();
        } catch (error) {
          if (mountedRef.current) setActionError(`${t('error.tabFailed')}: ${messageOf(error)}`);
        } finally {
          if (mountedRef.current) setBusy(null);
        }
      };

      const newTab = async () => {
        if (busy) return;
        setBusy('tab');
        setActionError(null);
        let ok = false;
        try {
          await live.command('new_tab', {});
          ok = true;
        } catch (error) {
          if (mountedRef.current) setActionError(`${t('error.tabFailed')}: ${messageOf(error)}`);
        } finally {
          if (mountedRef.current) setBusy(null);
        }
        if (ok && mountedRef.current) {
          setAddressEditing(true);
          setAddressDraft('');
          setTimeout(() => {
            try { addressInputRef.current?.focus(); } catch { /* ignore */ }
          }, 50);
        }
      };

      const closeTab = async (label) => {
        if (busy || tabs.length <= 1) return;
        setBusy('tab');
        setActionError(null);
        try {
          await live.command('close_tab', { label: label || selected });
          if (mountedRef.current) {
            setAddressEditing(false);
            focusPage();
          }
        } catch (error) {
          if (mountedRef.current) setActionError(`${t('error.tabFailed')}: ${messageOf(error)}`);
        } finally {
          if (mountedRef.current) setBusy(null);
        }
      };

      const answerDialog = async (accept) => {
        if (busy) return;
        setBusy('dialog');
        setActionError(null);
        let ok = false;
        try {
          if (accept) {
            await live.command('accept_dialog', dialog && dialog.type === 'prompt' ? { promptText: dialogInput } : {});
          } else {
            await live.command('dismiss_dialog', {});
          }
          ok = true;
        } catch (error) {
          if (mountedRef.current) setActionError(`${t('error.dialogFailed')}: ${messageOf(error)}`);
        } finally {
          if (mountedRef.current) setBusy(null);
        }
        if (ok && mountedRef.current && embed) focusPage();
      };

      const onPointerDown = (event) => {
        if (!interactiveRef.current) return;
        if (event.pointerType === 'mouse' && event.button > 2) return;
        const point = mapPoint(event.clientX, event.clientY, false);
        if (!point) return;
        event.preventDefault();
        try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* ignore */ }
        try { keyInputRef.current?.focus({ preventScroll: true }); } catch { /* ignore */ }
        const now = performance.now();
        const previous = lastClickRef.current;
        let clickCount = 1;
        if (previous && now - previous.time < 450
          && Math.abs(point.x - previous.x) < 6 && Math.abs(point.y - previous.y) < 6
          && previous.button === event.button) {
          clickCount = Math.min(3, previous.count + 1);
        }
        lastClickRef.current = { time: now, x: point.x, y: point.y, button: event.button, count: clickCount };
        dragRef.current = { pointerId: event.pointerId, button: event.button, clickCount };
        live.sendInput([{
          kind: 'mouseDown', x: point.x, y: point.y,
          button: pointerButtonName(event.button), buttons: eventButtons(event),
          clickCount, modifiers: eventModifiers(event),
        }]);
      };

      const onPointerMove = (event) => {
        if (!interactiveRef.current) return;
        const drag = dragRef.current;
        if (drag && drag.pointerId !== event.pointerId) return;
        const point = mapPoint(event.clientX, event.clientY, !!drag);
        if (!point) return;
        live.sendInput([{
          kind: 'mouseMove', x: point.x, y: point.y,
          buttons: eventButtons(event), modifiers: eventModifiers(event),
        }]);
      };

      const finishPointer = (event, cancelled) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        dragRef.current = null;
        try { event.currentTarget.releasePointerCapture?.(event.pointerId); } catch { /* ignore */ }
        if (!interactiveRef.current) return;
        const point = mapPoint(event.clientX, event.clientY, true);
        if (!point) return;
        event.preventDefault();
        live.sendInput([{
          kind: 'mouseUp', x: point.x, y: point.y,
          button: pointerButtonName(drag.button),
          buttons: cancelled ? 0 : eventButtons(event),
          clickCount: drag.clickCount, modifiers: eventModifiers(event),
        }]);
      };

      const shortcutOf = (event) => {
        const key = String(event.key || '').toLowerCase();
        if ((event.ctrlKey || event.metaKey) && !event.altKey) {
          if (key === 'l') return 'address';
          if (key === 't') return 'newTab';
          if (key === 'w') return 'closeTab';
          if (key === 'r') return 'reload';
          if (key === 'v') return 'paste';
        }
        if (event.key === 'F5') return 'reload';
        if (event.altKey && event.key === 'ArrowLeft') return 'back';
        if (event.altKey && event.key === 'ArrowRight') return 'forward';
        return null;
      };

      const runShortcut = (shortcut) => {
        if (shortcut === 'address') focusAddress();
        else if (shortcut === 'newTab') void newTab();
        else if (shortcut === 'closeTab') void closeTab(selected);
        else if (shortcut === 'reload') void reload();
        else if (shortcut === 'back') void goHistory(-1);
        else if (shortcut === 'forward') void goHistory(1);
      };

      const onKeyDown = (event) => {
        if (!interactiveRef.current) return;
        if (event.isComposing || event.keyCode === 229) return;
        const shortcut = shortcutOf(event);
        // Ctrl/Cmd+V is deliberately not forwarded as a key: the textarea's
        // native paste event hands us the clipboard text for insertText.
        if (shortcut === 'paste') return;
        if (shortcut) {
          event.preventDefault();
          event.stopPropagation();
          runShortcut(shortcut);
          return;
        }
        const printable = typeof event.key === 'string' && event.key.length === 1
          && !event.ctrlKey && !event.metaKey && !event.altKey;
        const text = printable ? event.key
          : (event.key === 'Enter' && !event.ctrlKey && !event.metaKey ? '\r' : undefined);
        event.preventDefault();
        event.stopPropagation();
        live.sendInput([{
          kind: 'keyDown', key: event.key, code: event.code, keyCode: event.keyCode,
          location: event.location, modifiers: eventModifiers(event),
          text, unmodifiedText: text, autoRepeat: event.repeat,
        }]);
      };

      const onKeyUp = (event) => {
        if (!interactiveRef.current) return;
        if (event.isComposing || event.keyCode === 229) return;
        if (shortcutOf(event)) return;
        event.preventDefault();
        event.stopPropagation();
        live.sendInput([{
          kind: 'keyUp', key: event.key, code: event.code, keyCode: event.keyCode,
          location: event.location, modifiers: eventModifiers(event),
        }]);
      };

      const onCompositionEnd = (event) => {
        const text = event.data || '';
        event.currentTarget.value = '';
        if (interactiveRef.current && text) live.sendInput([{ kind: 'insertText', text }]);
      };

      const onPaste = (event) => {
        if (!interactiveRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        const text = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
        if (text) live.sendInput([{ kind: 'insertText', text }]);
      };

      // Browser shortcuts are panel-scoped: they work while focus is on any
      // non-text control in the pane (e.g. a tab or the mode switch) too.
      const onRootKeyDown = (event) => {
        if (event.defaultPrevented || mode !== 'embed' || dialog || helpOpen) return;
        const target = event.target;
        if (target && typeof target.closest === 'function'
          && (target.closest('.egolite-key-input')
            || target.closest('.egolite-address-input')
            || target.closest('.egolite-dialog'))) return;
        const shortcut = shortcutOf(event);
        if (!shortcut || shortcut === 'paste') return;
        event.preventDefault();
        event.stopPropagation();
        runShortcut(shortcut);
      };

      const renderDialog = () => {
        if (!dialog) return null;
        const answerable = embed && busy === null;
        return h('div', { className: 'egolite-dialog-backdrop' },
          h('div', {
            className: 'egolite-dialog', role: 'dialog', 'aria-modal': 'true',
            'aria-labelledby': dialogTitleId,
            'aria-describedby': dialogDescId,
            onKeyDown: (event) => {
              if (event.key === 'Tab') {
                const focusables = Array.from(event.currentTarget.querySelectorAll(
                  'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])',
                ));
                if (focusables.length > 0) {
                  const first = focusables[0];
                  const last = focusables[focusables.length - 1];
                  const active = document.activeElement;
                  if (event.shiftKey && (active === first || !event.currentTarget.contains(active))) {
                    event.preventDefault();
                    last.focus();
                    return;
                  }
                  if (!event.shiftKey && active === last) {
                    event.preventDefault();
                    first.focus();
                    return;
                  }
                }
              }
              if (event.defaultPrevented) return;
              if (event.key === 'Escape' && answerable) {
                event.preventDefault();
                void answerDialog(false);
              }
            },
          },
            h('h2', { className: 'egolite-dialog-title', id: dialogTitleId }, t('dialog.title')),
            h('p', { className: 'egolite-dialog-message', id: dialogDescId }, dialog.message || t('dialog.aria')),
            dialog.type === 'prompt' ? h('input', {
              ref: dialogInputRef,
              className: 'egolite-dialog-input',
              value: dialogInput,
              disabled: busy !== null || !embed,
              'aria-label': t('dialog.aria'),
              onChange: (event) => setDialogInput(event.currentTarget.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (answerable) void answerDialog(true);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  if (answerable) void answerDialog(false);
                }
              },
            }) : null,
            !embed ? h('p', { className: 'egolite-dialog-hint' }, t('dialog.blocked')) : null,
            h('div', { className: 'egolite-dialog-actions' },
              dialog.type !== 'alert' ? h('button', {
                type: 'button', className: 'egolite-dialog-button', disabled: !answerable,
                onClick: () => { void answerDialog(false); },
              }, t('dialog.cancel')) : null,
              h('button', {
                ref: dialogAcceptRef, type: 'button', className: 'egolite-dialog-button is-primary',
                disabled: !answerable, onClick: () => { void answerDialog(true); },
              }, t('dialog.accept')))));
      };

      const statusTone = status === 'live' ? 'is-live' : status === 'error' ? 'is-error' : 'is-starting';
      const statusLabel = t(`status.${status}`);
      const titleText = title || t('tabTitle');
      const target = snap.target || null;
      const defaultSpace = target?.defaultSpace || '';
      const effectiveSpace = target?.effective || snap.state?.spaceName || '';
      const spaceMapped = target?.mapped || '';
      const spaceOptions = [];
      const seenSpaces = new Set(defaultSpace ? [defaultSpace] : []);
      for (const space of spaces.items || []) {
        const name = typeof space?.name === 'string' ? space.name : '';
        if (!name || seenSpaces.has(name)) continue;
        seenSpaces.add(name);
        const agentOwned = space.ownership === 'agent';
        const ownership = agentOwned ? '' : ` · ${t(space.ownership === 'user' ? 'space.ownership.user' : 'space.ownership.other')}`;
        spaceOptions.push(h('option', {
          key: `egolite-space:${space.id ?? name}:${name}`, value: name, disabled: !agentOwned,
        }, `${name}${ownership}`));
      }
      if (spaceMapped && !seenSpaces.has(spaceMapped)) {
        seenSpaces.add(spaceMapped);
        spaceOptions.push(h('option', { key: `egolite-space-extra:${spaceMapped}`, value: spaceMapped }, `${spaceMapped} · ${t('space.missing')}`));
      }
      if (spacePending && !seenSpaces.has(spacePending)) {
        spaceOptions.push(h('option', { key: `egolite-space-pending:${spacePending}`, value: spacePending }, spacePending));
      }
      const spaceValue = spacePending !== null ? spacePending
        : (spaceMapped && spaceMapped !== defaultSpace ? spaceMapped : '');

      // Agent-in-control effect. `activity` is pushed by the host for egolite
      // tool calls only (never for clicks in this panel), and the user can
      // switch the visual effect off at any time with the sparkle toggle.
      const activity = snap.activity && typeof snap.activity === 'object' ? snap.activity : null;
      const agentActive = !!activity && fxEnabled;
      const agentAction = activity && typeof activity.action === 'string' ? activity.action : '';
      const fxTitle = fxEnabled ? t('agent.fx.hide') : t('agent.fx.show');
      const renderAgentFx = () => {
        if (!agentActive) return null;
        return h('div', { className: 'egolite-agent-fx' },
          h('div', { className: 'egolite-agent-border', 'aria-hidden': true }),
          h('div', { className: 'egolite-agent-glow', 'aria-hidden': true }),
          h('div', { className: 'egolite-agent-scan', 'aria-hidden': true }),
          h('div', { className: 'egolite-agent-pill', role: 'status' },
            h(AgentIcon),
            h('span', { className: 'egolite-agent-pill-label' }, t('agent.controlling')),
            agentAction ? h('span', { className: 'egolite-agent-action' }, agentAction) : null,
            h('span', { className: 'egolite-agent-dots', 'aria-hidden': true },
              h('i', { key: 'a' }), h('i', { key: 'b' }), h('i', { key: 'c' }))));
      };
      const alertDot = () => h('span', { className: 'egolite-alert-dot', 'aria-hidden': true });

      let body;
      if (showError) {
        body = h('div', { className: 'egolite-empty', role: 'alert' },
          h('div', { className: 'egolite-empty-mark' }, h(EgoMark, { size: 24 })),
          h('p', { className: 'egolite-empty-title' }, t('error.title')),
          h('p', { className: 'egolite-empty-text' }, t('error.body')),
          errorMessage ? h('details', { style: { width: '100%' } },
            h('summary', { style: { cursor: 'pointer', color: 'var(--dsw-alias-label-secondary)', fontSize: '11px', textAlign: 'left' } }, t('error.detail')),
            h('pre', { className: 'egolite-error-detail' }, errorMessage)) : null,
          h('button', { type: 'button', className: 'egolite-retry', disabled: busy !== null, onClick: reconnect },
            h(ReconnectIcon), busy === 'reconnect' ? t('status.reconnecting') : t('error.retry')));
      } else if (hasFrame) {
        if (embed) {
          body = h('div', {
            ref: bodyRef,
            className: `egolite-body is-embed${status !== 'live' ? ' is-stale' : ''}`,
            role: 'group',
            'aria-label': t('frame.aria'),
            'aria-busy': stageBusy,
            onPointerDown,
            onPointerMove,
            onPointerUp: (event) => finishPointer(event, false),
            onPointerCancel: (event) => finishPointer(event, true),
            onContextMenu: (event) => { if (interactiveRef.current) event.preventDefault(); },
            onDragStart: (event) => event.preventDefault(),
          },
            busyNavigation ? h('div', { className: 'egolite-progress', 'aria-hidden': true }) : null,
            h('img', {
              className: 'egolite-frame', src: snap.frame.dataUrl, alt: t('frame.alt'),
              onLoad: captureFrameSize,
              draggable: false, onDragStart: (event) => event.preventDefault(),
            }),
            h('textarea', {
              ref: keyInputRef, className: 'egolite-key-input', tabIndex: 0,
              'aria-label': t('keyboard.label'), autoComplete: 'off', autoCorrect: 'off',
              autoCapitalize: 'off', spellCheck: false,
              onKeyDown, onKeyUp, onCompositionEnd, onPaste,
            }),
            stageBusy ? h('div', { className: 'egolite-overlay', role: 'status' },
              h('span', { className: 'egolite-spinner', style: { width: '11px', height: '11px', borderWidth: '1.5px' } }),
              status !== 'live' ? t('frame.stale') : busyLabel) : null,
            renderAgentFx(),
            renderDialog());
        } else {
          body = h('div', {
            className: `egolite-body${status !== 'live' ? ' is-stale' : ''}`,
            tabIndex: 0,
            role: 'group',
            'aria-label': t('readonly.tooltip'),
            'aria-busy': stageBusy,
            onClick: showReadonlyHint,
            onFocus: showReadonlyHint,
            onKeyDown: (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                showReadonlyHint();
              }
            },
          },
            h('img', {
              className: 'egolite-frame', src: snap.frame.dataUrl, alt: t('frame.alt'),
              onLoad: captureFrameSize,
              draggable: false, onDragStart: (event) => event.preventDefault(),
            }),
            status !== 'live' ? h('div', { className: 'egolite-overlay', role: 'status' },
              h('span', { className: 'egolite-spinner', style: { width: '11px', height: '11px', borderWidth: '1.5px' } }),
              t('frame.stale')) : null,
            renderAgentFx(),
            renderDialog());
        }
      } else {
        body = h('div', { className: 'egolite-body', 'aria-busy': stageBusy },
          h('div', { className: 'egolite-empty' },
            h('div', { className: 'egolite-empty-mark' }, h(EgoMark, { size: 24 })),
            h('div', { className: 'egolite-spinner', 'aria-hidden': true }),
            h('p', { className: 'egolite-empty-title' }, t('loading.title'))),
          renderAgentFx());
      }

      return h('div', { ref: rootRef, className: 'egolite-root', onKeyDown: onRootKeyDown },
        h('style', null, CSS),
        h('div', { className: 'egolite-chrome' },
          // ── Row 1 · identity, state, view mode, task space, page actions ──
          h('div', { className: 'egolite-topbar' },
            h('span', { className: 'egolite-brand' },
              h(EgoMark, { size: 17 }),
              h('span', { className: 'egolite-brand-name' }, t('tabTitle'))),
            h('span', {
              className: `egolite-status-pill${agentActive ? ' is-agent' : ''}`,
              title: agentActive && agentAction ? `${t('agent.controlling')} · ${agentAction}` : statusLabel,
            },
              h('span', { className: `egolite-dot ${agentActive ? '' : statusTone}`, 'aria-hidden': true }),
              h('span', { className: 'egolite-status', role: 'status', 'aria-live': 'polite' },
                agentActive ? t('agent.controlling') : statusLabel)),
            h('span', { className: 'egolite-spacer' }),
            h('span', { className: 'egolite-title', title: titleText }, titleText),
            qualityLabel ? h('span', {
              className: `egolite-quality${frameIsHD ? ' is-hd' : ''}`,
              title: qualityTitle,
            }, qualityLabel) : null,
            h('div', { className: 'egolite-modes', role: 'group', 'aria-label': t('mode.aria'), 'data-mode': mode },
              h('span', { className: 'egolite-modes-thumb', 'aria-hidden': true }),
              h('button', {
                type: 'button', className: `egolite-mode-button${embed ? ' is-active' : ''}`,
                'aria-pressed': embed, title: t('mode.embed.tip'), onClick: () => changeMode('embed'),
              }, t('mode.embed')),
              h('button', {
                type: 'button', className: `egolite-mode-button${!embed ? ' is-active' : ''}`,
                'aria-pressed': !embed, title: t('mode.mirror.tip'), onClick: () => changeMode('mirror'),
              }, t('mode.mirror'))),
            h('span', { className: 'egolite-space-field', title: t('space.hint') },
              h('span', { className: 'egolite-space-icon' }, h(SpaceIcon)),
              h('select', {
                id: spaceSelectId, className: 'egolite-space-select',
                value: spaceValue, 'aria-label': t('space.aria'),
                disabled: !target || spaceBusy,
                onChange: (event) => { void changeSpace(event.currentTarget.value); },
              },
                h('option', { value: '' }, defaultSpace ? fill(t('space.default'), { space: defaultSpace }) : t('space.defaultEmpty')),
                spaceOptions),
              spaceBusy || spaces.loading
                ? h('span', {
                    className: 'egolite-icon-button egolite-space-refresh is-static', role: 'status',
                    title: spaceBusy ? t('space.switching') : t('space.loading'),
                    'aria-label': spaceBusy ? t('space.switching') : t('space.loading'),
                  }, h('span', { className: 'egolite-spinner', style: { width: '12px', height: '12px', borderWidth: '1.5px' } }))
                : h('button', {
                    type: 'button', className: 'egolite-icon-button egolite-space-refresh', title: t('space.refresh'),
                    'aria-label': t('space.refresh'), disabled: !target, onClick: () => { void refreshSpaces(); },
                  }, h(ReloadIcon))),
            h('span', { className: 'egolite-divider', 'aria-hidden': true }),
            h('div', { className: 'egolite-actions' },
              h('button', {
                type: 'button', className: `egolite-icon-button egolite-fx-toggle${fxEnabled ? ' is-on' : ''}`,
                title: fxTitle, 'aria-label': fxTitle, 'aria-pressed': fxEnabled,
                onClick: () => setFxEnabled((previous) => !previous),
              }, h(FxIcon, { off: !fxEnabled })),
              embed ? h('button', {
                type: 'button', className: 'egolite-icon-button',
                title: t('help.button'), 'aria-label': t('help.button'), 'aria-expanded': helpOpen,
                onClick: () => setHelpOpen((open) => !open),
              }, h(KeyboardIcon)) : null,
              h('button', {
                type: 'button', className: 'egolite-icon-button', title: t('action.reload'), 'aria-label': t('action.reload'),
                disabled: busy !== null || status !== 'live', onClick: reload,
              }, busy === 'reload'
                ? h('span', { className: 'egolite-spinner', style: { width: '12px', height: '12px', borderWidth: '1.5px' } })
                : h(ReloadIcon)),
              h('button', {
                type: 'button', className: 'egolite-icon-button', title: t('action.reconnect'), 'aria-label': t('action.reconnect'),
                disabled: busy !== null, onClick: reconnect,
              }, busy === 'reconnect'
                ? h('span', { className: 'egolite-spinner', style: { width: '12px', height: '12px', borderWidth: '1.5px' } })
                : h(ReconnectIcon)))),
          // ── Row 2 · navigation, address, tabs ─────────────────────────────
          h('div', { className: 'egolite-toolbar' },
            embed
              ? h(React.Fragment, null,
                  h('div', { className: 'egolite-nav-group' },
                    h('button', {
                      type: 'button', className: 'egolite-icon-button', title: t('nav.back'), 'aria-label': t('nav.back'),
                      disabled: busy !== null || !history.canGoBack, onClick: () => { void goHistory(-1); },
                    }, h(BackIcon)),
                    h('button', {
                      type: 'button', className: 'egolite-icon-button', title: t('nav.forward'), 'aria-label': t('nav.forward'),
                      disabled: busy !== null || !history.canGoForward, onClick: () => { void goHistory(1); },
                    }, h(ForwardIcon))),
                  h('form', { className: 'egolite-address-form', onSubmit: submitAddress },
                    h('input', {
                      ref: addressInputRef, className: 'egolite-address-input',
                      value: addressDraft,
                      placeholder: url || t('address.placeholder'),
                      'aria-label': t('address.label'),
                      title: t('shortcuts.tip'),
                      spellCheck: false, autoComplete: 'off',
                      disabled: busy === 'navigate' || busy === 'history' || busy === 'tab' || busy === 'dialog',
                      onChange: (event) => setAddressDraft(event.currentTarget.value),
                      onFocus: (event) => {
                        setAddressEditing(true);
                        setAddressDraft(url);
                        try { event.currentTarget.select(); } catch { /* ignore */ }
                      },
                      onBlur: (event) => {
                        const form = event.currentTarget.form;
                        if (form && event.relatedTarget && form.contains(event.relatedTarget)) return;
                        setAddressEditing(false);
                      },
                      onKeyDown: (event) => {
                        const shortcut = shortcutOf(event);
                        if (shortcut && shortcut !== 'paste') {
                          event.preventDefault();
                          event.stopPropagation();
                          runShortcut(shortcut);
                          return;
                        }
                        if (event.key === 'Escape') {
                          event.preventDefault();
                          setAddressEditing(false);
                          setAddressDraft(url);
                          event.currentTarget.blur();
                        }
                      },
                    }),
                    addressDirty ? h('button', {
                      type: 'submit', className: 'egolite-icon-button egolite-go', title: t('address.go'), 'aria-label': t('address.go'),
                      disabled: busy !== null || !addressDraft.trim(),
                    }, h(GoIcon)) : null),
                  h('span', { className: 'egolite-divider', 'aria-hidden': true }),
                  h('div', { className: 'egolite-tabstrip', role: 'group', 'aria-label': t('tabs.aria') },
                    tabs.map((tab) => {
                      const active = tab.label === selected;
                      const tabLabel = tab.title || tab.url || t('tab.untitled');
                      return h('div', { key: tab.label, className: `egolite-tabitem${active ? ' is-active' : ''}` },
                        h('button', {
                          type: 'button', 'aria-current': active ? 'page' : undefined, className: 'egolite-tab-select',
                          title: tab.url || tab.title || tab.label, disabled: busy !== null,
                          onClick: () => { void selectTab(tab.label); },
                        },
                          h('span', { className: 'egolite-tab-label' }, tab.label),
                          h('span', { className: 'egolite-tab-title' }, tabLabel)),
                        tabs.length > 1 ? h('button', {
                          type: 'button', className: 'egolite-tab-close', title: t('tab.close'),
                          'aria-label': fill(t('tab.closeAria'), { title: tabLabel }), disabled: busy !== null,
                          onClick: () => { void closeTab(tab.label); },
                        }, '×') : null);
                    }),
                    h('button', {
                      type: 'button', className: 'egolite-tab-add', title: t('tab.new'), 'aria-label': t('tab.new'),
                      disabled: busy !== null, onClick: () => { void newTab(); },
                    }, '+')))
              : h('span', { className: 'egolite-address', title: url || t('url.waiting') },
                  url || (effectiveSpace ? '' : t('url.waiting'))))),
        actionError ? h('div', { className: 'egolite-alert', role: 'alert' }, alertDot(), h('span', null, actionError)) : null,
        spaceError ? h('div', { className: 'egolite-alert', role: 'alert' }, alertDot(), h('span', null, spaceError)) : null,
        !spaceError && spaces.error
          ? h('div', { className: 'egolite-alert', role: 'status' }, alertDot(), h('span', null, `${t('space.listError')}: ${spaces.error}`))
          : null,
        body,
        helpOpen ? h('div', {
          className: 'egolite-help-layer',
          onKeyDown: (event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              closeHelp();
            }
          },
        },
          h('div', { className: 'egolite-help-backdrop', onClick: closeHelp, 'aria-hidden': true }),
          h('div', { className: 'egolite-help', role: 'dialog', 'aria-modal': 'false', 'aria-label': t('help.title') },
            h('div', { className: 'egolite-help-head' },
              h('h2', { className: 'egolite-help-title' }, t('help.title')),
              h('button', {
                ref: helpCloseRef, type: 'button', className: 'egolite-help-close',
                title: t('help.close'), 'aria-label': t('help.close'), onClick: closeHelp,
              }, '×')),
            [
              ['address', 'Ctrl / Cmd + L'],
              ['newTab', 'Ctrl / Cmd + T'],
              ['closeTab', 'Ctrl / Cmd + W'],
              ['reload', 'Ctrl / Cmd + R · F5'],
              ['history', 'Alt + ← / →'],
              ['paste', 'Ctrl / Cmd + V'],
              ['pageTab', 'Tab'],
            ].map(([key, keys]) => h('div', { key, className: 'egolite-help-row' },
              h('span', { className: 'egolite-help-label' }, t(`help.${key}`)),
              h('span', { className: 'egolite-help-key' }, keys))))) : null);
    }

    function EgoTitle(props) {
      const t = props.t || props.translate || ((key) => en[key] ?? key);
      return h(React.Fragment, null,
        h(EgoMark, { size: 14, style: { display: 'inline-block', verticalAlign: '-3px', marginRight: '5px' } }),
        t('tabTitle'));
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        const t = ctx.locale.bind(NAMESPACE);
        // One live client per DSH Session: retained sidebar panes for different
        // Sessions stay open at once, and each streams its own task space.
        const liveClients = new Map();
        const liveFor = (sessionId) => {
          const key = typeof sessionId === 'string' ? sessionId.trim() : '';
          let client = liveClients.get(key);
          if (!client) {
            client = createLiveClient(key || null);
            liveClients.set(key, client);
          }
          return client;
        };

        ctx.effect(() => ctx.locale.register(NAMESPACE, { en, zh }), 'egolite: locale');

        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: KIND,
          priority: 'extension',
          title: () => t('tabTitle'),
          guide: [{
            id: 'open',
            order: 36,
            title: () => t('guide.title'),
            description: () => t('guide.description'),
            icon: EgoMark,
          }],
        }), 'egolite: tab type');

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab', key: TAB_ID, locale: NAMESPACE,
          // Session-scoped slot: the runtime passes the SessionId to inject.
          inject: (sessionId) => ({ live: liveFor(sessionId), translate: t }),
        }, EgoPanel)), 'egolite: tab body');

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab.title', key: TAB_ID, locale: NAMESPACE,
          inject: () => ({ translate: t }),
        }, EgoTitle)), 'egolite: tab title');

        // Open Ego Lite after an agent uses the egolite tool in the Session
        // being viewed (or in a subagent of that Session). Merely viewing or
        // switching Sessions, page load, and UI actions never open the tab.
        // The watcher uses a lightweight host-only notification stream: it
        // never subscribes a panel, so it cannot start ego-browser.
        ctx.effect(() => {
          let cancelled = false;
          let controller = null;
          let retryTimer = null;
          let attempt = 0;
          const used = new Map();
          const opened = new Set();
          const failures = new Map();
          const openTimers = new Set();

          const hasUse = (sessionId) => {
            for (const event of used.values()) {
              if (event.sessionId === sessionId || event.parentSessionId === sessionId) return true;
            }
            return false;
          };
          const currentSession = () => {
            try {
              const value = ctx.sidebarRight?.mounted?.getSnapshot?.();
              return typeof value === 'string' && value ? value : null;
            } catch { return null; }
          };
          const tryOpen = () => {
            if (cancelled) return;
            const sessionId = currentSession();
            if (!sessionId || opened.has(sessionId) || !hasUse(sessionId)) return;
            if ((failures.get(sessionId) || 0) >= 32) return;
            try {
              ctx.sidebarRight.openTab(KIND);
              opened.add(sessionId);
              failures.delete(sessionId);
            } catch (error) {
              failures.set(sessionId, (failures.get(sessionId) || 0) + 1);
              const timer = setTimeout(() => { openTimers.delete(timer); tryOpen(); }, 250);
              openTimers.add(timer);
            }
          };
          const remember = (event) => {
            if (!event || typeof event !== 'object') return;
            const sid = typeof event.sessionId === 'string' && event.sessionId ? event.sessionId : null;
            if (!sid) return;
            used.delete(sid);
            used.set(sid, {
              sessionId: sid,
              parentSessionId: typeof event.parentSessionId === 'string' && event.parentSessionId ? event.parentSessionId : null,
            });
            while (used.size > 512) used.delete(used.keys().next().value);
          };
          const receive = (message) => {
            if (!message || typeof message !== 'object') return;
            if (message.type === 'usage' && Array.isArray(message.uses)) {
              for (const event of message.uses) remember(event);
              tryOpen();
            } else if (message.type === 'tool-use') {
              remember(message);
              tryOpen();
            }
          };
          const connect = async () => {
            if (cancelled || controller) return;
            if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
            const ctrl = new AbortController();
            controller = ctrl;
            try {
              const response = await fetch(apiPath('/dsh-egolite/tool-use'), {
                signal: ctrl.signal,
                cache: 'no-store',
                headers: { accept: 'application/x-ndjson' },
              });
              if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
              attempt = 0;
              const reader = response.body.getReader();
              const decoder = new TextDecoder();
              let buffer = '';
              for (;;) {
                const { value, done } = await reader.read();
                if (cancelled || ctrl.signal.aborted) return;
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                let index;
                while ((index = buffer.indexOf('\n')) >= 0) {
                  const line = buffer.slice(0, index);
                  buffer = buffer.slice(index + 1);
                  if (!line.trim()) continue;
                  let message;
                  try { message = JSON.parse(line); } catch { continue; }
                  receive(message);
                }
              }
              if (cancelled || ctrl.signal.aborted || controller !== ctrl) return;
              throw new Error('Tool-use stream closed.');
            } catch (error) {
              if (cancelled || ctrl.signal.aborted || controller !== ctrl) return;
              controller = null;
              attempt += 1;
              const wait = Math.min(5000, 500 * Math.pow(1.6, Math.min(attempt, 5)));
              retryTimer = setTimeout(() => { retryTimer = null; void connect(); }, wait);
            }
          };

          let unsubscribe = () => {};
          try { unsubscribe = ctx.sidebarRight.mounted.subscribe(tryOpen); } catch { /* retried on usage and below */ }
          const later = [setTimeout(tryOpen, 500), setTimeout(tryOpen, 1200), setTimeout(tryOpen, 2500)];
          void connect();
          return () => {
            cancelled = true;
            if (controller) { try { controller.abort(); } catch { /* ignore */ } controller = null; }
            if (retryTimer) clearTimeout(retryTimer);
            try { unsubscribe(); } catch { /* ignore */ }
            for (const timer of openTimers) clearTimeout(timer);
            for (const timer of later) clearTimeout(timer);
          };
        }, 'egolite: usage auto-open');

        ctx.effect(() => () => {
          for (const client of liveClients.values()) {
            try { client.dispose(); } catch { /* ignore */ }
          }
          liveClients.clear();
        }, 'egolite: live client');
      },
    };
  },
});
