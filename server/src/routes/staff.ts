import { Router } from 'express'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { crm } from '../crm'
import { STATUS_PROPERTIES } from '../crm/properties'
import { db } from '../db'
import { HttpError } from '../errors'
import { resetLimit, ticketLimit } from '../limits'
import { autoResetMinutes } from '../services/auto-reset'
import { makeRoomForClient, resetDemo } from '../services/demo'
import { fieldSchema } from '../services/fields'
import { getProject, listProjects, STAFF_NAME } from '../services/projects'
import { changeClient, changeTicket, pullAll, pullTicket } from '../services/sync'
import { createTicketAndOnboard } from '../services/intake'
import { listInbox } from '../services/conversations'
import { nudge } from '../services/nudges'
import { conversationRoutes } from './conversations'

export const staff = Router()

const status = z.enum(['not_started', 'in_progress', 'in_review', 'complete'])
const phone = z.string().trim().max(40)
const website = z.union([z.string().trim().regex(/^https?:\/\/[^\s.]+\.\S+$/i), z.literal('')], 'Enter a full web address, starting with https://')
const service = z.enum(['website', 'software', 'automation'])

staff.get('/projects', async (_req, res) => {
  res.json(await listProjects())
})

staff.get('/projects/:id', async (req, res) => {
  const project = await getProject(req.params.id)
  const activity = await db.activity.findMany({ where: { projectId: project.id }, orderBy: { createdAt: 'desc' }, take: 50 })
  res.json({ ...project, activity })
})

staff.put('/projects/:id/steps/:stepId/status', async (req, res) => {
  const body = z.object({ status }).parse(req.body)
  const project = await getProject(req.params.id)
  const step = project.steps.find((s) => s.id === req.params.stepId)
  if (!step?.hubspotProperty) throw new HttpError(404, 'That step does not have a delivery status')
  await changeTicket(project.hubspotTicketId, { [step.hubspotProperty]: body.status }, 'portal', STAFF_NAME)
  res.json({ ok: true })
})

// The preview the client opens when reviewing finished work.
staff.put('/projects/:id/steps/:stepId/review-link', async (req, res) => {
  const { link } = z.object({ link: website }).parse(req.body)
  const step = (await getProject(req.params.id)).steps.find((s) => s.id === req.params.stepId)
  if (!step || step.kind !== 'status') throw new HttpError(404, 'That step was not found')
  const key = { projectId: req.params.id, stepId: step.id }
  const values = link ? { review_link: link } : {}
  await db.projectStep.upsert({ where: { projectId_stepId: key }, update: { values }, create: { ...key, values } })
  res.json({ ok: true })
})

staff.post('/projects/:id/nudge', async (req, res) => {
  await nudge(req.params.id)
  res.json({ ok: true })
})

staff.get('/conversations', async (_req, res) => {
  res.json(await listInbox())
})

staff.put('/projects/:id/details', async (req, res) => {
  const input = z.object({
    companyName: z.string().trim().min(1, 'Enter a company name').max(120),
    contactName: z.string().trim().min(1, 'Enter a contact name').max(120),
    contactEmail: z.union([z.email(), z.literal('')], 'Enter a full email address, like name@company.com'),
    phone, website,
    services: z.array(service).min(1, 'Choose at least one product'),
  }).parse(req.body)
  const project = await getProject(req.params.id)
  // Tickets made in HubSpot may have no email yet, but an existing one can't be blanked out.
  if (!input.contactEmail && project.contactEmail) throw new HttpError(422, 'Enter a contact email')

  const client = Object.fromEntries(
    (['companyName', 'contactName', 'contactEmail', 'phone', 'website'] as const).filter((k) => input[k] !== project[k]).map((k) => [k, input[k]]),
  )
  const services = [...new Set(input.services)]
  const sameServices = services.length === project.services.length && services.every((s) => project.services.includes(s))
  await changeClient(project.hubspotTicketId, client, sameServices ? null : services, STAFF_NAME)
  res.json({ ok: true })
})

staff.use('/projects/:id/conversations', conversationRoutes('staff'))

staff.post('/projects/:id/sync', async (req, res) => {
  await pullTicket((await getProject(req.params.id)).hubspotTicketId)
  res.json({ ok: true })
})

// --- Step editor ---

const stepInput = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500),
  active: z.boolean(),
  fields: z.array(fieldSchema).max(20),
}).superRefine(({ fields }, ctx) => {
  const keys = new Set(fields.map((f) => f.key))
  if (keys.size !== fields.length) ctx.addIssue({ code: 'custom', message: 'Two questions share the same key' })
  for (const f of fields) {
    if ((f.type === 'select' || f.type === 'multiselect') && !f.options?.length) {
      ctx.addIssue({ code: 'custom', message: `"${f.label}" needs at least one option` })
    }
    if (f.showIf && !keys.has(f.showIf.field)) {
      ctx.addIssue({ code: 'custom', message: `"${f.label}" depends on a question that was removed` })
    }
  }
})

staff.get('/steps', async (_req, res) => {
  res.json(await db.stepTemplate.findMany({ orderBy: { sortOrder: 'asc' } }))
})

staff.post('/steps', async (req, res) => {
  const { service: forService, atEnd } = z.object({
    service: z.enum(['general', 'website', 'software', 'automation']),
    /** For steps every client gets: after the product steps instead of before them. */
    atEnd: z.boolean().default(false),
  }).parse(req.body)
  const input = stepInput.parse(req.body)
  if (!input.fields.length) throw new HttpError(422, 'Add at least one question')

  // Place it with the steps it belongs to, so clients see it in the same spot staff do.
  const ordered = await db.stepTemplate.findMany({ orderBy: { sortOrder: 'asc' }, select: { id: true, service: true } })
  const firstProduct = ordered.findIndex((s) => s.service !== 'general')
  const lastOfService = ordered.findLastIndex((s) => s.service === forService)
  const at = forService === 'general' && !atEnd && firstProduct >= 0 ? firstProduct : lastOfService >= 0 ? lastOfService + 1 : ordered.length
  const step = await db.$transaction(async (tx) => {
    for (const [i, { id }] of ordered.entries()) {
      await tx.stepTemplate.update({ where: { id }, data: { sortOrder: (i < at ? i + 1 : i + 2) * 10 } })
    }
    return tx.stepTemplate.create({
      data: {
        ...input,
        fields: input.fields as unknown as Prisma.InputJsonValue,
        service: forService, kind: 'form', key: `custom_${Date.now()}`, sortOrder: (at + 1) * 10,
      },
    })
  })
  res.status(201).json(step)
})

staff.put('/steps/order', async (req, res) => {
  const { ids } = z.object({ ids: z.array(z.string()) }).parse(req.body)
  await db.$transaction(ids.map((id, i) => db.stepTemplate.update({ where: { id }, data: { sortOrder: (i + 1) * 10 } })))
  res.json({ ok: true })
})

staff.put('/steps/:id', async (req, res) => {
  const input = stepInput.parse(req.body)
  const step = await db.stepTemplate.findUnique({ where: { id: req.params.id } })
  if (!step) throw new HttpError(404, 'That step was not found')
  if (step.kind === 'form' && !input.fields.length) throw new HttpError(422, 'Add at least one question')
  const fields = step.kind === 'form' ? (input.fields as unknown as Prisma.InputJsonValue) : []
  res.json(await db.stepTemplate.update({ where: { id: step.id }, data: { ...input, fields } }))
})

// --- HubSpot panel ---

staff.get('/crm', async (_req, res) => {
  const [tickets, events, projects] = await Promise.all([
    // Live tickets are read on demand by "Sync now", so opening this page doesn't use up API calls.
    crm.mode === 'simulated' ? crm.listTickets() : [],
    db.syncEvent.findMany({ where: { crmMode: crm.mode }, orderBy: { createdAt: 'desc' }, take: 60 }),
    db.project.findMany({ where: { crmMode: crm.mode }, select: { id: true, hubspotTicketId: true, companyName: true } }),
  ])
  res.json({ mode: crm.mode, tickets, events, projects })
})

staff.post('/crm/tickets', ticketLimit, async (req, res) => {
  const input = z.object({
    companyName: z.string().trim().min(1).max(120),
    contactName: z.string().trim().min(1).max(120),
    contactEmail: z.email(),
    services: z.array(service).min(1),
    phone: phone.default(''),
    website: website.default(''),
    targetLaunch: z.union([z.iso.date(), z.literal('')]).default(''),
  }).parse(req.body)
  await makeRoomForClient(autoResetMinutes > 0)
  const { services, targetLaunch, ...client } = input
  res.status(201).json(await createTicketAndOnboard({
    ...client, properties: { lp_services: [...new Set(services)].join(';'), ...(targetLaunch && { lp_target_launch: targetLaunch }) },
  }))
})

// Plays the part of someone editing the ticket inside HubSpot.
staff.patch('/crm/tickets/:id', async (req, res) => {
  if (crm.mode !== 'simulated') throw new HttpError(409, 'Edit live tickets in HubSpot itself')
  const { property, value } = z.object({ property: z.enum(STATUS_PROPERTIES), value: status }).parse(req.body)
  await changeTicket(req.params.id, { [property]: value }, 'hubspot')
  res.json({ ok: true })
})

staff.post('/crm/sync', async (_req, res) => {
  res.json({ tickets: await pullAll() })
})

staff.post('/reset', resetLimit, async (_req, res) => {
  // One visitor should not be able to wipe what another is doing.
  if (autoResetMinutes) throw new HttpError(403, 'This demo resets itself')
  await resetDemo()
  res.json({ ok: true })
})
