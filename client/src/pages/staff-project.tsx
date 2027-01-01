import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { NudgeButton } from '../components/nudge'
import { Messages, unreadIn } from '../components/messages'
import { Button, Notice, PageState, ProgressBar, StateBadge, serviceList, Tabs, UnreadBadge, useTab } from '../components/ui'
import { api, useGet, useSend } from '../lib/api'
import { isVisible, SERVICE_NAMES, showAnswer, STATUSES, STATE_NAMES, timeAgo, WAITING_NAMES } from '../lib/format'
import type { Service, StaffProject, Status, Step } from '../lib/types'

/** The preview the client opens from their review step. */
function ReviewLink({ projectId, step }: { projectId: string; step: Step }) {
  const saved = typeof step.values.review_link === 'string' ? step.values.review_link : ''
  const [link, setLink] = useState(saved)
  const save = useSend(() => api('PUT', `/staff/projects/${projectId}/steps/${step.id}/review-link`, { link: link.trim() }))
  return (
    <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined) }}>
      <p className="text-sm text-muted">Waiting for the client to approve this or ask for changes.</p>
      <label className="block text-sm font-medium">Preview link for the client (optional)
        <span className="mt-1 flex gap-2">
          <input type="url" className="input" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
          <Button type="submit" look="secondary" disabled={link.trim() === saved || save.isPending}>Save link</Button>
        </span>
      </label>
      {save.error && <Notice>{save.error.message}</Notice>}
    </form>
  )
}

function StepRow({ projectId, step }: { projectId: string; step: Step }) {
  const change = useSend((status: Status) => api('PUT', `/staff/projects/${projectId}/steps/${step.id}/status`, { status }))
  const answered = step.kind === 'form' && step.state !== 'not_started' && Object.keys(step.values).length > 0
  return (
    <li className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg">{step.title}</h3>
          {step.state === 'locked' && <p className="text-sm text-muted">Opens after: {step.waitingFor.join(', ')}</p>}
        </div>
        {step.kind === 'status' && step.state !== 'locked' ? (
          <select aria-label={`${step.title} status`} className="rounded-lg border border-[#8a94b0] bg-white px-2 py-1.5"
            value={change.isPending ? change.variables : step.state} disabled={change.isPending}
            onChange={(e) => change.mutate(e.target.value as Status)}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATE_NAMES[s]}</option>)}
          </select>
        ) : <StateBadge state={step.state} />}
      </div>
      {change.error && <div className="mt-3"><Notice>{change.error.message}</Notice></div>}
      {step.state === 'in_review' && <ReviewLink projectId={projectId} step={step} />}
      {answered && (
        <details className="mt-3">
          <summary className="link cursor-pointer">{step.state === 'complete' ? 'See answers' : 'See draft answers'}</summary>
          <dl className="mt-3 space-y-3">
            {step.fields.filter((f) => isVisible(f, step.values)).map((f) => (
              <div key={f.key}>
                <dt className="text-sm text-muted">{f.label}</dt>
                <dd className="wrap-anywhere whitespace-pre-wrap">{showAnswer(f, step.values[f.key])}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </li>
  )
}

const PRODUCTS: Service[] = ['website', 'software', 'automation']

function EditClient({ project, onClose }: { project: StaffProject; onClose: () => void }) {
  const [form, setForm] = useState({
    companyName: project.companyName, contactName: project.contactName, contactEmail: project.contactEmail,
    phone: project.phone, website: project.website, services: project.services,
  })
  const save = useSend(() => api('PUT', `/staff/projects/${project.id}/details`, form))
  const added = form.services.filter((s) => !project.services.includes(s))
  const removed = project.services.filter((s) => !form.services.includes(s))
  const text = (key: 'companyName' | 'contactName' | 'contactEmail' | 'phone' | 'website', label: string, type = 'text', required = true) => (
    <label className="block text-sm font-medium">{label}
      <input className="input mt-1" type={type} maxLength={key === 'phone' ? 40 : 120} autoFocus={key === 'companyName'}
        required={required}
        value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  )

  return (
    <form aria-label="Edit client" className="panel space-y-5 p-5" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: onClose }) }}>
      <div className="grid gap-4 md:grid-cols-3">
        {text('companyName', 'Company')}
        {text('contactName', 'Contact name')}
        {text('contactEmail', 'Contact email', 'email', !!project.contactEmail)}
        {text('phone', 'Phone (optional)', 'tel', false)}
        {text('website', 'Website (optional)', 'url', false)}
      </div>
      <fieldset>
        <legend className="text-sm font-medium">Products</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {PRODUCTS.map((s) => (
            <label key={s} className="flex items-center gap-2 rounded-lg border border-[#8a94b0] px-3 py-2 has-checked:border-cobalt has-checked:bg-[#e8edfe]">
              <input type="checkbox" className="accent-cobalt" checked={form.services.includes(s)}
                onChange={(e) => setForm({ ...form, services: PRODUCTS.filter((x) => (x === s ? e.target.checked : form.services.includes(x))) })} />
              {SERVICE_NAMES[s]}
            </label>
          ))}
        </div>
      </fieldset>
      {form.services.length === 0 ? <p className="text-alert">Choose at least one product.</p> : (
        <>
          {added.length > 0 && <p>Adds the steps for {serviceList(added)}. If the client already signed off, they will sign off again at the end.</p>}
          {removed.length > 0 && <p>Hides the steps for {serviceList(removed)}. Their answers are kept if you add it back.</p>}
        </>
      )}
      {save.error && <Notice>{save.error.message}</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!form.services.length || save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button>
        <Button look="secondary" disabled={save.isPending} onClick={onClose}>Cancel</Button>
        <span className="text-sm text-muted">Also updates HubSpot.</span>
      </div>
    </form>
  )
}

const TAB_IDS = ['steps', 'messages', 'activity'] as const

export function StaffProjectPage() {
  const { id = '' } = useParams()
  const { data: project, error } = useGet<StaffProject>(`/staff/projects/${id}`)
  const sync = useSend(() => api('POST', `/staff/projects/${id}/sync`))
  const tab = useTab(TAB_IDS)
  const [editing, setEditing] = useState(false)
  const [params] = useSearchParams()
  if (!project) return <PageState error={error} />
  const unread = unreadIn(project.conversations, 'staff')

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to="/staff" className="link">All clients</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl">{project.companyName}</h1>
          <p className="mt-1 text-muted">{project.contactName}{[project.contactEmail, project.phone, project.website].filter(Boolean).map((v) => `, ${v}`)}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button look="secondary" aria-expanded={editing} onClick={() => setEditing(!editing)}>Edit client</Button>
          <Button look="secondary" disabled={sync.isPending} onClick={() => sync.mutate(undefined)}>{sync.isPending ? 'Syncing…' : 'Sync with HubSpot'}</Button>
          <Link to={`/portal/${project.id}`} className="inline-flex min-h-10 items-center rounded-lg bg-cobalt px-4 font-medium text-white hover:bg-cobalt-dark">View as client</Link>
        </div>
      </div>
      {editing ? <div className="mt-5"><EditClient project={project} onClose={() => setEditing(false)} /></div> : (
        <ul aria-label="Products" className="mt-4 flex flex-wrap gap-2">
          {project.services.map((s) => <li key={s} className="rounded-lg border border-line bg-white px-3 py-1 font-medium">{SERVICE_NAMES[s]}</li>)}
        </ul>
      )}
      {sync.error && <div className="mt-4"><Notice>{sync.error.message}</Notice></div>}
      <div className="mt-6 max-w-xl">
        <ProgressBar percent={project.percent} label="Onboarding progress" />
        <p className="mt-2 text-muted">{project.completed} of {project.total} steps. {WAITING_NAMES[project.waitingOn]}.</p>
        {project.quietDays !== null && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="font-medium text-alert">Quiet for {project.quietDays} days</span>
            <NudgeButton project={project} />
          </div>
        )}
      </div>

      <div className="mt-8">
        <Tabs label="Client sections" current={tab} tabs={[
          { id: 'steps', name: 'Steps' },
          { id: 'messages', name: <>Messages<UnreadBadge count={unread} /></> },
          { id: 'activity', name: 'Activity' },
        ]} />
      </div>

      {/* Hidden rather than removed, so a half-written message survives switching tabs. */}
      <div className="mt-6 max-w-3xl">
        <div hidden={tab !== 'steps'}>
          <section aria-labelledby="steps-title" className="panel">
            <h2 id="steps-title" className="p-5 pb-0 text-xl">Steps</h2>
            <ol className="divide-y divide-line">{project.steps.map((s) => <StepRow key={s.id} projectId={project.id} step={s} />)}</ol>
          </section>
        </div>
        <div hidden={tab !== 'messages'}><Messages project={project} viewer="staff" startOpen={params.get('conversation')} visible={tab === 'messages'} /></div>
        <div hidden={tab !== 'activity'}>
          <section aria-labelledby="activity-title" className="panel p-5">
            <h2 id="activity-title" className="text-xl">Activity</h2>
            <ol className="mt-4 space-y-3">
              {project.activity.map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-x-4">
                  <span>{a.text} <span className="text-muted">by {a.actor}</span></span>
                  <time dateTime={a.createdAt} className="text-sm text-muted">{timeAgo(a.createdAt)}</time>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  )
}
