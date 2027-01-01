import type { Field, Service, Status, Step, StepState, Values } from './types'

export const SERVICE_NAMES: Record<Service, string> = {
  general: 'Every project',
  website: 'Website',
  software: 'Custom software',
  automation: 'Integrations & automations',
}

export const STATE_NAMES: Record<StepState, string> = {
  locked: 'Locked', not_started: 'Not started', in_progress: 'In progress', in_review: 'Ready for review', complete: 'Complete',
}

export const STATUSES: Status[] = ['not_started', 'in_progress', 'in_review', 'complete']

/** Forms and finished work awaiting approval are the client's to do. */
export const isClientTurn = (s: Step) =>
  s.state === 'in_review' || (s.kind === 'form' && (s.state === 'not_started' || s.state === 'in_progress'))

export const WAITING_NAMES = { client: 'Waiting on client', team: 'With our team', nobody: 'Launched' }

export function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} hr ago`
  const days = Math.round(minutes / 1440)
  return days < 30 ? `${days} ${days === 1 ? 'day' : 'days'} ago` : new Date(iso).toLocaleDateString()
}

export const isVisible = (field: Field, values: Values) =>
  !field.showIf || values[field.showIf.field] === field.showIf.equals

export function showAnswer(field: Field, value: unknown) {
  if (value === undefined || value === '') return 'Not answered'
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  // Noon avoids the date shifting a day in time zones behind UTC.
  if (field.type === 'date') return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'long' })
  return String(value)
}
