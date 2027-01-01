import { createHmac, timingSafeEqual } from 'node:crypto'

const MAX_AGE_MS = 5 * 60 * 1000

/** Checks HubSpot's v3 webhook signature: HMAC-SHA256 over method + full URL + raw body + timestamp. */
export function isValidSignature(input: {
  secret: string
  method: string
  url: string
  rawBody: string
  timestamp: string | undefined
  signature: string | undefined
  now?: number
}): boolean {
  const { secret, method, url, rawBody, timestamp, signature, now = Date.now() } = input
  if (!timestamp || !signature) return false
  const age = Math.abs(now - Number(timestamp))
  if (!Number.isFinite(age) || age > MAX_AGE_MS) return false
  const expected = createHmac('sha256', secret).update(method + url + rawBody + timestamp).digest()
  const actual = Buffer.from(signature, 'base64')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
