#!/usr/bin/env node
// Builds OKLink Standard-JSON verification payload and verifies ZhenRegistry on Sourcify v2 (Chain 196, keyless)
// and optionally OKLink (when OKLINK_API_KEY is set). Never touches .env or .env.signer.
// Usage: node contracts/scripts/verify-oklink.mjs [--submit]
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { encodeAbiParameters } from 'viem'

const HERE = dirname(fileURLToPath(import.meta.url))
const DEPLOY_DIR = resolve(HERE, '../ignition/deployments/chain-196')
const BUILD_INFO = resolve(DEPLOY_DIR, 'build-info/solc-0_8_28-ac740fc3031e9c804ffd100a30b796cd8296f2fc.json')
const OUT_JSON = resolve(DEPLOY_DIR, 'oklink-standard-json.json')

const CHAIN_ID = 196
const REGISTRY = '0xba2B0feEce41f64cCbf2432c54C425eAdB2C9819'
const DEPLOY_TX = '0x71e05e429b2d9590f78d84530b51179828c3effb159b7bd9defb90b4b3c670a8'
const OWNER = '0x0b81DB635aC8ef39C470fB7431655A8d79BdB82c'
const SIGNER = '0xf293520D4427E6E937E8b1C206b8ACBe26a3f045'
const INITIAL_FEE = 1000000000000000n

const buildInfo = JSON.parse(readFileSync(BUILD_INFO, 'utf8'))
const constructorArgs = encodeAbiParameters(
  [{ type: 'address' }, { type: 'address' }, { type: 'uint256' }],
  [OWNER, SIGNER, INITIAL_FEE],
).slice(2)

const payload = {
  chainShortName: 'XLAYER',
  contractAddress: REGISTRY,
  contractName: 'project/contracts/ZhenRegistry.sol:ZhenRegistry',
  compilerVersion: `v${buildInfo.solcLongVersion}`,
  optimization: true,
  optimizationRuns: 200,
  evmVersion: 'cancun',
  licenseType: 'MIT',
  constructorArguments: constructorArgs,
  sourceCode: JSON.stringify(buildInfo.input),
}

writeFileSync(OUT_JSON, JSON.stringify(payload, null, 2))
console.log('Wrote OKLink payload:', OUT_JSON)
console.log('Contract            :', REGISTRY)
console.log('Compiler            :', payload.compilerVersion)

if (process.argv.includes('--submit')) {
  // 1. Sourcify v2 (keyless, supports X Layer Chain 196)
  const checkRes = await fetch(`https://sourcify.dev/server/v2/contract/${CHAIN_ID}/${REGISTRY}`)
  const existing = await checkRes.json()
  if (existing.match) {
    console.log('Sourcify status     : already verified ->', existing.match)
    console.log('Sourcify repo       :', `https://repo.sourcify.dev/${CHAIN_ID}/${REGISTRY}`)
  } else {
    const verifyRes = await fetch(`https://sourcify.dev/server/v2/verify/${CHAIN_ID}/${REGISTRY}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        stdJsonInput: buildInfo.input,
        compilerVersion: buildInfo.solcLongVersion,
        contractIdentifier: 'project/contracts/ZhenRegistry.sol:ZhenRegistry',
        creationTransactionHash: DEPLOY_TX,
      }),
    })
    const verifyJson = await verifyRes.json()
    console.log('Sourcify submit HTTP:', verifyRes.status, JSON.stringify(verifyJson))
    if (verifyRes.status === 202 && verifyJson.verificationId) {
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => setTimeout(r, 2000))
        const pollRes = await fetch(`https://sourcify.dev/server/v2/verify/${verifyJson.verificationId}`)
        const pollJson = await pollRes.json()
        console.log(`Sourcify poll #${i + 1}    :`, JSON.stringify(pollJson))
        if (pollJson.isJobCompleted) break
      }
      const after = await (await fetch(`https://sourcify.dev/server/v2/contract/${CHAIN_ID}/${REGISTRY}`)).json()
      console.log('Sourcify final match:', after.match ?? 'none', `https://repo.sourcify.dev/${CHAIN_ID}/${REGISTRY}`)
    }
  }

  // 2. OKLink (www.oklink.com)
  const oklinkKey = process.env.OKLINK_API_KEY
  if (oklinkKey) {
    const res = await fetch('https://www.oklink.com/api/v5/explorer/contract/verify-source-code', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'OK-ACCESS-KEY': oklinkKey },
      body: JSON.stringify(payload),
    })
    console.log('OKLink HTTP status  :', res.status)
    console.log('OKLink response     :', await res.text())
  } else {
    console.log('OKLink manual step  : OKLINK_API_KEY not set; upload', OUT_JSON, 'at https://www.oklink.com/xlayer/verify-contract-preliminary')
  }
}
