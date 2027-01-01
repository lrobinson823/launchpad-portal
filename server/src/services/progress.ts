import type { ProjectStep, Service, StepTemplate } from '@prisma/client'
import type { Field, Values } from './fields'

export type StepState = 'locked' | 'not_started' | 'in_progress' | 'in_review' | 'complete'

/** Forms and finished work awaiting approval are the client's to do. */
export const isClientTurn = (s: { kind: 'form' | 'status'; state: StepState }) =>
  s.state === 'in_review' || (s.kind === 'form' && (s.state === 'not_started' || s.state === 'in_progress'))

export interface StepView {
  id: string
  key: string
  service: Service
  kind: 'form' | 'status'
  title: string
  description: string
  fields: Field[]
  hubspotProperty: string | null
  state: StepState
  waitingFor: string[]
  values: Values
  /** Keys in `values` that came from the HubSpot ticket, not from the client. */
  prefilled: string[]
  completedAt: Date | null
}

/**
 * Finished sign-offs that no longer hold because a newly added product still has work to do.
 * Call this only when products are added.
 */
export function stepsToReopen(services: Service[], templates: StepTemplate[], saved: Saved[]) {
  return buildSteps(services, templates, saved).steps.filter(
    (s) => s.service === 'general' && s.kind === 'form' && s.state === 'complete' && s.waitingFor.length > 0,
  )
}

type Saved = Pick<ProjectStep, 'stepId' | 'status' | 'values' | 'completedAt'>

/** Works out which steps a project has, what state each is in, and overall progress. */
export function buildSteps(services: Service[], templates: StepTemplate[], saved: Saved[], prefill: Values = {}) {
  const mine = templates
    .filter((t) => t.active && (t.service === 'general' || services.includes(t.service)))
    .sort((a, b) => a.sortOrder - b.sortOrder)
  const savedById = new Map(saved.map((s) => [s.stepId, s]))
  const isDone = (t: StepTemplate) => savedById.get(t.id)?.status === 'complete'

  const steps: StepView[] = mine.map((t) => {
    const row = savedById.get(t.id)
    const waitingFor = mine.filter((other) => t.dependsOn.includes(other.key) && !isDone(other)).map((other) => other.title)
    const status = row?.status ?? 'not_started'
    const fields = t.fields as unknown as Field[]
    // Only until the client first saves the form. After that, their own answers stand.
    const prefilled = row || t.kind !== 'form' ? [] : fields.map((f) => f.key).filter((key) => prefill[key])
    return {
      id: t.id, key: t.key, service: t.service, kind: t.kind, title: t.title, description: t.description,
      fields,
      hubspotProperty: t.hubspotProperty,
      state: status !== 'complete' && waitingFor.length > 0 ? 'locked' : status,
      waitingFor,
      values: (row?.values ?? Object.fromEntries(prefilled.map((key) => [key, prefill[key]]))) as Values,
      prefilled,
      completedAt: row?.completedAt ?? null,
    }
  })

  const done = steps.filter((s) => s.state === 'complete')
  const open = steps.filter((s) => s.state !== 'complete' && s.state !== 'locked')
  const waitingOn: 'client' | 'team' | 'nobody' = open.some(isClientTurn) ? 'client' : open.length ? 'team' : 'nobody'
  const last = [...done].sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0))[0]

  return {
    steps,
    completed: done.length,
    total: steps.length,
    percent: steps.length ? Math.round((done.length / steps.length) * 100) : 0,
    waitingOn,
    lastCompleted: last?.title ?? null,
  }
}
