import type { Project } from '@prisma/client'
import { db } from '../db'
import { crm } from '../crm'
import { HttpError } from '../errors'
import { checkValues, type Values } from './fields'
import { buildSteps, isClientTurn } from './progress'

export const STAFF_NAME = 'Maya Ortiz'

const DAY_MS = 86_400_000
export const QUIET_AFTER_DAYS = 3

/** Whole days a client has gone without doing what we need from them, or null if they aren't quiet. */
export function quietDays(waitingOn: string, waitingSince: Date, now = Date.now()): number | null {
  const days = Math.floor((now - waitingSince.getTime()) / DAY_MS)
  return waitingOn === 'client' && days >= QUIET_AFTER_DAYS ? days : null
}

/** Answers we already have from the HubSpot ticket, by question key. */
function prefillFrom(project: Pick<Project, 'phone' | 'website' | 'targetLaunch'>): Values {
  const { phone, website, targetLaunch } = project
  return {
    phone,
    // HubSpot often stores websites without the https:// our form asks for.
    current_site: website && !/^https?:\/\//i.test(website) ? `https://${website}` : website,
    target_launch: targetLaunch,
  }
}

export const startClientClock = (projectId: string) =>
  db.project.update({ where: { id: projectId }, data: { waitingSince: new Date() } })

export async function listProjects() {
  const [projects, templates] = await Promise.all([
    db.project.findMany({
      where: { crmMode: crm.mode },
      orderBy: { createdAt: 'desc' },
      include: {
        steps: true,
        conversations: { select: { _count: { select: { messages: { where: { role: 'client', readAt: null } } } } } },
      },
    }),
    db.stepTemplate.findMany(),
  ])
  return projects.map(({ steps: saved, conversations, ...project }) => {
    const { steps, ...progress } = buildSteps(project.services, templates, saved)
    const open = steps.filter((s) => s.state !== 'complete' && s.state !== 'locked')
    // A client can have work to do while our team is also busy. Name the step that matches waitingOn.
    const next = open.find(isClientTurn) ?? open[0]
    return { ...project, ...progress, unread: conversations.reduce((sum, c) => sum + c._count.messages, 0), nextStep: next?.title ?? null, quietDays: quietDays(progress.waitingOn, project.waitingSince) }
  })
}

export async function getProject(id: string) {
  const [project, templates] = await Promise.all([
    db.project.findFirst({
      where: { id, crmMode: crm.mode },
      include: {
        steps: true,
        conversations: { orderBy: { lastMessageAt: 'desc' }, include: { messages: { orderBy: { createdAt: 'asc' } } } },
      },
    }),
    db.stepTemplate.findMany(),
  ])
  if (!project) throw new HttpError(404, 'That client is no longer here. The demo may have been reset, so choose another client from the menu at the top.')
  const { steps: saved, ...rest } = project
  const view = buildSteps(project.services, templates, saved, prefillFrom(project))
  return { ...rest, ...view, quietDays: quietDays(view.waitingOn, project.waitingSince), leadName: STAFF_NAME }
}

/** Saves a draft or submits a form step. Returns whether it was submitted. */
export async function saveForm(projectId: string, stepId: string, input: Values, submit: boolean) {
  const project = await getProject(projectId)
  const step = project.steps.find((s) => s.id === stepId)
  if (!step || step.kind !== 'form') throw new HttpError(404, 'That form was not found')
  if (step.state === 'locked') throw new HttpError(409, `This opens after: ${step.waitingFor.join(', ')}`)

  const { values, errors } = checkValues(step.fields, input, submit)
  if (Object.keys(errors).length) throw new HttpError(422, 'Some answers need attention', errors)

  // Saving a draft of an already submitted form must not un-complete it.
  const wasComplete = step.state === 'complete'
  if (wasComplete && !submit) throw new HttpError(409, 'This form is already submitted. Submit again to update it.')
  const data = {
    values: values as object,
    status: submit ? ('complete' as const) : ('in_progress' as const),
    completedAt: submit ? (step.completedAt ?? new Date()) : null,
  }
  await db.projectStep.upsert({
    where: { projectId_stepId: { projectId, stepId } },
    update: data,
    create: { projectId, stepId, ...data },
  })
  await startClientClock(projectId)
  if (submit) await logActivity(projectId, project.contactName, `${wasComplete ? 'Updated' : 'Submitted'} "${step.title}"`)
}

export function logActivity(projectId: string, actor: string, text: string) {
  return db.activity.create({ data: { projectId, actor, text } })
}
