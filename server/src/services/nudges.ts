import { db } from '../db'
import { HttpError } from '../errors'
import { postToTopic } from './conversations'
import { isClientTurn } from './progress'
import { getProject, logActivity, STAFF_NAME } from './projects'

const WAIT_MS = 24 * 3_600_000

/** Messages a client about the next thing we need from them, at most once a day. */
export async function nudge(projectId: string) {
  const project = await getProject(projectId)
  const step = project.steps.find(isClientTurn)
  if (!step) throw new HttpError(409, 'This client has nothing to do right now')

  // Claims the nudge in one write, so two quick clicks can't send two messages.
  const claimed = await db.project.updateMany({
    where: { id: projectId, OR: [{ lastNudgedAt: null }, { lastNudgedAt: { lt: new Date(Date.now() - WAIT_MS) } }] },
    data: { lastNudgedAt: new Date() },
  })
  if (!claimed.count) throw new HttpError(409, 'This client was already nudged in the last day')

  const ask = step.state === 'in_review' ? `"${step.title}" is ready for your review` : `we need "${step.title}" from you to keep things moving`
  await postToTopic(projectId, 'staff', {
    subject: `Reminder: ${step.title}`, stepId: step.id,
    body: `Hi ${project.contactName.split(' ')[0]}, just a reminder that ${ask}. Reply here if anything is holding you up.`,
  })
  await logActivity(projectId, STAFF_NAME, `Sent a nudge about "${step.title}"`)
}
