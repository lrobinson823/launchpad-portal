import { HttpError } from '../errors'
import { postToTopic } from './conversations'
import { getProject, logActivity, startClientClock } from './projects'
import { changeTicket } from './sync'

/** The client approves finished work, or sends it back with notes. HubSpot gets the new status first. */
export async function reviewStep(projectId: string, stepId: string, decision: { approved: boolean; notes: string }) {
  const project = await getProject(projectId)
  const step = project.steps.find((s) => s.id === stepId)
  if (!step?.hubspotProperty) throw new HttpError(404, 'That step was not found')
  if (step.state !== 'in_review') throw new HttpError(409, 'This is not waiting for your review any more')
  if (!decision.approved && !decision.notes) throw new HttpError(422, 'Tell us what to change')

  await changeTicket(
    project.hubspotTicketId, { [step.hubspotProperty]: decision.approved ? 'complete' : 'in_progress' }, 'portal', project.contactName,
  )
  await startClientClock(projectId)
  await logActivity(projectId, project.contactName, `${decision.approved ? 'Approved' : 'Requested changes to'} "${step.title}"`)
  // Notes become a conversation, so staff can reply and resolve them like anything else.
  if (!decision.approved) await postToTopic(projectId, 'client', { subject: `Changes: ${step.title}`, stepId, body: decision.notes })
}
