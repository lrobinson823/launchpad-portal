import { Router, type Request } from 'express'
import type { Role } from '@prisma/client'
import { z } from 'zod'
import { markRead, reply, setResolved, startConversation } from '../services/conversations'

const body = z.string().trim().min(1, 'Write a message first').max(4000)
type Params = { id: string; conversationId: string }

/** The same routes for both sides. Mount under a path with an :id project parameter. */
export function conversationRoutes(role: Role) {
  const router = Router({ mergeParams: true })

  router.post('/', async (req: Request, res) => {
    const input = z.object({
      subject: z.string().trim().min(1, 'Add a subject').max(100), body, stepId: z.string().nullish(),
    }).parse(req.body)
    const { id } = await startConversation((req.params as Params).id, role, { ...input, stepId: input.stepId ?? null })
    res.status(201).json({ id })
  })

  router.post('/:conversationId/messages', async (req: Request, res) => {
    const { id, conversationId } = req.params as Params
    await reply(id, conversationId, role, z.object({ body }).parse(req.body).body)
    res.status(201).json({ ok: true })
  })

  router.post('/:conversationId/read', async (req: Request, res) => {
    const { id, conversationId } = req.params as Params
    await markRead(id, conversationId, role)
    res.json({ ok: true })
  })

  router.put('/:conversationId/resolved', async (req: Request, res) => {
    const { id, conversationId } = req.params as Params
    await setResolved(id, conversationId, role, z.object({ resolved: z.boolean() }).parse(req.body).resolved)
    res.json({ ok: true })
  })

  return router
}
