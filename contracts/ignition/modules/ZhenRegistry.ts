import { buildModule } from '@nomicfoundation/hardhat-ignition/modules'

/** Deploys ZhenRegistry. Parameters come from ignition/parameters.json (see DEPLOY.md). */
export default buildModule('ZhenRegistryModule', (m) => {
  const owner = m.getParameter<string>('owner')
  const signer = m.getParameter<string>('signer')
  const fee = m.getParameter<bigint>('fee')
  const registry = m.contract('ZhenRegistry', [owner, signer, fee])
  return { registry }
})
