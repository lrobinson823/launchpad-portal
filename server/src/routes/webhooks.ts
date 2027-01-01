import { createHash, timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { config } from '../config'
import { HttpError } from '../errors'
import { WORKFLOW_PATH } from '../services/intake'
import { pullTicket, record } from '../services/sync'

export const webhooks = Router()

const digest = (value: string) => createHash('sha256').update(value).digest()

const workflowBody = z.object({ ticketId: z.union([z.string(), z.number()]).transform(String).pipe(z.string().regex(/^\d+$/, 'ticketId must be a HubSpot ticket ID')) })

// Called when a ticket is created, the way a HubSpot workflow would. The call only names the ticket; the
// client and the services they bought are read from the ticket. Repeat calls update the same project.
webhooks.post('/hubspot/workflow', async (req, res) => {
  if (!timingSafeEqual(digest(req.header('x-api-key') ?? ''), digest(config.webhookKey))) throw new HttpError(401, 'Invalid key')
  const { ticketId } = workflowBody.parse(req.body)
  await record('in', ticketId, 'Webhook received', { request: `POST ${WORKFLOW_PATH}`, ticketId })
  const projectId = await pullTicket(ticketId)
  if (!projectId) throw new HttpError(422, 'This ticket has no Launchpad services selected')
  res.json({ projectId, portalUrl: `${config.publicUrl}/portal/${projectId}` })
})
