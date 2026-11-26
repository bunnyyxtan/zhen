'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { compileCanvas, designCost, functionalFingerprint, hexToBytes, linkCircuit, netlistId } from '@zhen/core'
import { localize, pick } from '@/lib/lang'
import type { Lang } from '@/lib/lang'

/**
 * Checks an untaped design locally in the browser: compiles a tapeout.net canvas JSON or decodes raw TAP-02 hex
 * with @zhen/core, computes netlistId, behaviour fingerprint and PoD cost client-side, and sends only the hashes.
 */
export function LocalNetlistCheck({ lang }: { lang: Lang }) {
  const t = pick(lang)
  const router = useRouter()
  const [hex, setHex] = useState('')
  const [nIn, setNIn] = useState('2')
  const [nOut, setNOut] = useState('1')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  function runLocal(bytes: Uint8Array, ins: number, outs: number): void {
    const id = netlistId(bytes, ins, outs)
    const params = new URLSearchParams()
    try {
      const circuit = linkCircuit(bytes, ins, outs)
      const fp = functionalFingerprint(circuit)
      if (fp.kind !== 'too-large') params.set('fpHash', fp.hash)
      const dc = designCost(circuit)
      if (dc) params.set('cost', String(dc.cost))
    } catch {
      // REF netlists cannot be linked offline without their targets; exact netlistId check still runs.
    }
    const qs = params.toString()
    router.push(localize(lang, `/n/${id}${qs ? `?${qs}` : ''}`))
  }

  async function onFile(file: File | undefined): Promise<void> {
    if (!file) return
    setError(undefined)
    setBusy(true)
    try {
      const raw = JSON.parse(await file.text()) as unknown
      const compiled = compileCanvas(raw)
      runLocal(compiled.netlist, compiled.nIn, compiled.nOut)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not read this canvas file.', '无法读取这个画布文件。'))
      setBusy(false)
    }
  }

  function onHexSubmit(e: React.FormEvent): void {
    e.preventDefault()
    setError(undefined)
    const ins = Number(nIn)
    const outs = Number(nOut)
    if (!Number.isInteger(ins) || ins < 0 || !Number.isInteger(outs) || outs < 1) {
      setError(t('Give valid input (>= 0) and output (>= 1) pin counts.', '请填写有效的输入（>= 0）和输出（>= 1）引脚数。'))
      return
    }
    try {
      const bytes = hexToBytes(hex.trim())
      if (bytes.length === 0) throw new Error(t('Paste TAP-02 netlist hex bytes.', '请粘贴 TAP-02 网表十六进制字节。'))
      setBusy(true)
      runLocal(bytes, ins, outs)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Invalid netlist hex.', '网表十六进制格式无效。'))
      setBusy(false)
    }
  }

  return (
    <details className="ck3__local">
      <summary>{t('Check an untaped design (canvas JSON or raw netlist hex)', '检查未流片的设计（画布 JSON 或原始网表十六进制）')}</summary>
      <div className="ck3__local-body">
        <p className="ck3__local-note">
          {t(
            'Runs locally in your browser with @zhen/core. Raw design bytes never leave your device; only the hashes are checked against X Layer.',
            '通过 @zhen/core 在浏览器本地运行。原始设计字节不会离开你的设备，只有哈希会与 X Layer 索引比对。',
          )}
        </p>
        <label className="ck3__file">
          <span>{t('Drop or choose a tapeout-circuit.json export', '拖入或选择 tapeout-circuit.json 导出文件')}</span>
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => {
              void onFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        <form className="ck3__hex" onSubmit={onHexSubmit}>
          <input
            name="hex"
            value={hex}
            onChange={(e) => setHex(e.target.value)}
            placeholder={t('Or paste raw TAP-02 netlist hex (0x00…)', '或粘贴原始 TAP-02 网表十六进制 (0x00…)')}
            autoComplete="off"
            spellCheck={false}
          />
          <input name="nIn" type="number" min={0} max={65535} value={nIn} onChange={(e) => setNIn(e.target.value)} aria-label={t('Inputs', '输入数')} title={t('Inputs', '输入数')} />
          <input name="nOut" type="number" min={1} max={65535} value={nOut} onChange={(e) => setNOut(e.target.value)} aria-label={t('Outputs', '输出数')} title={t('Outputs', '输出数')} />
          <button type="submit" className="btn btn--secondary" disabled={busy}>
            {busy ? t('Hashing…', '计算中…') : t('Hash & check', '哈希并检查')}
          </button>
        </form>
        {error ? (
          <p role="alert" className="ck3__error">
            {error}
          </p>
        ) : null}
      </div>
    </details>
  )
}
