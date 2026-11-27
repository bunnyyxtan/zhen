// Words for the Telegram bot, in English and Chinese. An alert carries structured facts (variant, facts, sides); the
// sentences are built here so each language reads naturally. Wording follows docs/claims.md: "same bytes", "different
// deployer", never an accusation. Pure functions only: no server access, so tests can import this file.
import { findingZh } from './findings-zh'
import type { WatchAlert } from './watchlist'

export type BotLang = 'en' | 'zh'

export const SEVERITY_WORD: Record<BotLang, Record<WatchAlert['severity'], string>> = {
  en: { info: 'Info', caution: 'Caution', danger: 'Warning' },
  zh: { info: '提示', caution: '注意', danger: '警告' },
}

const num = (n: number | string | undefined): string => (typeof n === 'number' ? n.toLocaleString('en-US') : String(n ?? ''))
const shortAddr = (a: string | null | undefined): string => (!a ? '' : a.length <= 14 ? a : `${a.slice(0, 6)}…${a.slice(-4)}`)

export function pickLang(code: string | null | undefined): BotLang {
  return code?.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

interface Copy {
  readonly headline: string
  /** What happened, one short line each. */
  readonly lines: readonly string[]
  /** One sentence on what it means and what it does not. */
  readonly meaning: string
}

const f = (a: WatchAlert, k: string): string => num(a.facts?.[k])

function side(lang: BotLang, label: string, s: WatchAlert['left']): string {
  const parts = [lang === 'zh' ? s.label.replace(/^Circuit #/, '电路 #') : s.label]
  if (s.block != null) parts.push(lang === 'zh' ? `区块 ${num(s.block)}` : `block ${num(s.block)}`)
  if (s.actor) parts.push(`${lang === 'zh' ? (s.actorLabel === 'Deployer' ? '部署者' : '持有者') : (s.actorLabel ?? 'Holder')} ${shortAddr(s.actor)}`)
  return `${label}${lang === 'zh' ? '：' : ': '}${parts.join(' · ')}`
}

const WATCHING = { en: 'You watch', zh: '你关注的' } as const
const OTHER = { en: 'Other', zh: '对方' } as const
const NEW = { en: 'New', zh: '新的' } as const
const EARLIER = { en: 'Earlier', zh: '更早的' } as const

/** The wording for one alert in one language. */
export function alertCopy(a: WatchAlert, lang: BotLang): Copy {
  const zh = lang === 'zh'
  const L = a.left.label
  const v = a.variant ?? 'generic'

  switch (v) {
    case 'reuse':
      return zh
        ? { headline: `${L} 之后又出现了字节相同的电路`, lines: [`X Layer 上有 ${f(a, 'count')} 个后来的电路带有相同字节。`, side(lang, '最新一个', a.right)], meaning: '字节相同说明设计被复用，不说明原因。' }
        : { headline: `Later circuits carry the same bytes as ${L}`, lines: [`${f(a, 'count')} later circuits on X Layer carry the same bytes.`, side(lang, 'Latest', a.right)], meaning: 'Same bytes show a design was reused. They do not show why.' }
    case 'earlier-origin':
      return zh
        ? { headline: `${L} 与更早的电路字节相同`, lines: [side(lang, WATCHING.zh, a.left), side(lang, EARLIER.zh, a.right)], meaning: '另一个钱包先流片了这些字节。Zhen 只报告先后顺序，不判断意图。' }
        : { headline: `${L} has the same bytes as an earlier circuit`, lines: [side(lang, WATCHING.en, a.left), side(lang, EARLIER.en, a.right)], meaning: 'Another wallet taped out these bytes first. Zhen reports the order, not intent.' }
    case 'live-duplicate':
      return zh
        ? { headline: `出现了与 ${L} 字节相同的新电路`, lines: [side(lang, WATCHING.zh, a.left), side(lang, NEW.zh, a.right)], meaning: '它在最近一次快照之后流片，所以 Zhen 的索引里还没有它。' }
        : { headline: `A new circuit has the same bytes as ${L}`, lines: [side(lang, WATCHING.en, a.left), side(lang, NEW.en, a.right)], meaning: "It was taped out after the latest snapshot, so it is not in Zhen's index yet." }
    case 'task-leader':
      return zh
        ? { headline: `${f(a, 'task')}：电路 #${f(a, 'leader')} 以 C = ${f(a, 'cost')} 领先`, lines: [`目前已有 ${f(a, 'designs')} 个通过测试的设计。`], meaning: '只有成本最低的设计能拿到任务奖励；成本相同时，更早开始的获胜。' }
        : { headline: `${f(a, 'task')}: circuit #${f(a, 'leader')} leads at C = ${f(a, 'cost')}`, lines: [`${f(a, 'designs')} passing designs so far.`], meaning: 'Only the lowest-cost design earns the task bonus. On equal cost, the one that started first wins.' }
    case 'task-live-match':
      return zh
        ? { headline: `${f(a, 'task')}：新电路与通过测试的设计字节相同`, lines: [side(lang, NEW.zh, a.right)], meaning: '它在最近一次快照之后流片，字节与一个通过该任务测试的设计相同。' }
        : { headline: `${f(a, 'task')}: a new circuit matches a passing design`, lines: [side(lang, NEW.en, a.right)], meaning: 'It was taped out after the latest snapshot and has the same bytes as a design that passes this task.' }
    case 'pod-flag':
      return zh
        ? { headline: `${L} 在 FabX 任务上有排名提示`, lines: [`提示：${findingZh(String(a.facts?.flag ?? '')) ?? f(a, 'flag')}`, side(lang, '任务领先者', a.right)], meaning: '成本对比见任务页面。' }
        : { headline: `${L} has a rank notice on its FabX task`, lines: [`Notice: ${f(a, 'flag')}`, side(lang, 'Task leader', a.right)], meaning: 'See the task page for the cost comparison.' }
    case 'name-lookalike':
    case 'name-lookalike-live':
    case 'creator-lookalike-live':
    case 'proc-lookalike-live':
    case 'proc-impersonates': {
      const live = v !== 'name-lookalike' && v !== 'proc-impersonates'
      const name = f(a, 'name') || L
      return zh
        ? {
            headline: `有处理器与 ${name} 同名，但部署者不同`,
            lines: [side(lang, WATCHING.zh, a.left), side(lang, OTHER.zh, a.right), ...(live ? ['它在最近一次快照之后部署。'] : [])],
            meaning: 'TapeOut 上名称可以重复。信任名称前，请先核对部署者地址。',
          }
        : {
            headline: `A processor with the same name as ${name} has a different deployer`,
            lines: [side(lang, WATCHING.en, a.left), side(lang, OTHER.en, a.right), ...(live ? ['It was deployed after the latest snapshot.'] : [])],
            meaning: 'Names can repeat on TapeOut. Check the deployer address before trusting a name.',
          }
    }
    case 'test':
      return zh
        ? { headline: `测试提醒：出现了与 ${L} 字节相同的新电路`, lines: [side(lang, WATCHING.zh, a.left), side(lang, NEW.zh, a.right)], meaning: '这是为检查 Telegram 送达而发送的模拟提醒，不是真实事件。' }
        : { headline: `Test alert: a new circuit has the same bytes as ${L}`, lines: [side(lang, WATCHING.en, a.left), side(lang, NEW.en, a.right)], meaning: 'This is a simulated alert that checks Telegram delivery. It is not a real event.' }
    default:
      return { headline: a.title, lines: [a.why], meaning: a.detail }
  }
}

export const LINK_TEXT: Record<BotLang, string> = { en: 'Open on Zhen', zh: '在 Zhen 中查看' }

export function alertFootnote(a: WatchAlert, lang: BotLang): string {
  const word = SEVERITY_WORD[lang][a.severity]
  return lang === 'zh' ? `${word} · 区块 ${num(a.block)}` : `${word} · block ${num(a.block)}`
}

export function digestTitle(n: number, lang: BotLang): string {
  return lang === 'zh' ? `Zhen 每日摘要：${n} 条提醒` : `Zhen daily summary: ${n} alert${n === 1 ? '' : 's'}`
}

// ---------------------------------------------------------------- bot replies

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const code = (s: string): string => `<code>${esc(s)}</code>`

/** Every reply the bot sends outside an alert, in one language. Values are escaped here; the strings are HTML. */
export function botText(lang: BotLang, siteUrl: string) {
  const zh = lang === 'zh'
  return {
    help: zh
      ? [
          '<b>Zhen 关注提醒机器人</b>',
          '关注的电路、处理器或钱包有变化时，第一时间通知你。',
          '',
          '<b>关注</b>',
          `${code('/watch 1056.2.323')} 关注一个电路`,
          `${code('/watch 0x…')} 关注一个钱包或处理器`,
          `${code('/watch "FAB-Genisis"')} 关注一个名称`,
          `${code('/unwatch 1056.2.323')} 取消关注`,
          `${code('/list')} 查看关注列表（最多 10 个）`,
          '',
          '<b>发送方式</b>',
          `${code('/digest daily')} 每天汇总一次`,
          `${code('/digest instant')} 有变化就发送`,
          `${code('/quiet 22-07')} 这段 UTC 时间内不打扰（${code('/quiet off')} 关闭）`,
          '',
          '<b>其他</b>',
          `${code('/lang')} 切换语言`,
          `${code('/test')} 发送一条示例提醒`,
        ].join('\n')
      : [
          '<b>Zhen watchlist bot</b>',
          'Get a message when something you watch changes.',
          '',
          '<b>Watch</b>',
          `${code('/watch 1056.2.323')} a circuit`,
          `${code('/watch 0x…')} a wallet or processor`,
          `${code('/watch "FAB-Genisis"')} a name`,
          `${code('/unwatch 1056.2.323')} stop watching`,
          `${code('/list')} your watches (up to 10)`,
          '',
          '<b>Delivery</b>',
          `${code('/digest daily')} one summary a day`,
          `${code('/digest instant')} each alert as it happens`,
          `${code('/quiet 22-07')} no alerts during these UTC hours (${code('/quiet off')} to end)`,
          '',
          '<b>More</b>',
          `${code('/lang')} English or 中文`,
          `${code('/test')} send a sample alert`,
        ].join('\n'),
    welcomeTail: zh
      ? `也可以在 <a href="${esc(siteUrl)}/watch">usezhen.xyz/watch</a> 或任意电路页面点击“获取提醒”。`
      : `You can also use <a href="${esc(siteUrl)}/watch">usezhen.xyz/watch</a>, or tap <b>Get alerts</b> on any circuit page.`,
    linkExpired: zh ? '这个链接已过期或无效。请在 Zhen 上重新点击“获取提醒”，或发送 /watch 1056.2.323。' : 'That link has expired or is not valid. Tap <b>Get alerts</b> on Zhen again, or send /watch 1056.2.323.',
    nowWatching: (targets: readonly string[], total: number, cap: number, already: boolean): string =>
      zh
        ? `${already ? '已在关注' : '已添加'} ${targets.map(code).join('、')}。当前关注 <b>${total}/${cap}</b>。`
        : `${already ? 'You already watch' : 'Added'} ${targets.map(code).join(', ')}. <b>${total} of ${cap}</b> used.`,
    capSkipped: (n: number, cap: number): string => (zh ? `有 ${n} 项没有添加：免费版最多关注 ${cap} 个。` : `${n} not added: the free limit is ${cap} watches.`),
    previewHint: zh ? '发送 /test 可预览提醒的样子。' : 'Send /test to preview an alert.',
    watchUsage: zh ? '想关注什么？试试 /watch 1056.2.323、/watch 0x…，或 /watch "FAB-Genisis"。' : 'What should I watch? Try /watch 1056.2.323, /watch 0x… or /watch "FAB-Genisis".',
    watchInvalid: (arg: string): string => (zh ? `无法识别 ${code(arg)}。可以试试 ${code('1056.2.323')}、${code('0x…')} 或 ${code('"FAB-Genisis"')}。` : `I could not read ${code(arg)}. Try ${code('1056.2.323')}, ${code('0x…')} or ${code('"FAB-Genisis"')}.`),
    watchCap: (cap: number): string => (zh ? `已达免费上限（每个聊天 ${cap} 个）。先用 /unwatch 取消一个再添加。` : `You have reached the free limit of ${cap} watches. Remove one with /unwatch first.`),
    watchExists: (arg: string, n: number, cap: number): string => (zh ? `已在关注 ${code(arg)}。当前关注 ${n}/${cap}。` : `You already watch ${code(arg)}. ${n} of ${cap} used.`),
    watchAdded: (label: string, target: string, n: number, cap: number): string =>
      zh ? `开始关注 <b>${esc(label)}</b>（${code(target)}）。当前关注 ${n}/${cap}。
发送 /test 可预览提醒。` : `Watching <b>${esc(label)}</b> (${code(target)}). ${n} of ${cap} used.
Send /test to preview an alert.`,
    unwatchUsage: zh ? '用法：/unwatch 1056.2.323' : 'Usage: /unwatch 1056.2.323',
    unwatchMiss: (arg: string): string => (zh ? `${code(arg)} 不在你的关注列表里。` : `${code(arg)} is not on your watchlist.`),
    unwatchDone: (arg: string, left: number, cap: number): string => (zh ? `已取消关注 ${code(arg)}。当前关注 ${left}/${cap}。` : `Stopped watching ${code(arg)}. ${left} of ${cap} used.`),
    cleared: zh ? '已清空这个聊天的所有关注。' : 'Cleared every watch in this chat.',
    listEmpty: zh ? '关注列表是空的。用 /watch 1056.2.323 添加一个。' : 'Your watchlist is empty. Add one with /watch 1056.2.323.',
    listTitle: (n: number, cap: number): string => (zh ? `<b>关注列表（${n}/${cap}）</b>` : `<b>Your watches (${n}/${cap})</b>`),
    listFooter: (quiet: string | null, mode: 'instant' | 'daily'): string =>
      zh
        ? `免打扰：${quiet ? code(quiet) : '关闭'} · 发送方式：${mode === 'daily' ? '每日摘要' : '即时'}`
        : `Quiet hours: ${quiet ? code(quiet) : 'off'} · Delivery: ${mode === 'daily' ? 'daily summary' : 'instant'}`,
    quietOff: zh ? '已关闭免打扰。' : 'Quiet hours are off.',
    quietUsage: zh ? '用法：/quiet 22-07（UTC 0–23 点），或 /quiet off。' : 'Usage: /quiet 22-07 (UTC hours 0–23), or /quiet off.',
    quietSet: (range: string): string => (zh ? `免打扰时段已设为 ${code(range)}。这段时间的提醒会先排队，结束后发送。` : `Quiet hours set to ${code(range)}. Alerts wait until they end.`),
    digestUsage: zh ? '用法：/digest daily 或 /digest instant。' : 'Usage: /digest daily or /digest instant.',
    digestSet: (mode: 'instant' | 'daily'): string =>
      zh ? (mode === 'daily' ? '已改为每日摘要：每天最多发送一条汇总。' : '已改为即时发送：每条提醒单独发送。') : mode === 'daily' ? 'Switched to a daily summary: at most one message a day.' : 'Switched to instant: each alert is sent on its own.',
    rateLimit: zh ? '指令发得太快了（每分钟最多 12 条），请稍等一下。' : 'Too many commands (12 a minute). Please wait a moment.',
    langPrompt: 'Choose a language · 选择语言',
    langSet: (l: BotLang): string => (l === 'zh' ? '语言已切换为中文。' : 'Language set to English.'),
    langButtons: [['English', '中文']] as const,
  }
}

/** The text a language button sends back. The reply keyboard works with plain messages, so no webhook change is needed. */
export function langFromButton(text: string): BotLang | null {
  const t = text.trim().toLowerCase()
  if (t === 'english' || t === 'en') return 'en'
  if (t === '中文' || t === 'zh' || t === '简体中文') return 'zh'
  return null
}

/** The "/" menu in each language. scripts/set-telegram-commands.mjs registers the same two lists as the defaults. */
export const BOT_COMMANDS: Record<BotLang, readonly (readonly [string, string])[]> = {
  en: [
    ['watch', 'Watch a circuit, wallet, processor or name'],
    ['unwatch', 'Stop watching something'],
    ['list', 'Show what you watch'],
    ['digest', 'One daily summary, or each alert as it happens'],
    ['quiet', 'Pause alerts during set UTC hours'],
    ['lang', 'English or 中文'],
    ['test', 'Send a sample alert'],
  ],
  zh: [
    ['watch', '关注电路、钱包、处理器或名称'],
    ['unwatch', '取消关注'],
    ['list', '查看关注列表'],
    ['digest', '每日汇总，或有变化就发送'],
    ['quiet', '设置免打扰时段（UTC）'],
    ['lang', '切换语言'],
    ['test', '发送一条示例提醒'],
  ],
}
