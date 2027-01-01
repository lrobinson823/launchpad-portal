import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Notice, PageState, Tabs, useTab } from '../components/ui'
import { api, useGet, useSend } from '../lib/api'
import { SERVICE_NAMES } from '../lib/format'
import type { Field, FieldType, Service, StepTemplate } from '../lib/types'

const TYPE_NAMES: Record<FieldType, string> = {
  text: 'Short text', textarea: 'Long text', email: 'Email', url: 'Web address', date: 'Date',
  select: 'Pick one', multiselect: 'Pick several', checkbox: 'Tick box',
}
const hasOptions = (t: FieldType) => t === 'select' || t === 'multiselect'
type Draft = Omit<StepTemplate, 'id' | 'key' | 'dependsOn'> & { id?: string; atEnd?: boolean }

const TAB_IDS: readonly Service[] = ['general', 'website', 'software', 'automation']

const newField = (): Field => ({ key: `q_${crypto.randomUUID().slice(0, 8)}`, label: '', type: 'text', required: true })

function StepEditor({ initial, onClose }: { initial: Draft; onClose: (saved?: Service) => void }) {
  const [draft, setDraft] = useState(initial)
  const save = useSend(() => {
    const body = {
      ...draft,
      fields: draft.fields.map((f) => ({ ...f, options: hasOptions(f.type) ? f.options?.map((o) => o.trim()).filter(Boolean) : undefined })),
    }
    return draft.id ? api('PUT', `/staff/steps/${draft.id}`, body) : api('POST', '/staff/steps', body)
  })
  const setField = (i: number, change: Partial<Field>) =>
    setDraft((d) => ({ ...d, fields: d.fields.map((f, n) => (n === i ? { ...f, ...change } : f)) }))

  return (
    <form className="space-y-5 border-t border-line p-5" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: () => onClose(draft.service) }) }}>
      <label className="block font-medium">Title
        <input required maxLength={120} className="input mt-1" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
      </label>
      <label className="block font-medium">What the client sees under the title
        <textarea rows={2} maxLength={500} className="input mt-1" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
      </label>
      {!draft.id && (
        <label className="block font-medium">Who gets this step
          <select className="input mt-1" value={draft.atEnd ? 'end' : draft.service}
            onChange={(e) => setDraft({ ...draft, atEnd: e.target.value === 'end', service: e.target.value === 'end' ? 'general' : e.target.value as Service })}>
            <option value="general">Every client, before the product steps</option>
            {TAB_IDS.filter((t) => t !== 'general').map((t) => <option key={t} value={t}>{SERVICE_NAMES[t]} clients</option>)}
            <option value="end">Every client, after the product steps</option>
          </select>
        </label>
      )}
      <label className="flex items-center gap-3 font-medium">
        <input type="checkbox" className="size-4 accent-cobalt" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
        Show this step to clients
      </label>

      {draft.kind === 'form' && (
        <fieldset className="space-y-3">
          <legend className="font-display text-lg font-semibold">Questions</legend>
          {draft.fields.map((field, i) => (
            <div key={field.key} className="space-y-3 rounded-lg bg-wash p-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
                <label className="text-sm font-medium">Question
                  <input required maxLength={160} className="input mt-1" value={field.label} onChange={(e) => setField(i, { label: e.target.value })} />
                </label>
                <label className="text-sm font-medium">Answer type
                  <select className="input mt-1" value={field.type} onChange={(e) => setField(i, { type: e.target.value as FieldType })}>
                    {Object.entries(TYPE_NAMES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
                  </select>
                </label>
              </div>
              {hasOptions(field.type) && (
                <label className="block text-sm font-medium">Options, one per line
                  <textarea required rows={3} className="input mt-1" value={(field.options ?? []).join('\n')}
                    onChange={(e) => setField(i, { options: e.target.value.split('\n') })} />
                </label>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="accent-cobalt" checked={field.required} onChange={(e) => setField(i, { required: e.target.checked })} /> Required
                </label>
                {field.showIf && <span className="text-sm text-muted">Shown only when an earlier answer is "{field.showIf.equals}"</span>}
                <Button look="quiet" onClick={() => setDraft({ ...draft, fields: draft.fields.filter((_, n) => n !== i) })}>Remove question</Button>
              </div>
            </div>
          ))}
          <Button look="secondary" onClick={() => setDraft({ ...draft, fields: [...draft.fields, newField()] })}>Add a question</Button>
        </fieldset>
      )}

      {save.error && <Notice>{save.error.message}</Notice>}
      <div className="flex gap-3">
        <Button type="submit" disabled={save.isPending}>Save step</Button>
        <Button look="secondary" onClick={() => onClose()}>Cancel</Button>
      </div>
    </form>
  )
}

/** The steps in the order clients see them, split by who gets them. */
function groupSteps(steps: StepTemplate[]) {
  const firstProduct = steps.findIndex((s) => s.service !== 'general')
  const isEarly = (s: StepTemplate) => firstProduct < 0 || steps.indexOf(s) < firstProduct
  const general = steps.filter((s) => s.service === 'general')
  const product = (service: Service) => ({ tab: service, title: '', steps: steps.filter((s) => s.service === service) })
  return [
    { tab: 'general' as Service, title: 'Before the product steps', steps: general.filter(isEarly) },
    product('website'), product('software'), product('automation'),
    { tab: 'general' as Service, title: 'After the product steps', steps: general.filter((s) => !isEarly(s)) },
  ]
}

export function StaffStepsPage() {
  const { data: steps, error } = useGet<StepTemplate[]>('/staff/steps')
  const [editing, setEditing] = useState<string | null>(null)
  const reorder = useSend((ids: string[]) => api('PUT', '/staff/steps/order', { ids }))
  const tab = useTab(TAB_IDS)
  const navigate = useNavigate()
  if (!steps) return <PageState error={error} />

  const groups = groupSteps(steps)
  const titleOf = (key: string) => steps.find((s) => s.key === key)?.title

  /** Swaps two steps within a group and keeps every other group where it is. */
  function move(group: StepTemplate[], from: number, to: number) {
    const moved = [...group]
    moved.splice(to, 0, ...moved.splice(from, 1))
    reorder.mutate(groups.flatMap((g) => (g.steps === group ? moved : g.steps)).map((s) => s.id))
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl">Steps</h1>
          <p className="mt-1 text-muted">Clients get the steps for every client, plus the ones for each product they bought. Changes show up right away.</p>
        </div>
        <Button onClick={() => setEditing('new')} disabled={editing === 'new'}>Add a step</Button>
      </div>
      {reorder.error && <div className="mt-4"><Notice>{reorder.error.message}</Notice></div>}
      {editing === 'new' && (
        <div className="panel mt-6">
          <h2 className="p-5 text-xl">New step</h2>
          <StepEditor onClose={(saved) => { setEditing(null); if (saved) navigate(`?tab=${saved}`, { replace: true }) }}
            initial={{ service: tab, kind: 'form', title: '', description: '', active: true, hubspotProperty: null, fields: [newField()] }} />
        </div>
      )}
      <div className="mt-6">
        <Tabs label="Steps by product" current={tab}
          tabs={TAB_IDS.map((t) => ({ id: t, name: `${t === 'general' ? 'Every client' : SERVICE_NAMES[t]} (${steps.filter((s) => s.service === t).length})` }))} />
      </div>

      {/* Other tabs are hidden rather than removed, so unsaved edits survive switching. */}
      {groups.map((group) => group.steps.length > 0 && (
        <section key={group.tab + group.title} hidden={group.tab !== tab} className="mt-6">
          <h2 className={group.title ? 'mb-3 text-xl' : 'sr-only'}>{group.title || SERVICE_NAMES[group.tab]}</h2>
          <ol className="panel divide-y divide-line">
            {group.steps.map((step, i) => (
              <li key={step.id}>
                <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <div className="min-w-0 flex-1 basis-60">
                    <h3 className="text-lg">{step.title}{!step.active && <span className="font-sans text-sm font-normal text-muted"> (hidden)</span>}</h3>
                    <p className="text-sm text-muted">
                      {step.kind === 'form' ? `Client fills in ${step.fields.length} ${step.fields.length === 1 ? 'question' : 'questions'}` : 'Our team updates the status'}
                    </p>
                    {step.dependsOn.length > 0 && <p className="text-sm text-muted">Opens after: {step.dependsOn.map(titleOf).filter(Boolean).join(', ')}</p>}
                  </div>
                  <div className="flex gap-1">
                    <Button look="quiet" aria-label={`Move ${step.title} up`} disabled={i === 0 || reorder.isPending} onClick={() => move(group.steps, i, i - 1)}>Up</Button>
                    <Button look="quiet" aria-label={`Move ${step.title} down`} disabled={i === group.steps.length - 1 || reorder.isPending} onClick={() => move(group.steps, i, i + 1)}>Down</Button>
                    <Button look="secondary" aria-label={`Edit ${step.title}`} aria-expanded={editing === step.id} onClick={() => setEditing(editing === step.id ? null : step.id)}>Edit</Button>
                  </div>
                </div>
                {editing === step.id && <StepEditor initial={step} onClose={() => setEditing(null)} />}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
