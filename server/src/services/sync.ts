import type { Service, StepStatus } from '@prisma/client'
import { config } from '../config'
import { crm } from '../crm'
import type { ClientDetails, CrmTicket } from '../crm/types'
import { db } from '../db'
import { stepsToReopen } from './progress'
import { getProject, logActivity, startClientClock } from './projects'

const SERVICES: Service[] = ['website', 'software', 'automation']
const STATUSES: StepStatus[] = ['not_started', 'in_progress', 'in_review', 'complete']
const SERVICE_WORDS: Record<Service, string> = {
  general: 'General', website: 'Website', software: 'Custom software', automation: 'Integrations & automations',
}
const STATUS_WORDS: Record<StepStatus, string> = { not_started: 'not started', in_progress: 'in progress', in_review: 'ready for review', complete: 'complete' }

export const parseServices = (value: string | null | undefined): Service[] =>
  SERVICES.filter((s) => (value ?? '').split(';').includes(s))

/** Adds a line to the sync log. "hubspot" marks something that happened inside HubSpot itself. */
export function record(direction: 'in' | 'out' | 'hubspot', ticketId: string, summary: string, payload: object, error?: unknown) {
  return db.syncEvent.create({
    data: {
      crmMode: crm.mode, direction, ticketId, summary, payload,
      ok: !error,
      error: error ? (error instanceof Error ? error.message : String(error)) : null,
    },
  })
}

/** Reads a ticket from HubSpot and brings the matching project up to date, creating it if new. */
export async function pullTicket(ticketId: string, known?: CrmTicket, actor = 'HubSpot'): Promise<string | null> {
  let ticket: CrmTicket
  try {
    ticket = known ?? (await crm.getTicket(ticketId))
  } catch (err) {
    await record('in', ticketId, 'Could not read ticket', {}, err)
    throw err
  }
  const services = parseServices(ticket.properties.lp_services)
  if (!services.length) return null

  const details = {
    companyName: ticket.companyName, contactName: ticket.contactName, contactEmail: ticket.contactEmail,
    phone: ticket.phone, website: ticket.website, targetLaunch: ticket.properties.lp_target_launch || null, services,
  }
  const where = { crmMode_hubspotTicketId: { crmMode: crm.mode, hubspotTicketId: ticket.id } }
  const existing = await db.project.findUnique({ where })
  const project = await db.project.upsert({
    where, update: details, create: { ...details, crmMode: crm.mode, hubspotTicketId: ticket.id },
  })
  if (!existing) {
    await logActivity(project.id, 'HubSpot', 'Project created from a new ticket')
    const { services: _services, ...info } = details
    await record('in', ticket.id, 'Client info read from HubSpot', {
      ...Object.fromEntries(Object.entries(info).filter(([, value]) => value)), lp_services: ticket.properties.lp_services,
    })
    await record('in', ticket.id, `Portal created for ${ticket.companyName}`, { products: services.map((s) => SERVICE_WORDS[s]).join(', ') })
  }

  const edited = existing
    ? ([['companyName', 'company name'], ['contactName', 'contact name'], ['contactEmail', 'contact email'], ['phone', 'phone'], ['website', 'website']] as const)
        .filter(([key]) => existing[key] !== details[key])
    : []
  if (edited.length) {
    const summary = `Changed ${edited.map(([, words]) => words).join(', ')}`
    await logActivity(project.id, actor, summary)
    await record('in', ticket.id, `${ticket.companyName}: ${summary}`, Object.fromEntries(edited.map(([key]) => [key, details[key]])))
  }

  // Removed products only hide their steps. Answers are kept in case the product comes back.
  const added = existing ? services.filter((s) => !existing.services.includes(s)) : []
  const removed = existing ? existing.services.filter((s) => !services.includes(s)) : []
  if (added.length || removed.length) {
    const summary = [...added.map((s) => `Added ${SERVICE_WORDS[s]}`), ...removed.map((s) => `Removed ${SERVICE_WORDS[s]}`)].join('. ')
    await logActivity(project.id, actor, summary)
    await record('in', ticket.id, `${ticket.companyName}: ${summary}`, { lp_services: ticket.properties.lp_services })
  }

  const templates = await db.stepTemplate.findMany({ where: { kind: 'status', service: { in: services }, hubspotProperty: { not: null } } })
  for (const step of templates) {
    const value = ticket.properties[step.hubspotProperty!] ?? 'not_started'
    const status = STATUSES.find((s) => s === value)
    if (!status) continue
    const key = { projectId_stepId: { projectId: project.id, stepId: step.id } }
    const current = await db.projectStep.findUnique({ where: key })
    if ((current?.status ?? 'not_started') === status) continue
    const data = { status, completedAt: status === 'complete' ? new Date() : null }
    await db.projectStep.upsert({ where: key, update: data, create: { projectId: project.id, stepId: step.id, ...data } })
    await logActivity(project.id, actor, `"${step.title}" is now ${STATUS_WORDS[status]}`)
    if (status === 'in_review') await startClientClock(project.id)
    await record('in', ticket.id, `${step.title}: ${STATUS_WORDS[status]}`, { [step.hubspotProperty!]: value })
  }

  if (added.length) {
    await startClientClock(project.id)
    const [all, saved] = await Promise.all([db.stepTemplate.findMany(), db.projectStep.findMany({ where: { projectId: project.id } })])
    for (const step of stepsToReopen(services, all, saved)) {
      // Keep the answers but clear tick boxes, so the client approves the new work themselves.
      const ticks = new Set(step.fields.filter((f) => f.type === 'checkbox').map((f) => f.key))
      const values = Object.fromEntries(Object.entries(step.values).filter(([key]) => !ticks.has(key)))
      await db.projectStep.update({
        where: { projectId_stepId: { projectId: project.id, stepId: step.id } },
        data: { status: 'in_progress', completedAt: null, values: values as object },
      })
      await logActivity(project.id, 'Launchpad', `Reopened "${step.title}" because a product was added`)
    }
  }

  await pushProject(project.id, ticket)
  return project.id
}

/**
 * Writes portal progress to the ticket, sending only what changed. The client's work is already
 * saved by the time this runs, so a HubSpot failure is recorded for staff rather than thrown.
 */
export async function pushProject(projectId: string, known?: CrmTicket): Promise<boolean> {
  const project = await getProject(projectId)
  const target = project.steps.map((s) => s.values.target_launch).find((v) => typeof v === 'string')
  const desired: Record<string, string> = {
    lp_progress: String(project.percent),
    lp_last_step: project.lastCompleted ?? '',
    lp_portal_url: `${config.publicUrl}/portal/${project.id}`,
    ...(target ? { lp_target_launch: target as string } : {}),
  }
  let changes = desired
  try {
    const ticket = known ?? (await crm.getTicket(project.hubspotTicketId))
    changes = Object.fromEntries(Object.entries(desired).filter(([k, v]) => (ticket.properties[k] ?? '') !== v))
    if (!Object.keys(changes).length) return true
    await crm.updateTicket(project.hubspotTicketId, changes)
    await record('out', project.hubspotTicketId, `Updated ${project.companyName}: ${project.percent}% complete`, changes)
    return true
  } catch (err) {
    await record('out', project.hubspotTicketId, `Update failed for ${project.companyName}`, changes, err)
    return false
  }
}

/** HubSpot owns purchased products and delivery status, so staff changes are written there first and then read back. */
export async function changeTicket(ticketId: string, properties: Record<string, string>, source: 'portal' | 'hubspot', actor?: string) {
  if (source === 'portal') {
    try {
      await crm.updateTicket(ticketId, properties)
      await record('out', ticketId, 'Staff updated the ticket', properties)
    } catch (err) {
      await record('out', ticketId, 'Staff update failed', properties, err)
      throw err
    }
  } else {
    await crm.updateTicket(ticketId, properties)
  }
  return pullTicket(ticketId, undefined, actor)
}

/** Saves staff edits to a client. HubSpot owns these details, so they go there first and are read back once. */
export async function changeClient(ticketId: string, client: Partial<ClientDetails>, services: Service[] | null, actor: string) {
  const properties: Record<string, string> = services ? { lp_services: services.join(';') } : {}
  const sent = { ...client, ...properties }
  if (!Object.keys(sent).length) return
  try {
    if (Object.keys(client).length) await crm.updateClient(ticketId, client)
    if (services) await crm.updateTicket(ticketId, properties)
    await record('out', ticketId, 'Staff edited client details', sent)
  } catch (err) {
    await record('out', ticketId, 'Staff edit failed', sent, err)
    throw err
  }
  await pullTicket(ticketId, undefined, actor)
}

export async function pullAll() {
  const tickets = await crm.listTickets()
  for (const ticket of tickets) await pullTicket(ticket.id, ticket)
  return tickets.length
}
