import { configVariable, defineConfig } from 'hardhat/config'
import hardhatToolboxViem from '@nomicfoundation/hardhat-toolbox-viem'

export default defineConfig({
  plugins: [hardhatToolboxViem],
  solidity: { version: '0.8.28', settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'cancun' } },
  networks: {
    // X Layer mainnet. The deployer key lives in the encrypted Hardhat keystore (never in this repo):
    //   npx hardhat keystore set XLAYER_DEPLOYER_KEY
    xlayer: {
      type: 'http',
      chainType: 'l1',
      chainId: 196,
      url: configVariable('XLAYER_RPC_URL'),
      accounts: [configVariable('XLAYER_DEPLOYER_KEY')],
    },
  },
})
