import type { Role } from '@prisma/client'
import { crm } from '../crm'
import { db } from '../db'
import { HttpError } from '../errors'
import { getProject, logActivity, STAFF_NAME, startClientClock } from './projects'

async function open(projectId: string, conversationId: string, role: Role) {
  const project = await getProject(projectId)
  const conversation = project.conversations.find((c) => c.id === conversationId)
  if (!conversation) throw new HttpError(404, 'That conversation was not found')
  return { conversation, name: role === 'staff' ? STAFF_NAME : project.contactName }
}

export async function startConversation(projectId: string, role: Role, input: { subject: string; body: string; stepId: string | null }) {
  const project = await getProject(projectId)
  if (input.stepId && !project.steps.some((s) => s.id === input.stepId)) throw new HttpError(404, 'That step was not found')
  if (role === 'client') await startClientClock(projectId)
  return db.conversation.create({
    data: {
      projectId, subject: input.subject, stepId: input.stepId,
      messages: { create: { role, body: input.body, authorName: role === 'staff' ? STAFF_NAME : project.contactName } },
    },
  })
}

/** Adds a reply. Replying to a resolved conversation reopens it, so nothing gets missed. */
export async function reply(projectId: string, conversationId: string, role: Role, body: string) {
  const { conversation, name } = await open(projectId, conversationId, role)
  await db.conversation.update({
    where: { id: conversationId },
    data: { lastMessageAt: new Date(), resolvedAt: null, resolvedBy: null, messages: { create: { role, body, authorName: name } } },
  })
  if (role === 'client') await startClientClock(projectId)
  if (conversation.resolvedAt) await logActivity(projectId, name, `Reopened conversation "${conversation.subject}"`)
}

/** Continues the conversation with this subject and step, or starts it. Keeps repeat notes in one place. */
export async function postToTopic(projectId: string, role: Role, input: { subject: string; stepId: string; body: string }) {
  const existing = await db.conversation.findFirst({ where: { projectId, stepId: input.stepId, subject: input.subject } })
  if (existing) await reply(projectId, existing.id, role, input.body)
  else await startConversation(projectId, role, input)
}

/** Every client's conversations, newest first, for the staff inbox. */
export async function listInbox() {
  const conversations = await db.conversation.findMany({
    where: { project: { crmMode: crm.mode } },
    orderBy: { lastMessageAt: 'desc' },
    take: 200,
    include: {
      project: { select: { id: true, companyName: true } },
      step: { select: { title: true } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      _count: { select: { messages: { where: { role: 'client', readAt: null } } } },
    },
  })
  return conversations.map(({ project, step, messages: [last], _count, ...c }) => ({
    id: c.id, subject: c.subject, resolvedAt: c.resolvedAt, lastMessageAt: c.lastMessageAt,
    projectId: project.id, companyName: project.companyName, stepTitle: step?.title ?? null,
    lastMessage: last ? { role: last.role, authorName: last.authorName, body: last.body } : null,
    unread: _count.messages,
  }))
}

/** Marks the other side's messages as read. */
export async function markRead(projectId: string, conversationId: string, reader: Role) {
  await open(projectId, conversationId, reader)
  await db.message.updateMany({
    where: { conversationId, role: reader === 'staff' ? 'client' : 'staff', readAt: null },
    data: { readAt: new Date() },
  })
}

export async function setResolved(projectId: string, conversationId: string, role: Role, resolved: boolean) {
  const { conversation, name } = await open(projectId, conversationId, role)
  if (!!conversation.resolvedAt === resolved) return
  await db.conversation.update({
    where: { id: conversationId },
    data: { resolvedAt: resolved ? new Date() : null, resolvedBy: resolved ? name : null },
  })
  await logActivity(projectId, name, `${resolved ? 'Resolved' : 'Reopened'} conversation "${conversation.subject}"`)
}
