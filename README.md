# dsh-thinking-zh

让模型的**内部思考过程**（reasoning / thinking）使用简体中文。当前版本 **0.2.2**，支持 DSH 0.2.2-rc.3 起与 0.3.x（见 `package.json` 的 `engines.dsh`）。

## 为什么需要三层

| 层 | 机制 | 解决的问题 |
|---|---|---|
| 第一层：系统提示开头段 | 全局静态 section `deployment:thinking-language-head`，order `50`（紧跟 persona prefix） | 双语硬性要求放在系统提示最前面，模型不易忽略 |
| 第二层：系统提示末尾段 | 全局静态 section `deployment:thinking-language`，order `10300`（排在 first-party 的 `deployment:persona-suffix` 10200 之后） | 非 complete 模式 preset（standard / ptc / minimal / cordis 等）下，每次组装 prompt 都带上完整约束 |
| 第三层：每轮短提醒 | 监听 `agent/pre-step`，在含用户消息（`source.kind === 'user'`）或子代理消息（`'agent-message'`）的进入步骤末尾，追加一条 user-role 的 `<system-reminder>` | ① 某些 preset（如 `chat`）用 `persona.complete: true` 独占系统提示，前两层会被整体丢弃；② 模型在长会话 / 英文任务里偶尔忘记约束（甚至提醒已注入仍用英文思考），每轮重新提醒 |

提醒只在有新输入的步骤追加，工具结果步骤不追加；是追加型消息，不破坏已有前缀缓存。

## 为什么不用 `personaSuffix`

官方 standard / ptc / cordis / minimal preset 都自带一行 `@deepseek-ai/dsh-persona`，它的 `suffix` 默认空且会 shadow 掉全局 `deployment:persona-suffix`。独立命名的 section 不受 persona shadow 影响，但会被 `complete: true` 丢弃 —— 这正是第二层存在的理由。

## DSH 0.3 适配

- `ctx.systemPrompt.section({ name, order, text })` 在 0.3.0-rc.2 仍可用（`order` 排序、`complete` 在 waterfall 之后强制应用，与 0.2 行为一致）。
- 每轮提醒使用 0.3 的 `agent/pre-step` 决策钩子：`ctx.on('agent/pre-step', async ({ signal }, next) => {...}, { prepend: true })`，与官方 `@deepseek-ai/dsh-latest-reminder` 同一模式。
- 消息由插件自己构造（`structuredClone` + `randomUUID` + 深冻结，等价于 `@deepseek-ai/dsh-llm` 的 `createUserMessage`），**不依赖任何环境变量或外部包**。
- **v0.2.1 修复**：v0.2.0 曾通过 `process.env.DSH_INSTALL_DIR` 解析 `@deepseek-ai/dsh-llm`，但 Host 主进程没有该环境变量（它只由 `dsh-shell-env` 注入到工具子进程），导致 `createUserMessage` 为 null、整个 `agent/pre-step` 提醒从未注册 —— 重启后表现为「完全失效」。v0.2.1 去掉了这条依赖。
- **v0.2.2**：针对「提醒已注入、模型仍用英文思考」的会话（如 `session-75314568`，`provider=workg`，reminder 在 seq 467、之后 seq 471 仍是 9635 字符英文 reasoning），把措辞升级为中英双语硬性要求，并新增开头段 order 50；明确要求不要模仿历史消息里的英文思考。
- `engines.dsh: "^0.2.2-rc.3 || ^0.3.0-rc.2"`（注意：`>=0.2.2-rc.3 <0.4.0` 这种写法按 semver prerelease 规则匹配不到 `0.3.0-rc.2`）。

## 挂载

profile `cordis.patch.yml` 末尾：

```yaml
- insert:
    - id: dsh-thinking-zh
      name: "file:///D:/Deepseek/plugins/dsh-thinking-zh/index.js"
```

改完需要**重启 DSH Desktop**（profile patch 在进程启动时 compose）。

## 自检

必须在 DSH 自带的 Electron 运行时下执行（0.2 时代是 asar，普通 node 读不了；0.3 解包后同样建议用该运行时以保持环境一致）：

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
& $env:DSH_NODE_EXECUTABLE "D:\Deepseek\plugins\dsh-thinking-zh\test\verify.mjs"
```

需要 `DSH_INSTALL_DIR` 与 `DSH_PROFILE_DIR`（DSH 会话内已自带）。退出码 0 = 全部通过。

## License

[MIT](./LICENSE) © 2026 shenqidehu
