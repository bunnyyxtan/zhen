#!/usr/bin/env node
// Serves a local page where YOU sign one transaction in your own browser wallet (no key ever touches this repo or
// this script): ZhenRegistry.revoke(subject, reason) for one fixed badge. Nothing on the page is editable, so what you
// see is exactly what the wallet is asked to sign. The page checks that the connected wallet is the registry owner.
//
//   node contracts/scripts/revoke-badge-page.mjs [--port 3398]
//   open http://127.0.0.1:3398
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { parseArgs } from 'node:util'
import { encodeFunctionData, parseAbi, toFunctionSelector } from 'viem'

const { values } = parseArgs({ options: { port: { type: 'string', default: '3398' } } })

const REGISTRY = '0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819'
const SUBJECT = '0x42793f066a99c59440eddc051e1e0424522a4d1995ff2687730800ac3e650fd9' // Genesis CPU X #8 (8.2.101)
const REASON = "Verdict changed to Caution after the processor's deployer matched a look-alike"
const EXPECTED_OWNER = '0x0b81DB635aC8ef39C470fB7431655A8d79BdB82c'

const abi = parseAbi(['function revoke(bytes32 subject, string reason)'])
const config = {
  registry: REGISTRY,
  subject: SUBJECT,
  reason: REASON,
  expectedOwner: EXPECTED_OWNER,
  data: encodeFunctionData({ abi, functionName: 'revoke', args: [SUBJECT, REASON] }),
  sel: {
    owner: toFunctionSelector('owner()'),
    isVerified: toFunctionSelector('isVerified(bytes32)'),
    badgeOf: toFunctionSelector('badgeOf(bytes32)'),
  },
}

const PAGE = (nonce) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Revoke a Zhen badge</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--ink:#111;--mut:#666;--line:#e3e3e3;--acc:#ff5b32;--ok:#1a7f4b;--bad:#b3261e}
@media (prefers-color-scheme:dark){:root{--bg:#121212;--ink:#f2f2f2;--mut:#9a9a9a;--line:#2a2a2a;--ok:#4cc38a;--bad:#ff8a80}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:720px;margin:0 auto;padding:24px 16px 64px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:0 0 8px}
p{margin:6px 0}.mut{color:var(--mut)}code,.mono{font-family:ui-monospace,Consolas,monospace;font-size:13px;overflow-wrap:anywhere}
section{border:1px solid var(--line);border-radius:14px;padding:16px;margin:16px 0}
dl{display:grid;grid-template-columns:110px 1fr;gap:8px 12px;margin:0}dt{color:var(--mut);font-size:13px}dd{margin:0}
button{padding:10px 16px;border:0;border-radius:10px;background:var(--acc);color:#fff;font:600 14px system-ui;cursor:pointer;margin:8px 8px 0 0}
button.sec{background:transparent;color:var(--ink);border:1px solid var(--line)}button:disabled{opacity:.45;cursor:not-allowed}
.cost{border-left:3px solid var(--acc);padding:6px 12px;margin:12px 0;background:rgba(255,91,50,.07)}.ok{color:var(--ok)}.bad{color:var(--bad)}
a{color:inherit}
</style></head><body><main>
<h1>Revoke a Zhen badge</h1>
<p class="mut">You sign one transaction in your own wallet on X Layer (chain 196). This page never sees a private key. The values below are fixed: they are exactly what the wallet will be asked to sign.</p>

<section><h2>What you are signing</h2>
<dl>
<dt>Contract</dt><dd class="mono" id="v-contract"></dd>
<dt>Function</dt><dd class="mono">revoke(bytes32 subject, string reason)</dd>
<dt>Subject</dt><dd class="mono" id="v-subject"></dd>
<dt>Badge for</dt><dd>Genesis CPU X, circuit #8 (8.2.101)</dd>
<dt>Reason</dt><dd id="v-reason"></dd>
<dt>Value sent</dt><dd>0 OKB</dd>
</dl>
<p class="mut">Revoking is permanent: the contract will refuse to record a badge for this subject again.</p></section>

<section><h2>1. Wallet</h2><div id="wallets"></div><p id="acct" class="mono mut">Not connected.</p></section>

<section><h2>2. Check and sign</h2>
<p id="state" class="mut"></p>
<div class="cost" id="cost">Connect a wallet, then check.</div>
<button id="est" class="sec" disabled>Check owner and estimate cost</button><button id="go" disabled>Revoke (opens wallet)</button>
<p id="out"></p></section>

<section><h2>3. After it confirms</h2>
<p class="mut">The page reads <code>isVerified(subject)</code> from the chain and shows the result. It should be false.</p>
<p id="after" class="mono mut">Waiting for the transaction.</p></section>
</main>
<script nonce="${nonce}">
const CFG = ${JSON.stringify(config)}
const CHAIN = '0xc4', EXPLORER = 'https://web3.okx.com/explorer/x-layer'
const $ = (id) => document.getElementById(id)
let provider = null, account = null, est = null
const say = (el, text, cls) => { el.textContent = text; el.className = cls || '' }
const okb = (wei) => { const s = wei.toString().padStart(19, '0'); return (s.slice(0, -18) + '.' + s.slice(-18)).replace(/0+$/, '').replace(/\\.$/, '.0') }
$('v-contract').textContent = CFG.registry; $('v-subject').textContent = CFG.subject; $('v-reason').textContent = CFG.reason
const rpc = (method, params = []) => provider.request({ method, params })
const call = (data) => rpc('eth_call', [{ to: CFG.registry, data }, 'latest'])
const subjectArg = CFG.subject.slice(2)
const isTrue = (r) => /1$/.test(r) && !/^0x0*$/.test(r)

function discover() {
  const seen = new Map()
  const add = (info, p) => { if (!seen.has(info.uuid)) { seen.set(info.uuid, 1); const b = document.createElement('button'); b.className = 'sec'; b.textContent = 'Connect ' + info.name; b.onclick = () => connect(p); $('wallets').append(b) } }
  window.addEventListener('eip6963:announceProvider', (e) => add(e.detail.info, e.detail.provider))
  window.dispatchEvent(new Event('eip6963:requestProvider'))
  setTimeout(() => { if (!seen.size && window.ethereum) add({ uuid: 'legacy', name: 'browser wallet' }, window.ethereum); if (!seen.size && !window.ethereum) say($('acct'), 'No wallet found. Install or unlock one, then reload.', 'bad') }, 600)
}
async function connect(p) {
  provider = p
  try {
    const accts = await rpc('eth_requestAccounts')
    try { await rpc('wallet_switchEthereumChain', [{ chainId: CHAIN }]) }
    catch (e) { if (e && e.code === 4902) await rpc('wallet_addEthereumChain', [{ chainId: CHAIN, chainName: 'X Layer', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: ['https://rpc.xlayer.tech'], blockExplorerUrls: [EXPLORER] }]); else throw e }
    if ((await rpc('eth_chainId')).toLowerCase() !== CHAIN) throw new Error('Wallet is not on X Layer (196).')
    account = accts[0]
    say($('acct'), 'Connected: ' + account + ' on X Layer (196)', 'ok')
    $('est').disabled = false
    await refreshState()
  } catch (e) { say($('acct'), 'Could not connect: ' + (e.message || e), 'bad') }
}
async function refreshState() {
  try {
    const verified = isTrue(await call(CFG.sel.isVerified + subjectArg))
    say($('state'), 'isVerified(subject) right now: ' + verified + (verified ? ' (this is the stale badge).' : '.'), verified ? '' : 'mut')
    return verified
  } catch (e) { say($('state'), 'Could not read isVerified: ' + (e.message || e), 'bad') }
}
async function waitReceipt(hash) {
  for (let i = 0; i < 150; i++) { const r = await rpc('eth_getTransactionReceipt', [hash]); if (r) return r; await new Promise((s) => setTimeout(s, 2000)) }
  throw new Error('Timed out waiting for the receipt; check the transaction on the explorer.')
}
$('est').onclick = async () => {
  try {
    est = null; $('go').disabled = true
    const owner = '0x' + (await call(CFG.sel.owner)).slice(-40)
    if (owner.toLowerCase() !== account.toLowerCase()) throw new Error('This wallet (' + account + ') is not the registry owner (' + owner + '). Connect the owner wallet.')
    if (owner.toLowerCase() !== CFG.expectedOwner.toLowerCase()) throw new Error('The registry owner (' + owner + ') is not the wallet you named (' + CFG.expectedOwner + '). Stop and check.')
    const tx = { from: account, to: CFG.registry, data: CFG.data }
    const [gas, price] = await Promise.all([rpc('eth_estimateGas', [tx]), rpc('eth_gasPrice')])
    const g = BigInt(gas), p = BigInt(price)
    est = { tx, limit: (g * 12n) / 10n }
    say($('cost'), 'Owner check passed. Estimated gas ' + g + ' x ' + (Number(p) / 1e9) + ' gwei = ' + okb(g * p) + ' OKB. Value sent: 0 OKB. Fee to Zhen: none.', 'cost')
    $('go').disabled = false
  } catch (e) { say($('cost'), 'Cannot revoke: ' + (e.message || e), 'cost bad') }
}
$('go').onclick = async () => {
  if (!est) return
  $('go').disabled = true
  try {
    const hash = await rpc('eth_sendTransaction', [{ ...est.tx, gas: '0x' + est.limit.toString(16) }])
    const out = $('out'); out.replaceChildren('Sent. Waiting for confirmation: ')
    const a = document.createElement('a'); a.href = EXPLORER + '/tx/' + hash; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = hash; out.append(a)
    const r = await waitReceipt(hash)
    if (r.status !== '0x1') throw new Error('The transaction failed on-chain.')
    say($('out'), 'Revoked in block ' + parseInt(r.blockNumber, 16) + '. Transaction: ' + hash, 'ok')
    // The wallet's node can lag a block or two behind the receipt, so re-read for up to ~30 s before calling it unexpected.
    let verified = true
    for (let i = 0; i < 10 && verified; i++) {
      await new Promise((s) => setTimeout(s, 3000))
      verified = isTrue(await call(CFG.sel.isVerified + subjectArg))
      say($('after'), 'Reading isVerified(subject)… ' + verified, 'mono mut')
    }
    say($('after'), 'isVerified(subject) = ' + verified + (verified ? ' (still true after 30 s: check the explorer and the Revoked event)' : ' (as expected)'), verified ? 'mono bad' : 'mono ok')
  } catch (e) { say($('out'), 'Failed: ' + (e.message || e), 'bad'); $('go').disabled = false }
}
discover()
</script></body></html>`

createServer((req, res) => {
  const nonce = randomBytes(16).toString('base64')
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'`,
    'cache-control': 'no-store',
  })
  res.end(PAGE(nonce))
}).listen(Number(values.port), '127.0.0.1', () => {
  process.stdout.write(`Revoke page: http://127.0.0.1:${values.port}\n`)
})
