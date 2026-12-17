/**
 * dsh-thinking-zh — 浏览器半侧
 * ---------------------------------------------------------------------------
 * 手写 client-module bundle（无构建步骤），注册 id 必须等于 package.json 的 name。
 *
 * 注册到插件中心（dsh-plugin-hub）的「使用」页：plugin-hub.usage / order 71。
 *
 * 这个插件是纯 Host 侧、无运行时状态的，所以本页是**静态说明**：
 * 不请求任何接口，也不编造假的状态接口。页面上出现的每个事实都来自
 * index.js（section 名 / order / 文本 / 每轮提醒 / 依赖）与 package.json（版本号）。
 *
 * v0.2.0：新增「每轮短提醒」——通过 agent/pre-step 在有用户输入或子代理消息的
 * 步骤末尾追加一条 user-role 的 <system-reminder>，修复 complete 模式 preset
 * 丢弃系统提示段、以及模型在长会话里偶尔忘记约束的问题。
 */
window.__ModuleLoader__.load({
  id: 'dsh-thinking-zh',
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    var React = require('react')
    var h = React.createElement

    var PANEL_ID = 'dsh-thinking-zh'

    // 以下逐字对齐 D:\Deepseek\plugins\dsh-thinking-zh\index.js，改那边要同步这里。
    var SECTION_NAME = 'deployment:thinking-language'
    var SECTION_ORDER = 10300
    var HEAD_SECTION_NAME = 'deployment:thinking-language-head'
    var HEAD_SECTION_ORDER = 50
    var HEAD_TEXT = '思考语言(硬性要求):你的内部思考过程(reasoning / thinking)必须全部使用简体中文书写,不得用英文进行内部推理。CRITICAL: Your reasoning MUST be in Simplified Chinese — do not reason in English.'
    var INJECTED_TEXT = [
      '## 思考语言(硬性要求)',
      '',
      'CRITICAL: Your internal reasoning / thinking MUST be written entirely in Simplified Chinese (简体中文). Do not use English for reasoning — not even partially.',
      '',
      '你的内部思考过程(reasoning / thinking)必须始终使用简体中文书写,包括分析、推理、试错、计划与自检;代码、命令、标识符、文件路径、日志与引用原文保持原样,不要翻译。历史消息中若出现过英文思考,不要模仿。',
      '',
      '这条要求只约束思考过程,不改变回答语言:回答仍跟随用户当前使用的语言。'
    ].join('\n')
    var REMINDER_KIND = 'thinking-zh'
    var REMINDER_TEXT = '[硬性要求 · MANDATORY] 你的内部思考(reasoning / thinking)必须全部使用简体中文书写,禁止用英文推理,不要模仿历史中的英文思考。CRITICAL: Your entire reasoning MUST be in Simplified Chinese — do not reason in English. 代码、命令、路径与引用原文保持原样;回答语言不变。'

    // 版本号来源：D:\Deepseek\plugins\dsh-thinking-zh\package.json 的 version 字段（0.2.2）。
    // 浏览器半侧拿不到 Host 模块的常量，所以这里写死并注明来源。
    var PLUGIN_VERSION = '0.2.2'

    /* ── CSS ─────────────────────────────────────────────────────────────── */
    var CSS = [
      '.__tz_page{padding:16px 18px 28px;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;font-size:13px;line-height:1.55;color:var(--dsw-alias-label-primary,#e6edf3)}',
      '.__tz_head{display:flex;flex-direction:column;gap:2px}',
      '.__tz_h1{margin:0;font-size:16px;font-weight:600;line-height:1.35}',
      '.__tz_sub{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#8b949e)}',

      '.__tz_card{border:1px solid var(--dsw-alias-border-l2,#30363d);border-radius:10px;background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.02));padding:12px 14px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;min-width:0}',
      '.__tz_title{font-size:11px;font-weight:600;letter-spacing:.08em;color:var(--dsw-alias-label-tertiary,#8b949e)}',

      '.__tz_list{margin:0;padding-left:18px;font-size:12px;line-height:1.8;color:var(--dsw-alias-label-secondary,#9aa4b2)}',
      '.__tz_list strong{color:var(--dsw-alias-label-primary,#e6edf3);font-weight:600}',

      '.__tz_grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:9px 14px}',
      '.__tz_meta{display:flex;flex-direction:column;gap:1px;min-width:0}',
      '.__tz_metaK{font-size:11px;color:var(--dsw-alias-label-tertiary,#8b949e)}',
      '.__tz_metaV{font-size:12.5px;font-family:ui-monospace,Consolas,monospace;color:var(--dsw-alias-label-primary,#e6edf3);word-break:break-all}',

      '.__tz_prompt{margin:0;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2,#30363d);border-radius:8px;background:var(--dsw-alias-bg-layer-3,#1f242d);color:var(--dsw-alias-label-secondary,#9aa4b2);font-family:ui-monospace,Consolas,monospace;font-size:11.5px;line-height:1.75;white-space:pre-wrap;word-break:break-word;box-sizing:border-box;max-width:100%;overflow-wrap:anywhere}',

      '.__tz_hint{font-size:11.5px;line-height:1.7;color:var(--dsw-alias-label-tertiary,#8b949e)}',
      '.__tz_pill{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;font-size:11.5px;padding:3px 10px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2,#30363d);color:var(--dsw-alias-label-secondary,#9aa4b2)}',
      '.__tz_dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-business-primary,#3964fe);flex:none}',
      '.__tz_code{font-family:ui-monospace,Consolas,monospace;font-size:11.5px;padding:1px 5px;border-radius:4px;background:var(--dsw-alias-bg-layer-3,#1f242d);color:var(--dsw-alias-label-secondary,#9aa4b2);word-break:break-all}',
      '.__tz_foot{display:flex;gap:10px;flex-wrap:wrap;font-size:11px;color:var(--dsw-alias-label-tertiary,#8b949e)}',

      '@media (max-width:720px){',
      '.__tz_page{padding:14px 14px 24px}',
      '.__tz_grid{grid-template-columns:1fr}',
      '.__tz_list{padding-left:16px}',
      '}'
    ].join('')

    var STYLE_ID = 'dsh-thinking-zh/panel.css'
    function ensureStyle() {
      if (typeof document === 'undefined') return
      if (document.querySelector('style[data-plugin-css="' + STYLE_ID + '"]') !== null) return
      var tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-thinking-zh'
      tag.dataset.pluginCss = STYLE_ID
      tag.textContent = CSS
      document.head.appendChild(tag)
    }

    /* ── 小工具 ──────────────────────────────────────────────────────────── */
    function meta(key, value) {
      return h('div', { className: '__tz_meta', key: key },
        h('div', { className: '__tz_metaK' }, key),
        h('div', { className: '__tz_metaV' }, value)
      )
    }

    /* ── 使用页（静态说明，无网络请求） ──────────────────────────────────── */
    function UsagePage() {
      return h('div', { className: '__tz_page' },
        h('header', { className: '__tz_head' },
          h('h1', { className: '__tz_h1' }, '中文思考'),
          h('div', { className: '__tz_sub' }, '让模型的内部思考过程（reasoning / thinking）使用简体中文')
        ),

        h('section', { className: '__tz_card' },
          h('div', { className: '__tz_title' }, '这个插件做了什么'),
          h('ul', { className: '__tz_list' },
            h('li', { key: 'a' }, '第一层：往系统提示里插入一个静态段落，模型因此被要求用简体中文思考。'),
            h('li', { key: 'a2' }, '第二层：每当你发来新消息（或子代理收到新消息），在步骤末尾追加一条简短的 ', h('span', { className: '__tz_code' }, '<system-reminder>'), ' 提醒。'),
            h('li', { key: 'b' }, '只约束思考过程，', h('strong', { key: 'b1' }, '不改变回答语言'), '：回答仍跟随你当前使用的语言。'),
            h('li', { key: 'c' }, '代码、命令、标识符、文件路径、日志与引用原文保持原样，不翻译。'),
            h('li', { key: 'd' }, '纯 Host 侧：没有工具、没有服务、没有浏览器 API，也没有运行时状态。'),
            h('li', { key: 'e' }, '文本是静态常量（无时间戳、无插值），追加型提醒不破坏已有前缀缓存。')
          )
        ),

        h('section', { className: '__tz_card' },
          h('div', { className: '__tz_title' }, '第一层：系统提示段'),
          h('div', { className: '__tz_grid' },
            meta('section 名', SECTION_NAME),
            meta('order', String(SECTION_ORDER)),
            meta('开头段', HEAD_SECTION_NAME + ' / order ' + HEAD_SECTION_ORDER),
            meta('注入位置', '开头（紧跟 persona prefix）+ first-party 段之后（末尾）'),
            meta('依赖服务', 'systemPrompt')
          ),
          h('pre', { className: '__tz_prompt' }, INJECTED_TEXT),
          h('div', { className: '__tz_hint' },
            'order 10300 排在 ', h('span', { className: '__tz_code' }, 'deployment:persona-suffix'),
            '（10200）之后，所以这段在系统提示的最末尾。')
        ),

        h('section', { className: '__tz_card' },
          h('div', { className: '__tz_title' }, '第二层：每轮短提醒'),
          h('div', { className: '__tz_grid' },
            meta('消息来源', REMINDER_KIND),
            meta('触发时机', '有用户输入或子代理消息的步骤'),
            meta('载体', 'user 消息里的 <system-reminder>'),
            meta('依赖', 'agent/pre-step（纯 Host，不依赖额外包）')
          ),
          h('pre', { className: '__tz_prompt' }, '<system-reminder>\n' + REMINDER_TEXT + '\n</system-reminder>'),
          h('div', { className: '__tz_hint' },
            '即使某个 preset（如 chat）用 ', h('span', { className: '__tz_code' }, 'complete: true'),
            ' 独占系统提示、把第一层整体丢掉，这条 user 消息提醒仍然会送达模型。工具结果步骤不会重复追加。')
        ),

        h('section', { className: '__tz_card' },
          h('div', { className: '__tz_title' }, '当前状态'),
          h('span', { className: '__tz_pill' },
            h('span', { className: '__tz_dot', 'aria-hidden': 'true' }),
            '插件已加载'
          ),
          h('ul', { className: '__tz_list' },
            h('li', { key: 'a' }, '这个插件没有运行时状态可查：没有状态接口，本页也', h('strong', { key: 'a1' }, '不发起任何请求'),
              '，所以不会给你一个假的「已生效」绿灯。'),
            h('li', { key: 'b' }, '能判断的只有一件事：浏览器半侧和 Host 半侧来自同一个包，本页能显示，说明这个 bundle 已被加载并启用。'),
            h('li', { key: 'c' }, '想确认真的进了系统提示：看任一对话系统提示末尾是否出现「## 思考语言」，或跑插件目录里的 ',
              h('span', { className: '__tz_code' }, 'test/verify.mjs'), '（会同时验证两层注入）。')
          )
        ),

        h('section', { className: '__tz_card' },
          h('div', { className: '__tz_title' }, '怎么关掉它'),
          h('ul', { className: '__tz_list' },
            h('li', { key: 'a' }, '它现在是靠 profile 的 ', h('span', { className: '__tz_code' }, 'cordis.patch.yml'),
              ' 里一条 ', h('span', { className: '__tz_code' }, '- id: dsh-thinking-zh'), ' 挂载行加载的，删掉那一行即可。'),
            h('li', { key: 'b' }, '改完要重启 DSH Desktop：patch 是进程启动时 compose 的，改文件不会热生效。'),
            h('li', { key: 'c' }, '如果以后改成通过插件管理安装（写进 profile 的 package.json 依赖），也可以直接在插件管理里禁用，那种方式立即生效。'),
            h('li', { key: 'd' }, '关掉后系统提示里就不再出现「## 思考语言」这一段，其余行为不变。')
          )
        ),

        h('footer', { className: '__tz_foot' },
          h('span', null, '插件版本 ' + PLUGIN_VERSION + '（来源：package.json）'),
          h('span', null, '本页为静态说明，不查询任何状态接口')
        )
      )
    }

    /* ── 注册 ────────────────────────────────────────────────────────────── */
    function apply(ctx) {
      ensureStyle()
      // 插件中心（dsh-plugin-hub）使用页：order 71，紧跟在「远程服务」（70）之后。
      // 未安装 hub 时 inject 回调永不执行，插件静默降级。
      ctx.slots.inject('plugin-hub.usage', function () {
        return ctx.slots.register(
          { name: 'plugin-hub.usage', id: PANEL_ID, order: 71, label: '中文思考' },
          UsagePage
        )
      })
    }

    exports.apply = apply
    exports.inject = ['slots']
    return module.exports
  }
})
