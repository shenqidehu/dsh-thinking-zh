#!/usr/bin/env node
/**
 * dsh-thinking-zh 自检脚本
 * ----------------------------------------------------------------------------
 * 断言三件事：
 *   1. profile 的 cordis.patch.yml 能被 YAML 解析，且恰有一条 dsh-thinking-zh 挂载行，指向的文件存在；
 *   2. 插件模块导出 name / inject / apply，且 apply() 注册的 section 名与 order 正确；
 *   3. 用官方 @deepseek-ai/dsh-system-prompt 的 SystemPrompt 真实执行 assemble() + renderPrompt()，
 *      渲染结果末尾就是「## 思考语言」段；
 *   4. 通过假 ctx 捕获 agent/pre-step 监听器，验证用户消息 / 子代理消息步骤会追加
 *      「思考语言提醒」user 消息，工具结果步骤 / reject / 已中止步骤不追加。
 *
 * 必须在 DSH 自带的 Electron 运行时下执行（普通 node 读不了 app.asar）：
 *   PowerShell:
 *     $env:ELECTRON_RUN_AS_NODE='1'
 *     & "<DeepSeek Harness.exe>" "D:\Deepseek\plugins\dsh-thinking-zh\test\verify.mjs"
 *   需要 DSH_INSTALL_DIR 与 DSH_PROFILE_DIR 两个环境变量（DSH 会话内已自带）。
 *
 * 退出码：0 = 全部通过，1 = 有失败项，2 = 环境变量缺失。
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const DSH_INSTALL_DIR = process.env.DSH_INSTALL_DIR
const DSH_PROFILE_DIR = process.env.DSH_PROFILE_DIR
if (!DSH_INSTALL_DIR || !DSH_PROFILE_DIR) {
  console.error('FAIL: 需要 DSH_INSTALL_DIR 与 DSH_PROFILE_DIR 环境变量')
  process.exit(2)
}

const req = createRequire(path.join(DSH_INSTALL_DIR, 'package.json'))
const profileReq = createRequire(path.join(DSH_PROFILE_DIR, 'package.json'))

const PLUGIN_FILE = 'D:/Deepseek/plugins/dsh-thinking-zh/index.js'
const SECTION_NAME = 'deployment:thinking-language'
const SECTION_ORDER = 10300
const HEAD_SECTION_NAME = 'deployment:thinking-language-head'
const HEAD_SECTION_ORDER = 50
const TAIL = '回答仍跟随用户当前使用的语言。'
const MUSTACHE = '{{'

const results = []
const check = (name, ok, detail = '') => results.push([name, ok, detail])

async function main() {
  // ---- 1. profile patch ----
  const patchPath = path.join(DSH_PROFILE_DIR, 'cordis.patch.yml')
  const YAML = profileReq('yaml')
  let doc
  try {
    doc = YAML.parse(fs.readFileSync(patchPath, 'utf8'))
    check('profile patch 可解析为数组', Array.isArray(doc), typeof doc)
  } catch (error) {
    check('profile patch 可解析为数组', false, error.message)
    return
  }

  const rows = doc.flatMap((entry) => (entry && Array.isArray(entry.insert) ? entry.insert : []))
  const mine = rows.filter((row) => row && row.id === 'dsh-thinking-zh')
  check('挂载行唯一', mine.length === 1, '实际 ' + mine.length + ' 条')
  check('插件文件存在', fs.existsSync(PLUGIN_FILE), PLUGIN_FILE)

  // ---- 2. 插件模块 ----
  const plugin = await import(pathToFileURL(PLUGIN_FILE).href)
  check('插件 name', plugin.name === 'dsh-thinking-zh', String(plugin.name))
  check('插件 inject 只依赖 systemPrompt', JSON.stringify(plugin.inject) === '["systemPrompt"]', JSON.stringify(plugin.inject))
  check('插件导出 apply', typeof plugin.apply === 'function', typeof plugin.apply)

  let captured = null
  const sections = []
  const handlers = []
  const fakeCtx = {
    systemPrompt: { section: (section) => { sections.push(section); captured = section } },
    on: (event, fn, options) => { handlers.push({ event, fn, options }); return () => {} },
  }
  plugin.apply(fakeCtx)
  const tailSection = sections.find((s) => s.name === SECTION_NAME)
  const headSection = sections.find((s) => s.name === HEAD_SECTION_NAME)
  check('apply 注册了 2 个 section', sections.length === 2, 'count=' + sections.length)
  check('section 名称', tailSection !== undefined, sections.map((s) => s.name).join(','))
  if (tailSection !== undefined) {
    check('section order = ' + SECTION_ORDER, tailSection.order === SECTION_ORDER, String(tailSection.order))
    check('section 文本含「简体中文」', tailSection.text.includes('简体中文'), '')
    check('section 文本无未转义双花括号', !tailSection.text.includes(MUSTACHE), '')
    check('末尾段含英文硬性要求', tailSection.text.includes('MUST be written entirely in Simplified Chinese'), '')
  }
  check('开头段存在且 order = ' + HEAD_SECTION_ORDER, headSection !== undefined && headSection.order === HEAD_SECTION_ORDER, headSection ? String(headSection.order) : 'missing')

  // ---- 2b. 每轮提醒(agent/pre-step) ----
  const preStep = handlers.find((h) => h.event === 'agent/pre-step')
  check('注册了 agent/pre-step 提醒', preStep !== undefined, 'handlers=' + handlers.map((h) => h.event).join(','))
  if (preStep !== undefined) {
    const signal = { aborted: false }
    const userDecision = { kind: 'enter', messages: [{ role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] }] }
    const out = await preStep.fn({ signal }, async () => userDecision)
    check('用户消息步骤追加了提醒', out.messages.length === 2, 'len=' + out.messages.length)
    const added = out.messages[1]
    const text = added && added.content && added.content[0] ? added.content[0].text : ''
    check('提醒为 user 角色', added && added.role === 'user', String(added && added.role))
    check('提醒含「硬性要求」与「简体中文」', text.includes('硬性要求') && text.includes('简体中文'), text.slice(0, 40))
    check('提醒 source.kind = thinking-zh', added && added.source && added.source.kind === 'thinking-zh', String(added && added.source && added.source.kind))

    const agentDecision = { kind: 'enter', messages: [{ role: 'user', source: { kind: 'agent-message' }, content: [] }] }
    const out2 = await preStep.fn({ signal }, async () => agentDecision)
    check('子代理消息步骤也追加提醒', out2.messages.length === 2, 'len=' + out2.messages.length)

    const toolDecision = { kind: 'enter', messages: [{ role: 'user', source: { kind: 'tool-result' }, content: [] }] }
    const out3 = await preStep.fn({ signal }, async () => toolDecision)
    check('工具结果步骤不追加', out3.messages.length === 1, 'len=' + out3.messages.length)

    const rejected = await preStep.fn({ signal }, async () => ({ kind: 'reject' }))
    check('reject 决策原样返回', rejected.kind === 'reject', String(rejected.kind))

    const abortedSignal = { aborted: true }
    const aborted = await preStep.fn({ signal: abortedSignal }, async () => userDecision)
    check('已中止的步骤不追加', aborted.messages.length === 1, 'len=' + aborted.messages.length)
  }

  // ---- 2c. 模拟 Host 进程:没有 DSH_INSTALL_DIR 环境变量时仍要注册提醒 ----
  const savedInstall = process.env.DSH_INSTALL_DIR
  try {
    delete process.env.DSH_INSTALL_DIR
    const fresh = await import(pathToFileURL(PLUGIN_FILE).href + '?noenv=' + Date.now())
    let captured2 = null
    const handlers2 = []
    fresh.apply({
      systemPrompt: { section: (section) => { captured2 = section } },
      on: (event, fn) => { handlers2.push(event); return () => {} },
    })
    check('无 DSH_INSTALL_DIR 仍注册 agent/pre-step', handlers2.includes('agent/pre-step'), handlers2.join(','))
    check('无 DSH_INSTALL_DIR 仍注册 section', captured2 !== null && captured2.name === SECTION_NAME, String(captured2 && captured2.name))
  } finally {
    if (savedInstall !== undefined) process.env.DSH_INSTALL_DIR = savedInstall
  }

  // ---- 3. 真实 assemble + renderPrompt ----
  const { Context } = req('@deepseek-ai/cordis')
  let spPath
  try {
    spPath = req.resolve('@deepseek-ai/dsh-system-prompt')
  } catch {
    spPath = path.join(DSH_INSTALL_DIR, '..', 'dsh-system-prompt', 'lib', 'index.js')
  }
  const sp = await import(pathToFileURL(spPath).href)
  const ctx = new Context()
  const service = new sp.SystemPrompt(ctx, {
    includeHarnessIdentity: true,
    includeRuntimeContext: true,
    personaPrefix: { get: () => '' },
    personaSuffix: { get: () => '' },
  })
  plugin.apply({ systemPrompt: service })
  const assembly = await service.assemble({})
  const rendered = sp.renderPrompt(assembly)

  check('assemble 含该 section', assembly.sections.some((section) => section.name === SECTION_NAME),
    assembly.sections.map((section) => section.name).join(','))
  check('renderPrompt 含「## 思考语言」', rendered.includes('## 思考语言'), '')
  check('开头段渲染在末尾段之前', rendered.indexOf('CRITICAL: Your reasoning MUST be in Simplified Chinese') >= 0 && rendered.indexOf('CRITICAL: Your reasoning MUST be in Simplified Chinese') < rendered.indexOf('## 思考语言(硬性要求)'), '')
  check('该段渲染在末尾', rendered.trimEnd().endsWith(TAIL), JSON.stringify(rendered.trimEnd().slice(-40)))
}

main()
  .catch((error) => {
    console.error('FATAL ' + (error && error.stack ? error.stack : error))
    process.exitCode = 1
  })
  .finally(() => {
    let failed = 0
    for (const [name, ok, detail] of results) {
      console.log((ok ? '✓ ' : '✗ ') + name + (ok || !detail ? '' : ' — ' + detail))
      if (!ok) failed += 1
    }
    if (results.length === 0) {
      console.log('✗ 没有执行任何断言')
      process.exit(1)
    }
    console.log(failed === 0 ? '全部通过 ✓' : failed + ' 项失败')
    if (failed !== 0) process.exit(1)
  })
