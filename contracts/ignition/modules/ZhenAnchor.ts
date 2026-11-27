import { buildModule } from '@nomicfoundation/hardhat-ignition/modules'

/** Deploys ZhenAnchor. Parameters: owner and anchorer (see DEPLOY.md). */
export default buildModule('ZhenAnchorModule', (m) => {
  const owner = m.getParameter<string>('owner')
  const anchorer = m.getParameter<string>('anchorer')
  const anchor = m.contract('ZhenAnchor', [owner, anchorer])
  return { anchor }
})
