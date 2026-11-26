/** Shared CORS and discovery headers so AI agents, bots, and browser frontends can query Zhen cross-origin. */
export const MACHINE_CORS_HEADERS: Readonly<Record<string, string>> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, OPTIONS',
  'access-control-allow-headers': 'Accept, Content-Type, X-Payment, Payment-Signature',
  'access-control-expose-headers': 'X-Zhen-Block, X-Payment-Response, Link',
  link: '</openapi.json>; rel="service-desc", </llms.txt>; rel="help"',
}

export function optionsResponse(): Response {
  return new Response(null, { status: 204, headers: MACHINE_CORS_HEADERS })
}
