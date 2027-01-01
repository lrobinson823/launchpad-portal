import { createHash, timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { config } from '../config'
import { isValidSignature } from '../crm/signature'
import { HttpError } from '../errors'
import { WORKFLOW_PATH } from '../services/intake'
import { pullTicket, record } from '../services/sync'

const TICKET_TYPE_ID = '0-5'

const events = z.array(z.object({
  objectId: z.union([z.string(), z.number()]).transform(String),
  subscriptionType: z.string(),
  objectTypeId: z.string().optional(),
}))

export const webhooks = Router()

webhooks.post('/hubspot', async (req, res) => {
  if (!config.hubspotToken || !config.hubspotClientSecret) throw new HttpError(503, 'HubSpot webhooks are not configured')
  const valid = isValidSignature({
    secret: config.hubspotClientSecret,
    method: req.method,
    url: config.publicUrl + req.originalUrl,
    rawBody: req.rawBody ?? '',
    timestamp: req.header('x-hubspot-request-timestamp'),
    signature: req.header('x-hubspot-signature-v3'),
  })
  if (!valid) throw new HttpError(401, 'Invalid signature')

  // Payloads can arrive late or out of order, so use them only as a nudge to re-read the ticket.
  const ticketIds = new Set(
    events.parse(req.body)
      .filter((e) => !e.subscriptionType.endsWith('deletion'))
      .filter((e) => e.subscriptionType.startsWith('ticket.') || e.objectTypeId === TICKET_TYPE_ID)
      .map((e) => e.objectId),
  )
  for (const id of ticketIds) {
    await record('in', id, 'Webhook received', { request: 'POST /webhooks/hubspot', ticketId: id })
    await pullTicket(id)
  }
  res.json({ ok: true })
})

const digest = (value: string) => createHash('sha256').update(value).digest()

const workflowBody = z.object({ ticketId: z.union([z.string(), z.number()]).transform(String).pipe(z.string().regex(/^\d+$/, 'ticketId must be a HubSpot ticket ID')) })

// Called by a HubSpot workflow's "Send a webhook" action. The workflow only names the ticket; the
// client and the services they bought are read from HubSpot. Repeat calls update the same project.
webhooks.post('/hubspot/workflow', async (req, res) => {
  if (!config.hubspotWorkflowKey) throw new HttpError(503, 'Workflow webhooks are not configured')
  if (!timingSafeEqual(digest(req.header('x-api-key') ?? ''), digest(config.hubspotWorkflowKey))) throw new HttpError(401, 'Invalid key')
  const { ticketId } = workflowBody.parse(req.body)
  await record('in', ticketId, 'Webhook received', { request: `POST ${WORKFLOW_PATH}`, ticketId })
  const projectId = await pullTicket(ticketId)
  if (!projectId) throw new HttpError(422, 'This ticket has no Launchpad services selected')
  res.json({ projectId, portalUrl: `${config.publicUrl}/portal/${projectId}` })
})
