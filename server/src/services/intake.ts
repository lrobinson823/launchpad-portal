import { config } from '../config'
import { crm, type NewTicket } from '../crm'
import { HttpError } from '../errors'
import { record } from './sync'

export const WORKFLOW_PATH = '/webhooks/hubspot/workflow'

/**
 * Creates a ticket in the simulated HubSpot, then plays the HubSpot workflow that starts onboarding
 * by making a real HTTP call to the portal's webhook.
 */
export async function createTicketAndOnboard(input: NewTicket) {
  const ticketId = await crm.createTicket(input)
  await record('hubspot', ticketId, `Ticket created for ${input.companyName}`, input.properties)

  const res = await fetch(`http://127.0.0.1:${config.port}${WORKFLOW_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': config.webhookKey },
    body: JSON.stringify({ ticketId }),
    signal: AbortSignal.timeout(10_000),
  })
  const body = (await res.json().catch(() => null)) as { projectId?: string; error?: string } | null
  if (!res.ok || !body?.projectId) throw new HttpError(502, `The webhook failed: ${body?.error ?? `status ${res.status}`}`)
  return { ticketId, projectId: body.projectId }
}
