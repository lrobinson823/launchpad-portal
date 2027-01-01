import { createHmac } from 'node:crypto'
import type { Service, StepTemplate } from '@prisma/client'
import { describe, expect, it } from 'vitest'
import { TICKET_PROPERTIES } from '../src/crm/properties'
import { isValidSignature } from '../src/crm/signature'
import { isResetDue } from '../src/services/auto-reset'
import { DEFAULT_STEPS } from '../src/services/default-steps'
import { checkValues, fieldSchema } from '../src/services/fields'
import { quietDays } from '../src/services/projects'
import { buildSteps, stepsToReopen } from '../src/services/progress'

const templates = DEFAULT_STEPS.map((s, i) => ({
  id: s.key, active: true, sortOrder: i, dependsOn: [], hubspotProperty: null, fields: [], ...s,
})) as unknown as StepTemplate[]
const done = (...keys: string[]) => keys.map((stepId) => ({ stepId, status: 'complete' as const, values: {}, completedAt: new Date() }))
const state = (services: Service[], keys: string[], key: string) =>
  buildSteps(services, templates, done(...keys)).steps.find((s) => s.key === key)?.state

describe('progress', () => {
  it('includes only steps for purchased services', () => {
    expect(buildSteps(['software'], templates, []).steps.map((s) => s.key))
      .toEqual(['kickoff', 'team', 'software_requirements', 'software_build', 'signoff'])
  })
  it('locks a step until what it depends on is complete', () => {
    expect(state(['website'], [], 'website_design')).toBe('locked')
    expect(state(['website'], ['website_brief'], 'website_design')).toBe('not_started')
  })
  it('ignores dependencies from services the client did not buy', () => {
    expect(state(['software'], ['software_build'], 'signoff')).toBe('not_started')
    expect(state(['software', 'automation'], ['software_build'], 'signoff')).toBe('locked')
  })
  it('reopens a finished sign-off when an added product still has work', () => {
    const launched = done('kickoff', 'team', 'software_requirements', 'software_build', 'signoff')
    expect(stepsToReopen(['software'], templates, launched)).toEqual([])
    expect(stepsToReopen(['software', 'automation'], templates, launched).map((s) => s.key)).toEqual(['signoff'])
  })
  it('hands work in review to the client', () => {
    const saved = [...done('kickoff', 'team', 'software_requirements'), { stepId: 'software_build', status: 'in_review' as const, values: {}, completedAt: null }]
    const view = buildSteps(['software'], templates, saved)
    expect(view.waitingOn).toBe('client')
    expect(view.steps.find((s) => s.key === 'signoff')?.state).toBe('locked')
  })
  it('pre-fills a form only until the client saves it', () => {
    const prefill = { phone: '555', target_launch: null }
    const kickoff = (saved: Parameters<typeof buildSteps>[2]) => buildSteps(['software'], templates, saved, prefill).steps[0]
    expect(kickoff([])).toMatchObject({ values: { phone: '555' }, prefilled: ['phone'], state: 'not_started' })
    expect(kickoff([{ stepId: 'kickoff', status: 'in_progress', values: {}, completedAt: null }])).toMatchObject({ values: {}, prefilled: [] })
  })
  it('flags a quiet client only when we are waiting on them', () => {
    const now = Date.now(), ago = (days: number) => new Date(now - days * 86_400_000)
    expect(quietDays('client', ago(4), now)).toBe(4)
    expect(quietDays('client', ago(2), now)).toBeNull()
    expect(quietDays('team', ago(9), now)).toBeNull()
  })
  it('knows who the project is waiting on', () => {
    expect(buildSteps(['software'], templates, []).waitingOn).toBe('client')
    expect(buildSteps(['software'], templates, done('kickoff', 'team', 'software_requirements')).waitingOn).toBe('team')
    const finished = buildSteps(['software'], templates, done('kickoff', 'team', 'software_requirements', 'software_build', 'signoff'))
    expect(finished).toMatchObject({ waitingOn: 'nobody', percent: 100 })
  })
})

describe('form answers', () => {
  const fields = DEFAULT_STEPS.find((s) => s.key === 'website_brief')!.fields!
  it('requires a conditional field only when it is shown', () => {
    const base = { pages: ['Home'], look: 'Clean and minimal', copywriting: 'We will' }
    expect(checkValues(fields, { ...base, has_brand: 'Yes' }, true).errors).toHaveProperty('brand_link')
    expect(checkValues(fields, { ...base, has_brand: 'No, we need them' }, true).errors).toEqual({})
  })
  it('drops hidden and unknown answers', () => {
    const { values } = checkValues(fields, { has_brand: 'No, we need them', brand_link: 'https://a.co', extra: 1 }, false)
    expect(values).toEqual({ has_brand: 'No, we need them' })
  })
  it('rejects unlisted options and bad links on submit, but allows them in drafts', () => {
    const bad = { look: 'Other', inspiration: 'nope' }
    expect(checkValues(fields, bad, true).errors).toMatchObject({ look: expect.any(String), inspiration: expect.any(String) })
    expect(checkValues(fields, bad, false).errors).toEqual({})
  })
})

describe('HubSpot', () => {
  const now = 1_800_000_000_000
  const base = { secret: 's', method: 'POST', url: 'https://x.co/webhooks/hubspot', rawBody: '[]', timestamp: String(now), now }
  const signature = createHmac('sha256', 's').update(`POST${base.url}[]${now}`).digest('base64')
  it('accepts a valid signature and rejects tampering or old requests', () => {
    expect(isValidSignature({ ...base, signature })).toBe(true)
    expect(isValidSignature({ ...base, rawBody: '[1]', signature })).toBe(false)
    expect(isValidSignature({ ...base, signature, now: now + 6 * 60_000 })).toBe(false)
    expect(isValidSignature({ ...base, signature: undefined })).toBe(false)
  })
  it('stays within the free account property limit', () => {
    expect(TICKET_PROPERTIES.length).toBeLessThanOrEqual(10)
  })
  it('ships valid default steps', () => {
    for (const s of DEFAULT_STEPS) for (const f of s.fields ?? []) expect(fieldSchema.safeParse(f).success).toBe(true)
  })
})

describe('automatic reset', () => {
  const at = (minutes: number) => minutes * 60_000
  it('waits until changes have stopped for long enough', () => {
    expect(isResetDue(at(40), at(11), 0, 30)).toBe(false)
    expect(isResetDue(at(41), at(11), 0, 30)).toBe(true)
  })
  it('leaves untouched data alone until it is a day old', () => {
    expect(isResetDue(at(60), null, 0, 30)).toBe(false)
    expect(isResetDue(at(24 * 60), null, 0, 30)).toBe(true)
  })
})
