import { randomBytes } from 'node:crypto'

const hubspotToken = process.env.HUBSPOT_TOKEN?.trim() || null

// Railway sets this once the app has a public domain.
const railwayDomain = process.env.RAILWAY_PUBLIC_DOMAIN?.trim() || null

const wholeNumber = (name: string, fallback: number) => {
  const value = Number(process.env[name]?.trim() || fallback)
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number, 0 or more`)
  return value
}

export const config = {
  port: Number(process.env.PORT ?? 3100),
  publicUrl: (process.env.PUBLIC_URL?.trim() || (railwayDomain ? `https://${railwayDomain}` : 'http://localhost:5180')).replace(/\/$/, ''),
  hubspotToken,
  // The simulator calls this webhook itself, so it gets a throwaway key when none is set.
  hubspotWorkflowKey: process.env.HUBSPOT_WORKFLOW_KEY?.trim() || (hubspotToken ? null : randomBytes(24).toString('hex')),
  /** Restore the sample data after this many minutes without changes. 0 turns it off. On by default only when hosted. */
  demoResetMinutes: wholeNumber('DEMO_RESET_MINUTES', railwayDomain ? 30 : 0),
  /** The header where the host puts each visitor's address, so request limits can tell them apart. */
  clientIpHeader: process.env.CLIENT_IP_HEADER?.trim() || (railwayDomain ? 'x-real-ip' : null),
  hubspotClientSecret: process.env.HUBSPOT_CLIENT_SECRET?.trim() || null,
}
