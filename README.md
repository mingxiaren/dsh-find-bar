# 页内查找（dsh-find-bar）

DeepSeek Harness 桌面版的 `Ctrl+F` 页内查找插件。桌面版是 Electron 外壳，本身没有浏览器那样的查找栏，按 `Ctrl+F` 原本毫无反应；这个插件把那个能力补上。

- 包名：`@mingxiaren/dsh-find-bar`　版本：`0.1.0`
- 仓库：<https://github.com/mingxiaren/dsh-find-bar>
- 状态：已在 Windows 桌面版实测可用

---

## 1. 为什么需要它

Electron 桌面版不是浏览器，没有原生查找条。现成的搜索类插件大多偏向会话或全局搜索，而不是「当前页面」的页内查找。这个插件只做一件事：对当前页面可见文字做 `Ctrl+F` 查找。

---

## 2. 用法

| 操作 | 结果 |
|---|---|
| `Ctrl+F` / `⌘F` | 打开查找条并聚焦输入框；已打开时再按会重新聚焦 |
| 直接输入 | 实时高亮整页命中，右侧显示 `当前/总数` |
| `Enter` | 下一个命中 |
| `Shift+Enter` | 上一个命中 |
| `Esc` | 关闭并清除高亮（焦点在查找条内时生效） |
| `↑` `↓` `✕` | 上一个 / 下一个 / 关闭 |

- 打开时若页面上已有选中文字（≤120 字），自动带入；与浏览器行为一致。
- 输入法组词期间照常显示，候选上屏后 120ms 内开始搜索，不会每敲一个拼音字母就滚一次页面。

---

## 3. 覆盖范围与行为细节

- **范围 = 整页可见文字**：对话、侧边栏会话标题、设置页、文件预览，等价于浏览器 `Ctrl+F` 的范围。
- **跨节点匹配**：同一段内被加粗 / 行内代码 / 链接切开的文字会先拼接再匹配，`Shift+Enter` 这类跨节点词也能命中；相邻两段不会被拼成假命中（按块分组）。
- **只算画得出来的命中**：`[hidden]`、`display:none`、`visibility:hidden`、以及 `getClientRects()` 为空的一律剔除。否则右侧未激活面板、折叠的思考块会让计数虚高，按 `Enter` 却"没反应"。
- **页面变化自动重算**：流式输出、切换会话时用 `MutationObserver` 防抖 350ms 重算命中，高亮不会过期。
- **上限 800 条**：超过时计数显示 `800+`，只在已收集的前 800 条里轮转。

---

## 4. 已知限制

- 折叠的思考块 / 工具调用详情**不会自动展开**（浏览器查找会展开），需要先展开再搜。
- 对话是分页/虚拟化的，还没加载进页面的更早历史搜不到——与浏览器 `Ctrl+F` 限制相同。
- 打开 `role="dialog"` 弹窗时按 `Ctrl+F` 不响应，避免条子弹在弹窗背后。
- 右侧面板**全屏**（终端 / 文件全屏）会盖住查找条：查找仍在背后生效，但看不见输入框。
- 没有接入 `设置 → 快捷键` 注册表，所以那里看不到、也改不了这个键。
- 位置固定在右上（`--dsh-frame-top-clearance` 之下；Windows 桌面版额外 +44px，避开会话头部的按钮）。

---

## 5. 实现原理

```
shell.overlay (root scope, 浮动层)
  └─ find-bar 条目 → 查找条组件
```

- **挂载点**：根级 list 槽 `shell.overlay`（DSH 官方的全框架浮动层，`pointer-events: none`，条目自行 opt-in 点击）。注册方式与官方文档里的示例一致：`ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name, id, order, locale }, Component))`。
- **高亮**：CSS Custom Highlight API（`CSS.highlights` + `::highlight()`），**不改写对话 DOM**。这一点是硬约束——用包裹 `<mark>` 的方案，React 一重渲染就会失效。
- **输入框**：非受控的原生 `<input>`，用原生 `input` 事件读取值，React 只在"打开时带入选中文字"那一次写 `value`，之后永不回写。
- **键盘**：`window` capture 阶段监听 `keydown`，只处理 `Ctrl+F` 与（焦点在条内时的）`Esc`；弹窗内不响应。
- **滚动**：用 `Range.getBoundingClientRect()` 定位命中矩形，再找最近的可滚动祖先做居中——直接对元素 `scrollIntoView` 会把整段长文本居中，命中点可能落到屏幕外。
- **清理**：监听器、注入的 `<style>`、高亮全部在 `ctx.effect` 的返回值里释放，插件卸载后无残留。

---

## 6. 文件清单

```
dsh-find-bar/
├─ package.json          # dsh.bundle.patch + dsh.client（platform: web, immediately: true）
├─ cordis.patch.yml      # insert: find-bar → '@mingxiaren/dsh-find-bar'
├─ index.js              # Host 半边，空实现（UI 全在客户端）
├─ client.js             # 全部逻辑：查找条组件、匹配、高亮、滚动、按键
├─ icon.svg              # 插件列表图标
├─ locale\
│  ├─ en.json            # meta.title / description / detail
│  └─ zh.json
└─ docs\
   ├─ DETAIL.md          # 插件详情页（中文）
   └─ DETAIL.en.md       # 插件详情页（英文）
```

---

## 7. 安装 / 升级 / 卸载

从 GitHub 安装（示例 profile 为 `desktop`）：

```powershell
dsh plugin --profile desktop add github:mingxiaren/dsh-find-bar

# 卸载
dsh plugin --profile desktop remove @mingxiaren/dsh-find-bar
```

也可以在 **设置 → 插件** 页面添加本仓库。安装或改动客户端代码后如未生效，重启 DeepSeek Harness。

---

## 8. 开发备注（排查记录）

**症状**：查找条能弹出，但输入框打不进字，`Ctrl+V` 也没反应（聊天框本身正常）。

**原因（v1 设计缺陷）**：

1. 输入框是**受控**的（`value={state.query}`）。
2. 为了照顾输入法，在"组词中"把 `onChange` 整个跳过了。
3. 组件因内部 state 变化重渲染时，React 把 `value` 写回空串 → 打的字被当场抹掉，看起来就是"怎么敲都没反应"。
4. ref 回调每次渲染都是新函数，React 会 `null → element` 重挂 —— 监听器重复绑定 + 每次按键都 `focus()`/`select()`，选区被反复重置。

**修法（v2）**：

| 项 | 改法 |
|---|---|
| 值 | 改非受控，值只留在 DOM 上，React 不再回写 |
| 事件 | 改原生 `input` 监听（粘贴也会触发 `input`），不依赖合成事件 |
| ref | 改用 `useRef` + `useEffect([open])` 挂/卸监听，避免每次渲染重挂 |
| 焦点 | 只在打开那一次 `focus()`+`select()`，打字过程中不再碰 |
| IME | 不再拦截组合过程，改成搜索防抖 120ms |
| 点击 | 容器与输入框都标 `-webkit-app-region: no-drag`，排除"点在标题栏拖拽区"导致根本点不进去 |

---

## 9. 验证状态

- 已验证：JS 语法、manifest、locale JSON、图标 SVG；在 DSH 桌面版中安装后人工验证输入、粘贴、跳转。
- 未自动验证：视觉细节（位置是否压住某个按钮、暗色主题下的观感）。
