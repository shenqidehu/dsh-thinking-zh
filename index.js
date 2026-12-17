/* ============================================================================
 * dsh-thinking-zh v0.2.2 — 让模型的思考过程(reasoning / thinking)使用简体中文
 * ----------------------------------------------------------------------------
 * 三层注入,针对「模型偶尔仍用英文思考」的顽固场景(如长会话、英文任务、历史里
 * 已有英文思考):
 *
 * 1) 系统提示开头段(全局静态 section,order 50,紧跟 persona prefix)
 *    - 简短的双语硬性要求,出现在系统提示最前面,模型不易忽略。
 *
 * 2) 系统提示末尾段(全局静态 section,order 10300,排在 first-party 之后)
 *    - 完整说明;对非 complete 模式的 preset(standard / ptc / minimal / cordis 等)生效。
 *    - 静态文本,不含插值,不破坏前缀缓存。
 *
 * 3) 每轮短提醒(user-role 的 <system-reminder>)
 *    - 通过 agent/pre-step 在「有用户输入或子代理消息」的步骤末尾追加。
 *    - 绕过 complete:true preset(如 chat)对系统提示的独占;每轮重新提醒。
 *    - 只在有新输入时追加,工具结果步骤不追加;追加型,不破坏已有前缀缓存。
 *
 * v0.2.1:去掉对 process.env.DSH_INSTALL_DIR / @deepseek-ai/dsh-llm 的依赖
 *         (Host 主进程没有该环境变量,导致提醒从未注册)。
 * v0.2.2:提醒改为中英双语硬性措辞,并新增系统提示开头段;明确要求不要模仿历史
 *         消息中的英文思考。
 * ========================================================================== */

import { randomUUID } from 'node:crypto'

export const name = 'dsh-thinking-zh'

export const inject = ['systemPrompt']

const SECTION_NAME = 'deployment:thinking-language'
const SECTION_ORDER = 10300
const HEAD_SECTION_NAME = 'deployment:thinking-language-head'
const HEAD_SECTION_ORDER = 50

const TEXT = `## 思考语言(硬性要求)

CRITICAL: Your internal reasoning / thinking MUST be written entirely in Simplified Chinese (简体中文). Do not use English for reasoning — not even partially.

你的内部思考过程(reasoning / thinking)必须始终使用简体中文书写,包括分析、推理、试错、计划与自检;代码、命令、标识符、文件路径、日志与引用原文保持原样,不要翻译。历史消息中若出现过英文思考,不要模仿。

这条要求只约束思考过程,不改变回答语言:回答仍跟随用户当前使用的语言。`

const HEAD_TEXT = `思考语言(硬性要求):你的内部思考过程(reasoning / thinking)必须全部使用简体中文书写,不得用英文进行内部推理。CRITICAL: Your reasoning MUST be in Simplified Chinese — do not reason in English.`

const REMINDER_KIND = 'thinking-zh'
const REMINDER_TEXT = '[硬性要求 · MANDATORY] 你的内部思考(reasoning / thinking)必须全部使用简体中文书写,禁止用英文推理,不要模仿历史中的英文思考。CRITICAL: Your entire reasoning MUST be in Simplified Chinese — do not reason in English. 代码、命令、路径与引用原文保持原样;回答语言不变。'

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
    name: HEAD_SECTION_NAME,
    order: HEAD_SECTION_ORDER,
    text: HEAD_TEXT,
  })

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
