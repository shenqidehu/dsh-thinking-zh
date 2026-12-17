/* ============================================================================
 * dsh-thinking-zh v0.2.0 — 让模型的思考过程(reasoning / thinking)使用简体中文
 * ----------------------------------------------------------------------------
 * 双层注入,分别堵住「偶尔失效」的两类原因:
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
 * 兼容:DSH 0.2.2-rc.3 起 与 0.3.x(见 package.json engines.dsh)。
 * 第 2 层依赖 @deepseek-ai/dsh-llm 的 createUserMessage;解析不到时静默降级,
 * 只保留第 1 层,不影响插件加载。
 * ========================================================================== */

import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

export const name = 'dsh-thinking-zh'

export const inject = ['systemPrompt']

const SECTION_NAME = 'deployment:thinking-language'
const SECTION_ORDER = 10300

const TEXT = `## 思考语言

你的内部思考过程(reasoning / thinking)必须始终使用简体中文书写,包括分析、推理、试错、计划与自检;代码、命令、标识符、文件路径、日志与引用原文保持原样,不要翻译。

这条要求只约束思考过程,不改变回答语言:回答仍跟随用户当前使用的语言。`

const REMINDER_KIND = 'thinking-zh'
const REMINDER_TEXT = '思考语言提醒:你的内部思考过程(reasoning / thinking)必须始终使用简体中文;代码、命令、标识符、文件路径、日志与引用原文保持原样。回答语言不变。'

let createUserMessage = null
try {
  const installDir = process.env.DSH_INSTALL_DIR
  if (installDir) {
    const req = createRequire(path.join(installDir, 'package.json'))
    const llmPath = req.resolve('@deepseek-ai/dsh-llm')
    const llm = await import(pathToFileURL(llmPath).href)
    if (typeof llm.createUserMessage === 'function') createUserMessage = llm.createUserMessage
  }
} catch (error) {
  console.warn('[dsh-thinking-zh] 每轮提醒不可用(仅保留系统提示段): ' + (error && error.message ? error.message : error))
}

function isNewInput(message) {
  const kind = message && message.source && message.source.kind
  return kind === 'user' || kind === 'agent-message'
}

function reminderMessage() {
  return createUserMessage({
    content: [{ type: 'text', text: '<system-reminder>\n' + REMINDER_TEXT + '\n</system-reminder>' }],
    source: { kind: REMINDER_KIND, form: 'snapshot', sections: [{ name: REMINDER_KIND, text: REMINDER_TEXT }] },
  })
}

export function apply(ctx) {
  ctx.systemPrompt.section({
    name: SECTION_NAME,
    order: SECTION_ORDER,
    text: TEXT,
  })

  if (createUserMessage === null || typeof ctx.on !== 'function') return

  ctx.on('agent/pre-step', async ({ signal }, next) => {
    const decision = await next()
    if (!decision || decision.kind !== 'enter' || signal.aborted) return decision
    const messages = Array.isArray(decision.messages) ? decision.messages : []
    if (!messages.some(isNewInput)) return decision
    return { ...decision, messages: messages.concat(reminderMessage()) }
  }, { prepend: true })
}
