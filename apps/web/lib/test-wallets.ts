// Wallets that belong to the project and were used to test Zhen's own flows. Their transactions are real and stay in
// the public ledgers, but pages label them so nobody reads them as customer activity. Set ZHEN_TEST_WALLETS (comma
// separated) to change the list; the default is the registry owner wallet that ran the first paid check and badge.
const DEFAULT = ['0x0b81db635ac8ef39c470fb7431655a8d79bdb82c']

export function testWallets(): ReadonlySet<string> {
  const raw = process.env.ZHEN_TEST_WALLETS?.trim()
  const list = raw ? raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : DEFAULT
  return new Set(list)
}

export function isTestWallet(address: string | null | undefined): boolean {
  return !!address && testWallets().has(address.toLowerCase())
}
