#!/usr/bin/env node
// Serves a local page where YOU sign two transactions in your own wallet (no key ever touches this repo or this script):
//   1. deploy ZhenAnchor            2. anchor(root, snapshotBlock)
// Each step shows the exact estimated cost (gas x gas price, in OKB) before the wallet is asked to sign.
//
//   node contracts/scripts/compile-anchor.mjs                      # once, after editing ZhenAnchor.sol
//   node contracts/scripts/anchor-deploy-page.mjs [--db apps/web/data/zhen.db] [--port 3399]
//   open http://127.0.0.1:3399
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const { values } = parseArgs({ options: { db: { type: 'string' }, port: { type: 'string', default: '3399' }, contract: { type: 'string' } } })
const build = JSON.parse(readFileSync(resolve(HERE, '../anchor/zhen-anchor-build.json'), 'utf8'))

// Prefill from a snapshot that carries a Merkle tree; the page can also fetch the live root from usezhen.xyz.
let prefill = { root: '', block: '', contract: /^0x[0-9a-fA-F]{40}$/.test(values.contract ?? '') ? values.contract : '' }
if (values.db) {
  const db = new DatabaseSync(resolve(values.db), { readOnly: true })
  const m = (k) => db.prepare('SELECT value FROM meta WHERE key = ?').get(k)?.value ?? ''
  prefill = { ...prefill, root: m('merkle_root'), block: m('merkle_block') }
}

const config = {
  bytecode: build.bytecode,
  bytecodeSha256: createHash('sha256').update(Buffer.from(build.bytecode.slice(2), 'hex')).digest('hex'),
  compiler: build.compilerVersion,
  // Selectors computed with viem: anchor(bytes32,uint64), rootAt(uint64), anchorer()
  sel: { anchor: '0xdb2c4aca', rootAt: '0xeaa38b41', anchorer: '0x84609921', owner: '0x8da5cb5b', setAnchorer: '0x0e0ab0a1' },
  prefill,
}

const PAGE = (nonce) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ZhenAnchor deploy and anchor</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--ink:#111;--mut:#666;--line:#e3e3e3;--acc:#ff5b32;--ok:#1a7f4b;--bad:#b3261e}
@media (prefers-color-scheme:dark){:root{--bg:#121212;--ink:#f2f2f2;--mut:#9a9a9a;--line:#2a2a2a;--ok:#4cc38a;--bad:#ff8a80}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:720px;margin:0 auto;padding:24px 16px 64px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:0 0 8px}
p{margin:6px 0}.mut{color:var(--mut)}code,.mono{font-family:ui-monospace,Consolas,monospace;font-size:13px;overflow-wrap:anywhere}
section{border:1px solid var(--line);border-radius:14px;padding:16px;margin:16px 0}
label{display:block;font-size:13px;color:var(--mut);margin:12px 0 4px}input{width:100%;padding:10px;border:1px solid var(--line);border-radius:10px;background:transparent;color:inherit;font:13px ui-monospace,Consolas,monospace}
button{padding:10px 16px;border:0;border-radius:10px;background:var(--acc);color:#fff;font:600 14px system-ui;cursor:pointer;margin:8px 8px 0 0}
button.sec{background:transparent;color:var(--ink);border:1px solid var(--line)}button:disabled{opacity:.45;cursor:not-allowed}
.cost{border-left:3px solid var(--acc);padding:6px 12px;margin:12px 0;background:rgba(255,91,50,.07)}.ok{color:var(--ok)}.bad{color:var(--bad)}
a{color:inherit}ul{padding-left:18px}
</style></head><body><main>
<h1>ZhenAnchor: deploy and anchor</h1>
<p class="mut">You sign both transactions in your own wallet on X Layer (chain 196). This page never sees a private key. Each step shows its estimated cost before the wallet opens.</p>
<section><h2>0. Wallet</h2><div id="wallets"></div><p id="acct" class="mono mut">Not connected.</p></section>

<section><h2>1. Deploy ZhenAnchor</h2>
<p class="mut">Contract bytecode: <span class="mono" id="bc"></span><br>Compiler <span id="cc"></span>. The same source is verified on Sourcify after deploy.</p>
<label for="owner">Owner (can change the anchorer)</label><input id="owner" placeholder="0x…" spellcheck="false">
<label for="anchorer">Anchorer (the address allowed to call anchor)</label><input id="anchorer" placeholder="0x…" spellcheck="false">
<div class="cost" id="cost1">Connect a wallet to see the cost.</div>
<button id="est1" class="sec" disabled>Estimate cost</button><button id="go1" disabled>Deploy (opens wallet)</button>
<p id="out1"></p></section>

<section><h2>2. Anchor the first root</h2>
<label for="addr">ZhenAnchor address</label><input id="addr" placeholder="0x… (filled after step 1)" spellcheck="false">
<label for="root">Merkle root (bytes32)</label><input id="root" placeholder="0x…" spellcheck="false">
<label for="blk">Snapshot block</label><input id="blk" placeholder="76928093" spellcheck="false">
<button id="fetch" class="sec">Fetch root from usezhen.xyz</button>
<p class="mut">The root must be the one the live site serves for its current snapshot, or the panel will say it does not match. Fetching it needs <code>ZHEN_ANCHOR_ADDRESS</code> set on the site first.</p>
<div class="cost" id="cost2">Fill the fields and connect a wallet to see the cost.</div>
<button id="est2" class="sec" disabled>Check and estimate</button><button id="go2" disabled>Anchor (opens wallet)</button>
<p id="out2"></p></section>

<section><h2>3. Set the anchorer (owner wallet only)</h2>
<p class="mut">Hands the right to call <code>anchor</code> to the dedicated anchorer wallet that refresh.yml uses. Connect your OWNER wallet, then fill in the new anchorer address. The owner keeps the right to change it again. Uses the contract address from step 2.</p>
<label for="newa">New anchorer address</label><input id="newa" placeholder="0x…" spellcheck="false">
<div class="cost" id="cost3">Connect your owner wallet, fill the address, then check.</div>
<button id="est3" class="sec" disabled>Check and estimate</button><button id="go3" disabled>Set anchorer (opens wallet)</button>
<p id="out3"></p></section>
</main>
<script nonce="${nonce}">
const CFG = ${JSON.stringify(config)}
const CHAIN = '0xc4', EXPLORER = 'https://web3.okx.com/explorer/x-layer'
const $ = (id) => document.getElementById(id)
const ADDR = /^0x[0-9a-fA-F]{40}$/, B32 = /^0x[0-9a-fA-F]{64}$/
let provider = null, account = null
const pad = (h, n = 64) => h.replace(/^0x/, '').toLowerCase().padStart(n, '0')
const okb = (wei) => { const s = wei.toString().padStart(19, '0'); return (s.slice(0, -18) + '.' + s.slice(-18)).replace(/0+$/, '').replace(/\\.$/, '.0') }
const gwei = (wei) => (Number(wei) / 1e9).toString()
const say = (el, text, cls) => { el.textContent = text; el.className = cls || '' }
const link = (el, label, path, txt) => { el.replaceChildren(); el.append(label + ' '); const a = document.createElement('a'); a.href = EXPLORER + path; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = txt; el.append(a) }
$('bc').textContent = 'sha256 ' + CFG.bytecodeSha256.slice(0, 16) + '…  (' + (CFG.bytecode.length - 2) / 2 + ' bytes)'
$('cc').textContent = CFG.compiler
$('root').value = CFG.prefill.root; $('blk').value = CFG.prefill.block; $('addr').value = CFG.prefill.contract

const rpc = (method, params = []) => provider.request({ method, params })
async function cost(tx) {
  const [gas, price] = await Promise.all([rpc('eth_estimateGas', [tx]), rpc('eth_gasPrice')])
  const g = BigInt(gas), p = BigInt(price)
  return { gas: g, price: p, wei: g * p, limit: (g * 12n) / 10n }
}
const costText = (c, what) => what + ': estimated gas ' + c.gas + ' x gas price ' + gwei(c.price) + ' gwei = ' + okb(c.wei) + ' OKB. Value sent: 0 OKB. Fee to Zhen: none. The wallet may show a slightly higher cap.'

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
    if (!$('owner').value) $('owner').value = account
    if (!$('anchorer').value) $('anchorer').value = account
    $('est1').disabled = false; $('est2').disabled = false; $('est3').disabled = false
  } catch (e) { say($('acct'), 'Could not connect: ' + (e.message || e), 'bad') }
}

function deployData() {
  const o = $('owner').value.trim(), a = $('anchorer').value.trim()
  if (!ADDR.test(o) || !ADDR.test(a) || /^0x0{40}$/.test(a) || /^0x0{40}$/.test(o)) throw new Error('Owner and anchorer must be non-zero addresses.')
  return CFG.bytecode + pad(o) + pad(a)
}
let est1 = null
$('est1').onclick = async () => {
  try {
    est1 = null; $('go1').disabled = true
    const tx = { from: account, data: deployData() }
    const c = await cost(tx); est1 = { tx, c }
    say($('cost1'), costText(c, 'Deploy'), 'cost'); $('go1').disabled = false
  } catch (e) { say($('cost1'), 'Cannot estimate: ' + (e.message || e), 'cost bad') }
}
async function waitReceipt(hash) {
  for (let i = 0; i < 150; i++) { const r = await rpc('eth_getTransactionReceipt', [hash]); if (r) return r; await new Promise((s) => setTimeout(s, 2000)) }
  throw new Error('Timed out waiting for the receipt; check the transaction on the explorer.')
}
$('go1').onclick = async () => {
  if (!est1) return
  $('go1').disabled = true
  try {
    const hash = await rpc('eth_sendTransaction', [{ ...est1.tx, gas: '0x' + est1.c.limit.toString(16) }])
    link($('out1'), 'Sent. Waiting for confirmation:', '/tx/' + hash, hash)
    const r = await waitReceipt(hash)
    if (r.status !== '0x1') throw new Error('Deploy transaction failed on-chain.')
    $('addr').value = r.contractAddress
    const box = $('out1'); box.className = 'ok'; box.replaceChildren()
    box.append('Deployed at ' + r.contractAddress + ' in block ' + parseInt(r.blockNumber, 16) + '. ')
    const a = document.createElement('a'); a.href = EXPLORER + '/tx/' + hash; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'transaction'; box.append(a)
    const ul = document.createElement('ul'); for (const s of ['ZHEN_ANCHOR_ADDRESS=' + r.contractAddress, 'ZHEN_ANCHOR_FROM_BLOCK=' + parseInt(r.blockNumber, 16)]) { const li = document.createElement('li'); li.className = 'mono'; li.textContent = s; ul.append(li) }
    box.append(document.createElement('br'), 'Public values (not secrets) for the site environment:', ul)
  } catch (e) { say($('out1'), 'Failed: ' + (e.message || e), 'bad'); $('go1').disabled = false }
}

$('fetch').onclick = async () => {
  try {
    const j = await (await fetch('https://usezhen.xyz/api/v1/check?name=80.2.323')).json()
    if (!j.proof) throw new Error('The live site returned no proof yet (anchoring is not configured on it).')
    $('root').value = j.proof.root; $('blk').value = String(j.proof.snapshotBlock)
    say($('cost2'), 'Fetched the live root for snapshot block ' + j.proof.snapshotBlock + '.', 'cost')
  } catch (e) { say($('cost2'), 'Could not fetch: ' + (e.message || e), 'cost bad') }
}
let est2 = null
$('est2').onclick = async () => {
  try {
    est2 = null; $('go2').disabled = true
    const to = $('addr').value.trim(), root = $('root').value.trim(), blk = BigInt($('blk').value.trim())
    if (!ADDR.test(to) || !B32.test(root) || blk <= 0n) throw new Error('Check the address, root (0x + 64 hex) and block.')
    const an = await rpc('eth_call', [{ to, data: CFG.sel.anchorer }, 'latest'])
    if (('0x' + an.slice(-40)).toLowerCase() !== account.toLowerCase()) throw new Error('This wallet is not the anchorer (' + ('0x' + an.slice(-40)) + '). The transaction would revert.')
    const have = await rpc('eth_call', [{ to, data: CFG.sel.rootAt + pad(blk.toString(16)) }, 'latest'])
    if (!/^0x0*$/.test(have)) throw new Error('A root is already anchored for block ' + blk + '.')
    const tx = { from: account, to, data: CFG.sel.anchor + pad(root) + pad(blk.toString(16)) }
    const c = await cost(tx); est2 = { tx, c }
    say($('cost2'), costText(c, 'Anchor') + ' Anchoring root ' + root.slice(0, 12) + '… for snapshot block ' + blk + '.', 'cost'); $('go2').disabled = false
  } catch (e) { say($('cost2'), 'Cannot anchor: ' + (e.message || e), 'cost bad') }
}
$('go2').onclick = async () => {
  if (!est2) return
  $('go2').disabled = true
  try {
    const hash = await rpc('eth_sendTransaction', [{ ...est2.tx, gas: '0x' + est2.c.limit.toString(16) }])
    link($('out2'), 'Sent. Waiting for confirmation:', '/tx/' + hash, hash)
    const r = await waitReceipt(hash)
    if (r.status !== '0x1') throw new Error('Anchor transaction failed on-chain.')
    const box = $('out2'); box.className = 'ok'; box.replaceChildren(); box.append('Anchored in block ' + parseInt(r.blockNumber, 16) + '. ')
    const a = document.createElement('a'); a.href = EXPLORER + '/tx/' + hash; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'transaction'; box.append(a)
  } catch (e) { say($('out2'), 'Failed: ' + (e.message || e), 'bad'); $('go2').disabled = false }
}
let est3 = null
$('est3').onclick = async () => {
  try {
    est3 = null; $('go3').disabled = true
    const to = $('addr').value.trim(), next = $('newa').value.trim()
    if (!ADDR.test(to)) throw new Error('Fill the ZhenAnchor address in step 2 first.')
    if (!ADDR.test(next) || /^0x0{40}$/.test(next)) throw new Error('The new anchorer must be a non-zero address.')
    const ow = '0x' + (await rpc('eth_call', [{ to, data: CFG.sel.owner }, 'latest'])).slice(-40)
    if (ow.toLowerCase() !== account.toLowerCase()) throw new Error('This wallet is not the owner (' + ow + '). Connect the owner wallet.')
    const cur = '0x' + (await rpc('eth_call', [{ to, data: CFG.sel.anchorer }, 'latest'])).slice(-40)
    if (cur.toLowerCase() === next.toLowerCase()) throw new Error('That address is already the anchorer.')
    const tx = { from: account, to, data: CFG.sel.setAnchorer + pad(next) }
    const c = await cost(tx); est3 = { tx, c, next }
    say($('cost3'), costText(c, 'Set anchorer') + ' Anchorer changes from ' + cur + ' to ' + next + '. The old anchorer loses access immediately.', 'cost'); $('go3').disabled = false
  } catch (e) { say($('cost3'), 'Cannot set: ' + (e.message || e), 'cost bad') }
}
$('go3').onclick = async () => {
  if (!est3) return
  $('go3').disabled = true
  try {
    const hash = await rpc('eth_sendTransaction', [{ ...est3.tx, gas: '0x' + est3.c.limit.toString(16) }])
    link($('out3'), 'Sent. Waiting for confirmation:', '/tx/' + hash, hash)
    const r = await waitReceipt(hash)
    if (r.status !== '0x1') throw new Error('The transaction failed on-chain.')
    const now = '0x' + (await rpc('eth_call', [{ to: est3.tx.to, data: CFG.sel.anchorer }, 'latest'])).slice(-40)
    const box = $('out3'); box.className = 'ok'; box.replaceChildren()
    box.append('Anchorer is now ' + now + ' (block ' + parseInt(r.blockNumber, 16) + '). ')
    const a = document.createElement('a'); a.href = EXPLORER + '/tx/' + hash; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'transaction'; box.append(a)
  } catch (e) { say($('out3'), 'Failed: ' + (e.message || e), 'bad'); $('go3').disabled = false }
}
discover()
</script></body></html>`

createServer((req, res) => {
  const nonce = randomBytes(16).toString('base64')
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src https://usezhen.xyz; base-uri 'none'; form-action 'none'`,
    'cache-control': 'no-store',
  })
  res.end(PAGE(nonce))
}).listen(Number(values.port), '127.0.0.1', () => {
  process.stdout.write(`ZhenAnchor deploy page: http://127.0.0.1:${values.port}\n`)
})
