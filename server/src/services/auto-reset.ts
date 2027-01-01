import { config } from '../config'
import { crm } from '../crm'
import { db } from '../db'
import { resetDemo } from './demo'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

export const autoResetMinutes = crm.mode === 'simulated' ? config.demoResetMinutes : 0

/** Reset once changes have gone quiet. Untouched data is refreshed daily, so sample dates like "2 hours ago" stay true. */
export function isResetDue(now: number, lastChange: number | null, lastReset: number, idleMinutes: number) {
  if (lastChange !== null) return now - lastChange >= idleMinutes * MINUTE
  return now - lastReset >= DAY
}

// Visitors may have changed things before a restart, so start by assuming they did.
let lastChange: number | null = Date.now()
let lastReset = Date.now()
let running = false

export function noteChange() {
  lastChange = Date.now()
}

async function reset() {
  running = true
  const before = lastChange
  lastChange = null // Anything saved while this runs counts as a new change.
  try {
    await resetDemo()
    lastReset = Date.now()
    console.log('Restored the sample data.')
  } catch (err) {
    lastChange ??= before ?? 0
    console.error('Could not restore the sample data. Trying again in a minute.', err)
  } finally {
    running = false
  }
}

export async function startAutoReset() {
  if (!autoResetMinutes) return
  if ((await db.project.count({ where: { crmMode: 'simulated' } })) === 0) await reset()
  setInterval(() => {
    if (!running && isResetDue(Date.now(), lastChange, lastReset, autoResetMinutes)) void reset()
  }, Math.min(MINUTE, autoResetMinutes * MINUTE)).unref()
}
