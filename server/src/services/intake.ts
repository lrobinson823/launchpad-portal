import { config } from '../config'
import { crm } from '../crm'
import type { NewTicket } from '../crm/types'
import { HttpError } from '../errors'
import { pullTicket, record } from './sync'

export const WORKFLOW_PATH = '/webhooks/hubspot/workflow'

/**
 * Creates a ticket and starts onboarding from it. With the simulator, this also plays the HubSpot
 * workflow: it makes a real HTTP call to the same webhook address a live workflow would use.
 */
export async function createTicketAndOnboard(input: NewTicket) {
  const ticketId = await crm.createTicket(input)
  await record('hubspot', ticketId, `Ticket created for ${input.companyName}`, input.properties)
  // A live workflow calls the webhook itself. Reading the ticket here too is safe, because repeats update the same project.
  if (crm.mode === 'live') return { ticketId, projectId: await pullTicket(ticketId) }

  const res = await fetch(`http://127.0.0.1:${config.port}${WORKFLOW_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': config.hubspotWorkflowKey ?? '' },
    body: JSON.stringify({ ticketId }),
    signal: AbortSignal.timeout(10_000),
  })
  const body = (await res.json().catch(() => null)) as { projectId?: string; error?: string } | null
  if (!res.ok || !body?.projectId) throw new HttpError(502, `The webhook failed: ${body?.error ?? `status ${res.status}`}`)
  return { ticketId, projectId: body.projectId }
}
