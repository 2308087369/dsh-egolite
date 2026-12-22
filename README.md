# dsh-plugin-egolite

**把真实的 ego(lite) 浏览器，嵌进 DeepSeek Harness 的右侧边栏。**  
左边和 Agent 聊天，右边看它亲自上网；同一块画面里，你也可以直接点击、输入、切标签页。

![DSH 右侧边栏中的 ego(lite)：左侧是 DSH 对话，右侧是可交互的真实页面](docs/screenshots/hero.jpg)

> An independent, unofficial DSH plugin that brings your locally installed **ego(lite)** browser into DeepSeek Harness's right sidebar — real page, real input, plus the `egolite` agent tool.  
> Not affiliated with or endorsed by Citro Labs. ego(lite) itself is a separate product; this repository does not bundle its browser application.

**本项目开源（MIT）** · [![License: MIT](https://img.shields.io/badge/license-MIT-16a36a)](LICENSE) · ![DSH](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.5%20%3C0.4.0-3355cc) · 当前验证环境：Windows 11 · egolite 0.6.5.39 · DSH 0.3.0-rc.4

> npm 包名：`dsh-plugin-egolite`（GitHub 仓库仍叫 `dsh-egolite`）。在 DSH 的 **插件 → 添加插件** 里直接填包名 `dsh-plugin-egolite` 即可安装（见下方「安装」；npm 新包首次发布需维护者在 npmjs.com 用 2FA 批准暂存版本，批准后即可安装）。 

## 宣传片（54 秒）

[![dsh-egolite 宣传片海报](docs/screenshots/video-poster.jpg)](https://github.com/2308087369/dsh-egolite/releases/tag/v1.1.0)

54 秒 · 1920×1080 · 30 fps · H.264 + AAC；用 Remotion 制作，配乐为原创合成（无第三方音乐素材）。  
[观看 / 下载 MP4](https://github.com/2308087369/dsh-egolite/releases/download/v1.1.0/dsh-egolite-promo.mp4) · [Release v1.1.0 说明](https://github.com/2308087369/dsh-egolite/releases/tag/v1.1.0)

---

## 先回答两个问题

### “不是原生嵌入 egolite 吗，为什么之前清晰度低？”

**它不是把 Ego Lite 的 Chromium 子窗口塞进 DSH。** DSH 桌面端里是一个 Web UI，ego(lite) 是独立的 Chromium 进程；插件把**真实的 ego(lite) 页面**通过 `ego-browser` 的 `page.cdp()` 接进侧栏：

- 画面：CDP `Page.startScreencast` 的 JPEG 帧流；
- 输入：`Input.dispatchMouseEvent` / `Input.dispatchKeyEvent` / `Input.insertText` 回送给同一个页面；
- 标签页、地址栏、后退/前进、页面弹窗：走同一个 Ego 任务空间与 CDP 页面会话。

所以看到的是**真页面、真登录态、真操作**，不是重绘的假网页或定时截图；但它是「高保真远程视图」，不是原生子窗口。

之前糊的原因很具体：帧设置还是旧的 `frameMaxWidth: 1200`、`frameQuality: 72`。Ego 窗口现在是 1707×802 CSS 像素、1.5× DPR，原生帧可达 **2561×1203**；旧配置先把它压成 **1200×564**，DSH 再把它拉伸到约 1700 px 的宽侧栏里，自然发虚。

现在默认 `frameMaxWidth: 3200`、`frameMaxHeight: 2000`、`frameQuality: 92`，直接拿到原生设备像素的帧，并显示真实帧尺寸徽标（`HD 2561×1203`）。同一页面、同一窗口、同一裁剪坐标的前后对比：

![修复前 1200×564 q72 与修复后 2561×1203 q92 的清晰度对比](docs/screenshots/clarity-before-after.jpg)

- 之前：1200×564 · JPEG q72 → 被拉伸约 1.4×
- 现在：2561×1203 · JPEG q92 → 在 ~1700 px 侧栏中略缩小显示
- 如果机器较弱，仍可在配置中降低 `frameQuality` / `frameMaxWidth`；画面帧率默认约 10 fps，适合网页操作，不是 60 fps 屏录。

### “这是官方 ego(lite) 插件吗？”

不是。本仓库是**独立第三方、非官方**的 DSH 插件，与 Citro Labs 无隶属或背书关系；官方的 DSH 指南介绍的是加载 `/ego-browser` Skill 的用法，不是这个右侧栏插件。详见下面的[「关于 ego(lite)」](#关于-egolite)。

---

## 两种模式

| 嵌入模式（默认） | 只读镜像 |
| --- | --- |
| ![嵌入模式](docs/screenshots/hero-rightbar.jpg) | ![只读镜像模式](docs/screenshots/mirror.jpg) |
| 直接在页面里点击、拖拽、滚轮、打字、按浏览器快捷键；地址栏、前进后退、标签页都在。 | 只显示实时画面，不接收鼠标键盘；页面交给 Agent 控制，点画面会提示只读。 |

第一行的 `嵌入` / `只读` 分段开关一键切换模式（记住选择）。两种模式共享同一个 Ego 任务空间、当前页面和 `egolite` 工具；用哪个 Ego 任务空间由当前 DSH 工作区的映射决定（见下方[「按工作区选择 Ego 任务空间」](#按工作区选择-ego-任务空间)）。

### 嵌入模式

- **直接交互**：点击/双击、拖拽选择、滚轮、右键事件、键盘输入、Enter/Backspace、Tab、方向键和组合输入（输入法）都会发到真实页面。
- **浏览器工具栏**：可编辑地址栏（输入 `example.com` 回车即可）、后退/前进、标签页切换 / `+` 新建 / `×` 关闭（最后一个保留）。页面里 `target="_blank"` 链接或 `window.open` 打开的新标签会自动切过去。
- **页面弹窗**：`alert` / `confirm` / `prompt` 在侧栏里变成可操作的模态框；prompt 可以输入文本，标题/消息/焦点循环和焦点恢复都做了。弹窗期间地址栏和标题会保留最后有效值，不再闪空。
- **键盘快捷键**（焦点在 Ego Lite 面板内时生效）：

| 快捷键 | 动作 |
| --- | --- |
| `Ctrl / Cmd + L` | 聚焦并全选地址栏 |
| `Ctrl / Cmd + T` | 新建标签页 |
| `Ctrl / Cmd + W` | 关闭当前标签页 |
| `Ctrl / Cmd + R` / `F5` | 刷新页面 |
| `Alt + ← / →` | 后退 / 前进 |
| `Ctrl / Cmd + V` | 把文本粘贴进页面（`insertText`） |
| `Tab` | 页面内焦点移动 |

- **可发现性**：顶栏的键盘按钮打开快捷键浮层；地址栏悬停也有快捷键提示。加载/切换标签/历史导航时，页面顶部有进度条 + 居中状态胶囊，`aria-busy` 同步。
- **焦点**: 地址提交、成功后切标签、后退/前进、关对话框后，焦点会回到嵌入页面的输入代理，不用再点一次页面。

![快捷键浮层](docs/screenshots/help.jpg)

![侧栏内的页面对话框](docs/screenshots/dialog.jpg)

### 只读镜像

- 第一行 `只读` 高亮；地址只显示，标签栏隐藏。
- 点击/聚焦画面提示 “只读镜像：请在对话中让 Agent 操作这个页面”，鼠标键盘不会传给 Ego。
- Agent 仍可用 `egolite` 操作同一页面；`alert` / `confirm` / `prompt` 仍会在面板中显示，切到嵌入模式或让 Agent 处理。

### 界面与 Agent 受控特效

- **两行头部，其余全给页面**：第一行是 Ego Lite 标识、连接状态、页面标题、分辨率徽标、`嵌入` / `只读` 开关、任务空间下拉框，以及安静地把鼠标悬停上去才会显示说明文字的图标按钮（受控特效、快捷键、刷新、重连）；第二行是前进/后退、地址栏和标签页。面板里不再有说明性文案、页脚或首次使用提示。
- **Agent 受控特效**：Agent 调用 `egolite` 工具期间，页面区域四周出现缓慢流动的光环、呼吸式柔光与一道扫光，顶部浮出 `Agent 正在操作` 胶囊并标出当前动作（如 `click`、`snapshot`）；第一行的连接状态也会变成同色的 `Agent 正在操作`。工具返回后特效会短暂停留再淡出；连续调用时提示跟随最新动作。
- **可隐藏**：第一行的星标按钮可随时关闭/开启这层受控特效，选择会记住（默认开启）。关闭后不再显示光环、扫光和操作胶囊，状态恢复为 `已连接`，Agent 和你的操作都不受影响。系统开启“减少动态效果”时动画会静止为静态描边。
- **克制动效**：分段开关的滑块、标签悬停、按钮按压、加载进度条、弹窗/快捷键浮层都有短促的过渡；窄侧栏会逐级收起标题、品牌名、状态文字等次要元素，优先保留模式开关和操作按钮。

### Agent 工具：`egolite`

插件同时注册 `egolite` 工具，操作的就是你右侧看到的那个 Ego 页面，不存在“Agent 的页面”和“你的页面”两份。工具调用会按**发起调用的 Session 所属的 DSH 工作区**自动路由到该工作区映射的 Ego 任务空间；未映射的工作区使用默认任务空间 `taskSpaceName`（未关联工作区的子代理 / 分叉会话跟随其父会话的映射）：

`navigate` · `snapshot` · `click` · `fill` · `select` · `press` · `type` · `hover` · `scroll` · `evaluate` · `wait_for` · `screenshot` · `tabs` / `new_tab` / `select_tab` / `close_tab` · `back` / `forward` / `reload` · `accept_dialog` / `dismiss_dialog` · `get_info`

- `snapshot` 读取可访问性树和 `ref`；`click` / `fill` 支持 ref、文本/角色、CSS 定位。
- 弹窗打开时 `get_info` 会报告类型与文本；`accept_dialog`（prompt 可带 `promptText`）或 `dismiss_dialog` 继续。
- 工具调用与 UI 操作共享同一个 Ego 页面；切换标签、导航、弹窗状态会实时同步。

## 安装

**前置条件**

1. 安装并启动 [ego(lite)](https://lite.ego.app/)（Windows 或 macOS；Windows 在官方创作者说明中标为 beta）。本插件在 **Windows + ego-browser 0.6.5.39 + DSH 0.3.0-rc.4** 上验证；**macOS 未验证**。
2. 确认 `ego-browser` CLI 可用。Windows 典型路径是 `C:\Users\<你>\.local\share\ego\active_version_dir\ego-browser.exe`；插件也会读 `EGO_BROWSER_PATH` 环境变量。
3. DSH 版本需满足 `>=0.2.2-rc.5 <0.4.0`（见 `package.json` 的 `engines.dsh`；0.3.0-rc.4 上验证，声明同时接纳 0.2.2-rc.5 及以上 0.2.x / 0.3.x）。

**安装插件（npm 包名，推荐）**

1. 在 DSH 的 **插件 / Plugins** 页使用 **添加插件 / Add plugin**，在包名输入框填 `dsh-plugin-egolite` 并确认安装。DSH 会用 pnpm 从 npm 拉取包并自动加入当前 profile 的 bundle 列表。
2. 命令行等价方式（先完全退出 DSH Desktop）：
   ```powershell
   dsh plugin --profile desktop add dsh-plugin-egolite
   ```
3. 安装后插件会启用，并在右侧边栏自动打开 **Ego Lite** 标签。若没弹出，可在右侧边栏的引导页或 `+` 里选 **Ego Lite 浏览器**。
4. 第一次连接需要几秒启动 `ego-browser nodejs`；状态变绿即 `已连接`。如果 Ego Lite 没运行或找不到 CLI，面板会显示错误、详情和「重新连接」。Agent 正在操作时状态会变为 `Agent 正在操作`。

**安装插件（本地目录，备选）**

1. 从本仓库或 Releases 下载源码，把源码目录放到磁盘上的任意位置（路径不要带会被误解析的字符）。
2. 在 **添加插件 / Add plugin** 中选择该目录（或让 Agent 用 `plugin_manager` 的 `install_bundle`，`target` 传该目录绝对路径）。  
   包内已包含 DSH bundle 声明（`dsh.bundle.patch` + `dsh.client`）与 npm 身份 `dsh-plugin-egolite`。

> npm 包名就是 `dsh-plugin-egolite`（本仓库 `package.json` 的 `name`；此前 1.2.0 曾用名 `dsh-egolite`，该名称未在 npm 发布）。装好后更新：在插件页点更新，或退出桌面端后执行 `dsh plugin --profile desktop add dsh-plugin-egolite@latest`；本地目录安装则替换文件后重载插件。Ego 里的任务空间和页面会保留。

## 配置

在 `cordis.patch.yml` 的 `egolite-browser` 行修改 `config`（或通过 DSH 的插件配置覆盖）：

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `taskSpaceName` | `DSH Ego Lite` | 默认 Ego Lite 任务空间名，也是未映射工作区的回退值；插件启动时会预连接它。各工作区可在面板顶部选择独立的任务空间（见下节），不需要改这里。 |
| `autoStart` | `true` | 加载插件就启动桥接并接上任务空间。 |
| `frameQuality` | `92` | JPEG 质量，30–95。清晰度/带宽的第一旋钮。 |
| `frameMaxWidth` / `frameMaxHeight` | `3200` / `2000` | CDP 帧最大尺寸，320–3840 / 240–2160。实际输出取 Ego 页面原生设备像素与上限的较小值；当前窗口为 2561×1203。 |
| `frameIntervalMs` | `90` | 帧最小间隔（毫秒），50–1000；默认约 10–11 fps。 |

注意：这些数字是**设备像素**（当前 Ego 窗口 1.5× DPR）；改小会降低清晰度，但也能减轻 CPU / 本机回环流压力。清晰度问题排查时先看顶栏的 `HD/SD 宽×高` 徽标。

## 按工作区选择 Ego 任务空间

默认情况下所有 DSH 工作区共享配置的 `taskSpaceName`。如果想让不同项目各自浏览、互不干扰，可以让**每个 DSH 工作区绑定自己的 Ego 任务空间**：

1. 在 Ego Lite 侧栏面板第一行的 **任务空间** 下拉框（文件夹图标旁）里，选择该工作区要使用的 Agent 任务空间。列表来自本机 Ego Lite 的 `listTaskSpaces()`；用户自有的任务空间会标注 `用户空间` 并禁用（`egolite` 桥只能驱动 Agent 任务空间）。
2. 选择立即生效：面板会断开并重连到新任务空间，之后该工作区的 `egolite` 工具调用、地址栏、标签页、输入都会发给同一个新空间。同一 DSH 工作区里的其他 Session 跟随该工作区的映射；未关联工作区的 Session 会使用会话级映射（面板会提示「此会话尚未关联到 DSH 工作区…」）。
3. 选回 `默认 · <taskSpaceName>` 即取消该工作区的绑定。下拉框旁的刷新按钮可重新读取 Ego 的空间列表；如果之前映射的空间在 Ego 里被删除了，会显示 `… · Ego 中未找到`。

映射按 **DSH 工作区 id**（而不是会话 id）持久化在 profile 的 `plugins-data/dsh-plugin-egolite/task-spaces.json`（可用环境变量 `EGOLITE_DATA_DIR` 覆盖目录），格式为 `{ version, updatedAt, mappings: { "workspace:<id>": { "spaceName": "…" } } }`；插件重启、DSH 重启后仍然有效。插件为每个被用到的任务空间各起一个独立的 `ego-browser nodejs` 桥接进程（各自的页面、标签栏、当前页、弹窗和画面流），所以两个工作区不会互相抢页面或切标签。

相关 HTTP 接口（仅本机、走 DSH 自带鉴权）：`GET /dsh-egolite/spaces?session=<id>` 返回空间目录、当前映射目标与已用绑定；`POST /dsh-egolite/action` 传 `{ "action": "map", "sessionId": "<id>", "spaceName": "<名称>" }` 设置映射（传空字符串或默认空间名即取消绑定）。非默认空间会先用最新的 Ego 目录校验存在且为 Agent 所有。

## 关于 ego(lite)

这一节帮助我们说清楚“嵌的到底是谁”：

- **ego(lite) 是什么**：Citro Labs 出品的完整 Chromium 浏览器，面向**人和 AI Agent 共用**。Agent 可以在自己的 **Space** 里查资料、填表、采样、测 Web 应用；人可以在同一浏览器里查看、停下来、接手。Space 不是新窗口、独立 Profile 或 headless。所有 Space 在同一 Ego Lite 浏览器里运行，Agent 可用你在此浏览器里已有的**已登录状态**（不是绕过登录，页面内容会交给所选的模型）。
- **ego-browser 是什么**：驱动 ego(lite) 的 CLI/Skill。Agent 写一段 Node.js 脚本，通过 **TaskSpace / Page** API 操作标签页；需要时可用 `page.cdp()` 调 CDP（不是 Playwright 替代）。本插件的 bridge 就是 `ego-browser nodejs` 的一个长期工作进程。
- **官方定位与平台**：官网当前主文案是“让 AI Agent 执行网页自动化最快的浏览器”（厂商口径）；macOS + Windows，Linux 在路线图上（Windows 被官方创作者说明标为 beta）；个人可免费下载，模型/Agent 费用自理，企业版定制。
- **许可边界（重要）**：[citrolabs/ego-lite](https://github.com/citrolabs/ego-lite) 的**仓库内容**是 MIT（Copyright (c) 2026 CitroLabs）；**ego(lite) 浏览器应用是单独的免费下载产品，不是开源浏览器**，本仓库不打包、不分发它。本插件自己的代码是 MIT（见 [LICENSE](LICENSE)）。
- **官方 DSH 用法**：[lite.ego.app/document/zh/docs/deepseek-harness](https://lite.ego.app/document/zh/docs/deepseek-harness) 介绍的是 DSH 里的 `/ego-browser` Skill；本侧栏插件是另一个独立项目，非官方，也不代表 Citro Labs。想用官方 Skill 路径可以直接看那页。

官方链接：[官网](https://lite.ego.app/) · [产品介绍](https://lite.ego.app/document/zh/docs/product-introduce) · [ego-browser 文档](https://lite.ego.app/document/zh/docs/ego-browser) · [GitHub](https://github.com/citrolabs/ego-lite) · [更新日志](https://lite.ego.app/changelog)

## 实现与架构

```text
DSH Desktop / Web UI
   └─ Ego Lite 侧栏（React；模式、地址栏、标签、对话框、键盘/鼠标输入）
          │  SSE /dsh-egolite/events      POST /dsh-egolite/action
          ▼
DSH Host 插件 index.js
   ├─ egolite 工具（snapshot/click/…）→ BridgeManager：按 Session → DSH 工作区 → 映射的任务空间
   └─ EgoBridge × N（每个任务空间一个；127.0.0.1 随机端口 + 随机 token，NDJSON）
          ▼
ego-browser nodejs  →  bridge.mjs（各自的任务空间、各自的选中页）
          ├─ Page.startScreencast → JPEG 帧
          ├─ Input.dispatchMouseEvent / dispatchKeyEvent / insertText
          ├─ Page.getNavigationHistory / Page.javascriptDialogOpening
          └─ Page / TaskSpace API（tabs、navigate、…）
```

- 工作进程由 `ego-browser nodejs -e` 启动；因为 ego-browser 运行脚本期间不会转发该进程的 stdout/stdin，所以走本机回环 TCP，而不是管道。token 只在进程启动参数里，不接受公网访问。
- 画面帧尺寸取 CDP 的 `metadata.deviceWidth/Height`（CSS px）做坐标映射；输入坐标用 `object-fit: contain` 的布局换算到页面 CSS 像素。帧本身可以是设备像素（更大），映射仍按 CSS px，所以显示与点击都准。
- 输入在客户端按 12 ms 合批并合并连续 `mouseMove`；快捷键在面板 scope 处理（地址栏、键盘代理、标签/模式按钮都会走统一入口）。
- 插件停用会结束桥接并释放连接；Ego 里的任务空间 / 标签页保留，重新启用后可继续。重连会保留任务空间并替换工作进程，不切页面。
- 映射关系只保存在插件自己的 `task-spaces.json` 里，不写 `cordis.patch.yml`，所以切换任务空间不会触发插件重载或重启 DSH。不同工作区绑定同一个 Ego 任务空间时仍会共享该空间（面板会提示另有几个映射也在使用此空间）。

## 已知限制与数据边界

- **不是完整浏览器窗口的自绘替代**：CDP 画面内没有原生右键菜单、原生 `<select>` 下拉、文件选择器、下载栏、打印对话框等浏览器窗口 UI；需要它们时请切到 Ego Lite 窗口，或让 Agent 用 `egolite select` 等动作。`beforeunload` 等原生提示可能只表现为拦截/放行。
- **不是屏录**：90 ms 间隔的 JPEG 帧流，约 10 fps；操作和打字会实时反映，但视频/动画不如 Ego 窗口流畅。大页面高分辨率 + q92 会增加 CPU 与本机数据量；可以调低配置。
- **默认共享一个页面**：同一个 DSH 工作区内的所有 Session 共享该工作区映射的 Ego Lite 任务空间和当前选中页；未映射的工作区都回退到 `taskSpaceName`，因此多个未映射工作区仍会共享它。只有一个 Session 时无需映射；需要隔离时，在每个工作区的面板顶部选择不同的 Ego 任务空间即可。
- **数据路径**：画面帧和状态只在 DSH Host ↔ 本机 Ego bridge 之间走 127.0.0.1 回环；DSH 会话里的 Agent `egolite snapshot/evaluate` 会把页面内容交给它所使用的模型（这是 Agent 能力本身）。不要把它当“所有数据永不出本机”的承诺。
- **登录态**：复用你在本机 Ego Lite Profile 中已经登录、已授权的站点会话；不会绕过 CAPTCHA、2FA 或站点权限，也不能保证每个站点都保持登录。
- **可访问性**：远程页面以图像显示，屏幕阅读器不能直接读网页 DOM；需要文本/结构时用 `egolite snapshot` 让 Agent 返回。对话框有标题/描述、`aria-modal`、Tab 焦点循环；标签栏是按钮 + `aria-current`（未实现完整 ARIA tabs 键盘模式）。暗色主题、极窄侧栏做了基础容器查询，但未逐一视觉回归。
- **环境**：当前只在 Windows 11 + DSH 0.3.0-rc.4 + ego-browser 0.6.5.39 验证；声明兼容 `>=0.2.2-rc.5 <0.4.0`；macOS 未验证；Linux 不是 ego(lite) 的已发布平台。

## 开发与验证

- 改动后将源码目录重新加载；`node --check index.js bridge.mjs client.js`、`JSON.parse` 校验 locale/package。发布包用 `npm pack --dry-run` 核对 `files`；发布到 npm 用 `npm stage publish` 提交暂存版本，再由维护者在 npmjs.com 的 **Staged Packages** 页面（或 `npm stage approve <id>`）完成 2FA 批准（`publishConfig.registry` 已指向 npmjs.org）。
- 真实端到端验证过的操作：指针坐标映射、拖拽、滚轮、真实键盘输入（hello/Backspace/Enter/Space）、地址栏导航、链接跳转、前进/后退、创建/切换/关闭标签、target=_blank 自动跟随、alert/prompt 接受与输入、模式切换、地址提交后焦点回到页面、`Ctrl+L` 地址栏聚焦、插件重载后状态恢复。
- 工作区映射的验证：Host 侧用假的 `workspaceRegistry` 与临时数据目录跑过路由、持久化（`task-spaces.json`）、校验、SSE 清理与目录刷新；另用真实的 `ego-browser` 进程做端到端验证：两个工作区分别绑定到两个真实的 Agent 任务空间后，`egolite` 工具在同一时刻各自看到自己的页面，互不切页；同一工作区的另一个 Session 跟随映射；子 Agent 继承父会话所在工作区的映射；改绑后该工作区的其他 SSE 连接被关闭并切到新空间，其他工作区的连接不受影响。测试所用的临时任务空间在结束后已关闭。侧栏面板的下拉框另用无头渲染（真实 `client.js` 挂到假的 DSH slot 宿主 + mock 的 `/events`、`/spaces`、`/action` 响应）验证过：列表标注/禁用用户空间、默认选中、切换后 POST `map` 并重连事件流、选回默认发送空 `spaceName`；尚未在真实 GUI 里逐个点击验证。
- 基础 UI 审查做过一次（独立 reviewer）并按意见修复了可发现性/焦点/加载反馈/对话框无障碍/标签语义等问题；分享截图统一用演示页，不包含私人账号内容。
- 1.4.1 的界面改版：无头渲染（真实 `client.js`）覆盖两行头部、说明文案已移除、受控特效随 `activity` 消息出现/隐藏/记住偏好、模式切换等 42 项检查；另用真实 Chromium 加载打包后的同一份 `client.js`（mock 事件流提供合成演示页），在 320–1240 px 多种宽度、浅色/深色主题下截图检查布局溢出，并校验顶栏没有控件被挤出或溢出。

## Credit & license

- 本仓库代码与文档：**MIT License © 2026 Bo Chen**，见 [LICENSE](LICENSE)。
- ego(lite)、ego-browser 及相关名称/标识是 Citro Labs 的产品；[citrolabs/ego-lite](https://github.com/citrolabs/ego-lite) 仓库内容为 MIT（Copyright (c) 2026 CitroLabs）。本插件不复用/打包其浏览器应用；不使用官方 logo 作为本插件图标。
- 感谢 ego(lite) 提供了让 Agent 与人类共用浏览器的工作方式，以及 `page.cdp()` 这样的底层能力——没有它，就没有这个侧栏。

> **免责声明 / Disclaimer**  
> ego(lite) is developed by Citro Labs. This repository is an independent, unofficial DSH plugin and is not affiliated with, sponsored by, or endorsed by Citro Labs. The ego(lite) browser application is a separate, free download and is not bundled or redistributed here.  
> 本插件为独立第三方项目；如遇 ego(lite) 本体问题，请以官方渠道为准。

See [CHANGELOG.md](CHANGELOG.md) for version history.
