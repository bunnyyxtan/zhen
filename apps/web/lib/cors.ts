/** Shared CORS and discovery headers so bots, marketplaces, and browser frontends can query Zhen cross-origin. */
export const MACHINE_CORS_HEADERS: Readonly<Record<string, string>> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, OPTIONS',
  'access-control-allow-headers': 'Accept, Content-Type, X-Wallet-Address, X-PAYMENT, PAYMENT-SIGNATURE',
  'access-control-expose-headers':
    'X-Zhen-Block, X-Zhen-Free-Limit, X-Zhen-Free-Remaining, X-Zhen-Free-Reset, X-Zhen-Launch-Mode, PAYMENT-REQUIRED, PAYMENT-RESPONSE, Link',
  link: '</openapi.json>; rel="service-desc", </llms.txt>; rel="help"',
}

export function optionsResponse(): Response {
  return new Response(null, { status: 204, headers: MACHINE_CORS_HEADERS })
}
