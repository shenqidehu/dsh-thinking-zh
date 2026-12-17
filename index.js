/* ============================================================================
 * dsh-thinking-zh v0.2.1 — 让模型的思考过程(reasoning / thinking)使用简体中文
 * ----------------------------------------------------------------------------
 * 双层注入:
 *
 * 1) 系统提示段(全局静态 section,order 10300,排在 first-party 之后)
 *    - 对非 complete 模式的 preset(standard / ptc / minimal / cordis 等)生效。
 *    - 静态文本,不含插值,不破坏前缀缓存。
 *
 * 2) 每轮短提醒(user-role 的 <system-reminder>)
 *    - 通过 agent/pre-step 在「有用户输入或子代理消息」的步骤末尾追加一条短提醒。
 *    - 解决两类失效:
 *      a) 某些 preset(如 chat)的 persona 用 complete:true 独占系统提示,
 *         第 1 层会被整体丢弃 —— 提醒是 user 消息,不受 complete 影响。
 *      b) 模型在长会话 / 英文任务里偶尔忘记 system prompt 的约束 —— 每轮重新提醒。
 *    - 只在有新输入时追加,工具结果步骤不追加;追加型,不破坏已有前缀缓存。
 *
 * v0.2.1 修复:0.2.0 通过 process.env.DSH_INSTALL_DIR 解析 @deepseek-ai/dsh-llm 的
 * createUserMessage,但 Host 主进程没有这个环境变量(它只由 dsh-shell-env 注入到
 * 工具子进程),导致 createUserMessage 为 null、整个 pre-step 提醒从未注册 ——
 * 表现为「重启后完全失效」。现在改为自己构造 user 消息(等价于 createUserMessage:
 * structuredClone + randomUUID + deepFreeze),不依赖任何环境变量或外部包。
 * ========================================================================== */

import { randomUUID } from 'node:crypto'

export const name = 'dsh-thinking-zh'

export const inject = ['systemPrompt']

const SECTION_NAME = 'deployment:thinking-language'
const SECTION_ORDER = 10300

const TEXT = `## 思考语言

你的内部思考过程(reasoning / thinking)必须始终使用简体中文书写,包括分析、推理、试错、计划与自检;代码、命令、标识符、文件路径、日志与引用原文保持原样,不要翻译。

这条要求只约束思考过程,不改变回答语言:回答仍跟随用户当前使用的语言。`

const REMINDER_KIND = 'thinking-zh'
const REMINDER_TEXT = '思考语言提醒:你的内部思考过程(reasoning / thinking)必须始终使用简体中文;代码、命令、标识符、文件路径、日志与引用原文保持原样。回答语言不变。'

function deepFreeze(value) {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const key of Object.keys(value)) deepFreeze(value[key])
  }
  return value
}

/** 等价于 @deepseek-ai/dsh-llm 的 createUserMessage:不依赖 Host 环境变量。 */
function createUserMessage(input) {
  return deepFreeze({ ...structuredClone(input), role: 'user', id: randomUUID() })
}

function reminderMessage() {
  return createUserMessage({
    content: [{ type: 'text', text: '<system-reminder>\n' + REMINDER_TEXT + '\n</system-reminder>' }],
    source: { kind: REMINDER_KIND, form: 'snapshot', sections: [{ name: REMINDER_KIND, text: REMINDER_TEXT }] },
  })
}

function isNewInput(message) {
  const kind = message && message.source && message.source.kind
  return kind === 'user' || kind === 'agent-message'
}

export function apply(ctx) {
  ctx.systemPrompt.section({
    name: SECTION_NAME,
    order: SECTION_ORDER,
    text: TEXT,
  })

  if (typeof ctx.on !== 'function') return

  ctx.on('agent/pre-step', async ({ signal }, next) => {
    const decision = await next()
    if (!decision || decision.kind !== 'enter' || signal.aborted) return decision
    const messages = Array.isArray(decision.messages) ? decision.messages : []
    if (!messages.some(isNewInput)) return decision
    return { ...decision, messages: messages.concat(reminderMessage()) }
  }, { prepend: true })
}
