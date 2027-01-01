import { Router } from 'express'
import { z } from 'zod'
import { crm } from '../crm'
import { autoResetMinutes } from '../services/auto-reset'
import { getProject, listProjects, saveForm } from '../services/projects'
import { reviewStep } from '../services/reviews'
import { pushProject } from '../services/sync'
import { conversationRoutes } from './conversations'

export const portal = Router()

// Powers the "view as" picker that stands in for login in this demo.
portal.get('/demo', async (_req, res) => {
  res.json({ mode: crm.mode, resetMinutes: autoResetMinutes, projects: await listProjects() })
})

portal.get('/portal/:id', async (req, res) => {
  // CRM plumbing is for staff only.
  const { hubspotTicketId: _ticket, crmMode: _mode, steps, ...project } = await getProject(req.params.id)
  res.json({ ...project, steps: steps.map(({ hubspotProperty: _property, ...step }) => step) })
})

portal.put('/portal/:id/steps/:stepId', async (req, res) => {
  const { values, submit } = z.object({ values: z.record(z.string(), z.unknown()), submit: z.boolean() }).parse(req.body)
  await saveForm(req.params.id, req.params.stepId, values, submit)
  if (submit) await pushProject(req.params.id)
  res.json({ ok: true })
})

portal.post('/portal/:id/steps/:stepId/review', async (req, res) => {
  const { approved, notes } = z.object({ approved: z.boolean(), notes: z.string().trim().max(4000).default('') }).parse(req.body)
  await reviewStep(req.params.id, req.params.stepId, { approved, notes })
  res.json({ ok: true })
})

portal.use('/portal/:id/conversations', conversationRoutes('client'))
