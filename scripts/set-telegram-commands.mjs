/**
 * Registers the bot's command menu with Telegram, so typing "/" lists the commands.
 * One call per language: the default list is English, and Telegram clients set to Chinese get the 中文 list.
 * Needs only TELEGRAM_BOT_TOKEN (environment variable, or apps/web/.env.local). The token is never printed.
 *   node scripts/set-telegram-commands.mjs
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const envPath = resolve(process.cwd(), 'apps/web/.env.local')
if (!process.env.TELEGRAM_BOT_TOKEN && existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = /^\s*TELEGRAM_BOT_TOKEN\s*=\s*(.*)$/.exec(line)
    if (m) process.env.TELEGRAM_BOT_TOKEN = m[1].trim().replace(/^["']|["']$/g, '')
  }
}
const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
if (!token) {
  console.error('Set TELEGRAM_BOT_TOKEN first (environment variable or apps/web/.env.local).')
  process.exit(1)
}

const EN = [
  ['watch', 'Watch a circuit, wallet, processor or name'],
  ['unwatch', 'Stop watching something'],
  ['list', 'Show what you watch'],
  ['digest', 'One daily summary, or each alert as it happens'],
  ['quiet', 'Pause alerts during set UTC hours'],
  ['lang', 'English or 中文'],
  ['test', 'Send a sample alert'],
]
const ZH = [
  ['watch', '关注电路、钱包、处理器或名称'],
  ['unwatch', '取消关注'],
  ['list', '查看关注列表'],
  ['digest', '每日汇总，或有变化就发送'],
  ['quiet', '设置免打扰时段（UTC）'],
  ['lang', '切换语言'],
  ['test', '发送一条示例提醒'],
]

async function set(commands, languageCode) {
  const res = await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      commands: commands.map(([command, description]) => ({ command, description })),
      ...(languageCode ? { language_code: languageCode } : {}),
    }),
  })
  const body = await res.json()
  console.log(`${languageCode ?? 'default (English)'}: ${body.ok ? 'ok' : `failed: ${body.description}`}`)
  return body.ok
}

const ok = (await set(EN)) && (await set(ZH, 'zh'))
process.exit(ok ? 0 : 1)
