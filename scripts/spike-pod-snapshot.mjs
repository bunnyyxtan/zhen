// Spike: snapshot FAB-Genisis netlists + FabX miner records, then group duplicates.
// Read-only. Output: data/pod-snapshot.json
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'

const RPC = 'https://rpc.xlayer.tech'
const PROCESSOR = '0x87BFCa3494Aa228fF589ab9B642143A5e8c8F9a6'
const BATCH = 10 // rpc.xlayer.tech rejects batches above ~10
const SEL = { nextId: '0x61b8ce8c', netlist: '0x3fc4be56' }
const u256 = (n) => BigInt(n).toString(16).padStart(64, '0')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function rpc(body) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const json = await res.json()
    const ok = Array.isArray(body) ? Array.isArray(json) && json.every((x) => x.result) : json.result
    if (ok) return json
    await sleep(500 * (attempt + 1))
  }
  throw new Error('rpc failed after retries')
}

const decodeBytes = (hex) => '0x' + hex.slice(130, 130 + parseInt(hex.slice(66, 130), 16) * 2)

async function readCircuits(nextId) {
  const out = []
  for (let s = 1; s < nextId; s += BATCH) {
    const ids = []
    for (let i = s; i < Math.min(nextId, s + BATCH); i++) ids.push(i)
    const body = ids.map((i) => ({ jsonrpc: '2.0', id: i, method: 'eth_call', params: [{ to: PROCESSOR, data: SEL.netlist + u256(i) }, 'latest'] }))
    const res = await rpc(body)
    for (const r of res) out.push({ id: r.id, netlist: decodeBytes(r.result) })
    await sleep(60)
  }
  return out
}

mkdirSync('data', { recursive: true })
const cache = 'data/fab-netlists.json'
let circuits
if (existsSync(cache)) circuits = JSON.parse(readFileSync(cache, 'utf8'))
else {
  const nextId = parseInt((await rpc({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: PROCESSOR, data: SEL.nextId }, 'latest'] })).result, 16)
  circuits = await readCircuits(nextId)
  writeFileSync(cache, JSON.stringify(circuits))
}

const miners = await (await fetch('https://api.fabx.tech/v1/pod/miners?chainId=196')).json()
writeFileSync('data/fabx-miners.json', JSON.stringify(miners))
const starts = new Map() // circuitId -> [{owner, taskId, block}]
for (const [owner, list] of Object.entries(miners.owners)) {
  for (const m of list) {
    if (m.circuits.toLowerCase() !== PROCESSOR.toLowerCase()) continue
    if (!starts.has(m.circuitId)) starts.set(m.circuitId, [])
    starts.get(m.circuitId).push({ owner, taskId: m.taskId, block: m.block })
  }
}

const groups = new Map()
for (const c of circuits) {
  const h = createHash('sha256').update(c.netlist).digest('hex').slice(0, 16)
  if (!groups.has(h)) groups.set(h, { hash: h, bytes: (c.netlist.length - 2) / 2, ids: [], tasks: new Set(), starts: [] })
  const g = groups.get(h)
  g.ids.push(c.id)
  for (const s of starts.get(c.id) ?? []) {
    g.tasks.add(s.taskId)
    g.starts.push({ circuitId: c.id, ...s })
  }
}

const list = [...groups.values()].map((g) => ({ ...g, tasks: [...g.tasks], starts: g.starts.sort((a, b) => a.block - b.block) }))
const started = list.filter((g) => g.starts.length > 0)
const perTask = new Map()
for (const g of started) for (const t of g.tasks) perTask.set(t, (perTask.get(t) ?? 0) + 1)

console.log({
  circuits: circuits.length,
  unique: list.length,
  dupGroups: list.filter((g) => g.ids.length > 1).length,
  minerOwners: miners.count,
  minerRecordsOnFab: [...starts.values()].reduce((s, a) => s + a.length, 0),
  startedCircuits: starts.size,
  groupsWithStarts: started.length,
  groupsSpanningSeveralTasks: list.filter((g) => g.tasks.length > 1).length,
  tasksCovered: new Set(list.flatMap((g) => g.tasks)).size,
  maxDistinctDesignsForOneTask: Math.max(...perTask.values()),
})
for (const g of [...started].sort((a, b) => b.starts.length - a.starts.length).slice(0, 5)) {
  const owners = new Set(g.starts.map((s) => s.owner))
  console.log(`group ${g.hash} ${g.bytes}B copies=${g.ids.length} starts=${g.starts.length} owners=${owners.size} tasks=${g.tasks} first=#${g.starts[0].circuitId}@${g.starts[0].block} last=@${g.starts.at(-1).block}`)
}
writeFileSync('data/pod-snapshot.json', JSON.stringify({ block: miners.block, groups: list }))
