import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Notice, PageState, serviceList, Tabs, useTab } from '../components/ui'
import { api, useGet, useSend } from '../lib/api'
import { SERVICE_NAMES, STATE_NAMES, STATUSES, timeAgo } from '../lib/format'
import type { CrmPanel, Service, Status } from '../lib/types'

const SERVICES: Exclude<Service, 'general'>[] = ['website', 'software', 'automation']
const STATUS_PROPERTY = { website: 'lp_design_status', software: 'lp_build_status', automation: 'lp_automation_status' }

const DIRECTIONS = {
  hubspot: { name: 'In HubSpot', color: 'text-[#a33b12]' },
  in: { name: '↓ Received', color: 'text-done' },
  out: { name: '↑ Sent', color: 'text-cobalt' },
}

const STAGES = 5

/** The newest ticket's path through the webhook: created, received, read, portal created, HubSpot updated. */
function latestWebhook(events: CrmPanel['events']) {
  const at = events.findIndex((e) => e.direction === 'hubspot')
  if (at < 0) return []
  return events.slice(0, at + 1).filter((e) => e.ticketId === events[at].ticketId).reverse().slice(0, STAGES)
}

function Timeline({ events: ordered }: { events: CrmPanel['events'] }) {
  const start = ordered.length ? new Date(ordered[0].createdAt).getTime() : 0
  return (
    <ol className="mt-4 space-y-4">
      {ordered.map((e, i) => (
        <li key={e.id} className="flex gap-3">
          <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-white">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap justify-between gap-x-3">
              <span className="font-medium">{e.summary}</span>
              <span className="text-sm text-muted">{i === 0 ? 'start' : `+${new Date(e.createdAt).getTime() - start} ms`}</span>
            </p>
            {!e.ok && <p className="text-sm font-medium text-alert">Failed: {e.error}</p>}
            <Payload payload={e.payload} />
          </div>
        </li>
      ))}
    </ol>
  )
}

function Payload({ payload }: { payload: Record<string, string> }) {
  const rows = Object.entries(payload)
  if (!rows.length) return null
  return <pre className="mt-1.5 overflow-x-auto rounded-lg bg-wash px-3 py-2 text-sm">{rows.map(([k, v]) => `${k} = ${v}`).join('\n')}</pre>
}

/** Takes the form's place, so the result is right where the person was looking. */
function Created({ companyName, services, projectId, onAgain }: { companyName: string; services: Service[]; projectId: string; onAgain: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <section className="panel p-6">
      <span aria-hidden className="grid size-12 place-items-center rounded-full bg-done text-2xl text-white">✓</span>
      <h2 ref={heading} tabIndex={-1} className="mt-4 text-2xl outline-none">{companyName} is ready to start</h2>
      <p className="mt-2">The HubSpot ticket was created, the webhook ran, and their portal is set up for {serviceList(services)}.</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Link to={`/portal/${projectId}`} className="inline-flex min-h-10 items-center rounded-lg bg-cobalt px-4 font-medium text-white hover:bg-cobalt-dark">Open their portal</Link>
        <Link to="?tab=log" replace className="inline-flex min-h-10 items-center rounded-lg border border-[#8a94b0] bg-white px-4 font-medium hover:bg-wash">See the webhook log</Link>
        <Button look="quiet" onClick={onAgain}>Create another</Button>
      </div>
    </section>
  )
}

function NewTicket() {
  const empty = { companyName: '', contactName: '', contactEmail: '', phone: '', website: '', targetLaunch: '', services: [] as Service[] }
  const [form, setForm] = useState(empty)
  const create = useSend(() => api<{ projectId: string }>('POST', '/staff/crm/tickets', form))
  const text = (key: Exclude<keyof typeof empty, 'services'>, label: string, type = 'text', required = true) => (
    <label className="block text-sm font-medium">{label}
      <input required={required} type={type} className="input mt-1" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  )
  if (create.data) {
    return <Created companyName={form.companyName} services={form.services} projectId={create.data.projectId} onAgain={() => { setForm(empty); create.reset() }} />
  }
  return (
    <form className="panel space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); create.mutate(undefined) }}>
      <div>
        <h2 className="text-xl">New signed client</h2>
        <p className="text-muted">Creates a HubSpot ticket, which calls the portal's webhook. The portal reads the client's details and builds their checklist.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {text('companyName', 'Company')}
        {text('contactName', 'Contact name')}
        {text('contactEmail', 'Contact email', 'email')}
        {text('phone', 'Phone (optional)', 'tel', false)}
        {text('website', 'Current website (optional)', 'url', false)}
        {text('targetLaunch', 'Target launch (optional)', 'date', false)}
      </div>
      <fieldset>
        <legend className="text-sm font-medium">What they bought</legend>
        {SERVICES.map((s) => (
          <label key={s} className="mt-2 flex items-center gap-2">
            <input type="checkbox" className="accent-cobalt" checked={form.services.includes(s)}
              onChange={(e) => setForm({ ...form, services: e.target.checked ? [...form.services, s] : form.services.filter((x) => x !== s) })} />
            {SERVICE_NAMES[s]}
          </label>
        ))}
      </fieldset>
      {create.error && <Notice>{create.error.message}</Notice>}
      <p className="text-sm text-muted">Use made-up details. Other visitors to this demo can see what you enter.</p>
      <Button type="submit" disabled={!form.services.length || create.isPending}>{create.isPending ? 'Creating ticket…' : 'Create ticket'}</Button>
    </form>
  )
}

function Ticket({ ticket, projectId }: { ticket: CrmPanel['tickets'][number]; projectId?: string }) {
  const edit = useSend((input: { property: string; value: Status }) => api('PATCH', `/staff/crm/tickets/${ticket.id}`, input))
  const bought = (ticket.properties.lp_services ?? '').split(';')
  return (
    <li className="p-5">
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="text-lg">{projectId ? <Link className="link" to={`/staff/projects/${projectId}`}>{ticket.companyName}</Link> : ticket.companyName}</h3>
        <span className="text-muted">{ticket.properties.lp_progress ?? 0}% complete</span>
      </div>
      <p className="text-sm text-muted">Ticket {ticket.id}. Last step: {ticket.properties.lp_last_step || 'none yet'}</p>
      <div className="mt-3 flex flex-wrap gap-4">
        {SERVICES.filter((s) => bought.includes(s)).map((s) => (
          <label key={s} className="text-sm font-medium">{SERVICE_NAMES[s]} status
            <select className="input mt-1" disabled={edit.isPending} value={ticket.properties[STATUS_PROPERTY[s]] ?? 'not_started'}
              onChange={(e) => edit.mutate({ property: STATUS_PROPERTY[s], value: e.target.value as Status })}>
              {STATUSES.map((v) => <option key={v} value={v}>{STATE_NAMES[v]}</option>)}
            </select>
          </label>
        ))}
      </div>
      {edit.error && <div className="mt-3"><Notice>{edit.error.message}</Notice></div>}
    </li>
  )
}

const TABS = { new: 'New client', tickets: 'Tickets', log: 'Sync log' }
type Tab = keyof typeof TABS
const TAB_IDS = Object.keys(TABS) as Tab[]

export function StaffHubspotPage() {
  const { data, error } = useGet<CrmPanel>('/staff/crm')
  const requested = useTab(TAB_IDS)
  const syncAll = useSend(() => api<{ tickets: number }>('POST', '/staff/crm/sync'))
  const { data: demo } = useGet<{ resetMinutes: number }>('/demo')
  const reset = useSend(() => api('POST', '/staff/reset'))
  if (!data) return <PageState error={error} />
  const simulated = data.mode === 'simulated'
  // Live tickets are viewed in HubSpot itself, so that tab only exists in the simulator.
  const tabs = TAB_IDS.filter((t) => simulated || t !== 'tickets')
  const tab = tabs.includes(requested) ? requested : 'new'
  const webhook = latestWebhook(data.events)
  const otherEvents = data.events.filter((e) => !webhook.includes(e))
  const projectFor = (ticketId: string) => data.projects.find((p) => p.hubspotTicketId === ticketId)

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl">HubSpot sync</h1>
          <p className="mt-1 text-muted">
            {simulated
              ? 'Running on the built-in simulator. Create a client or change a ticket as if you were in HubSpot, then watch the portal follow.'
              : 'Connected to HubSpot. Ticket changes arrive by webhook, or whenever you sync.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button look="secondary" disabled={syncAll.isPending} onClick={() => syncAll.mutate(undefined)}>{syncAll.isPending ? 'Syncing…' : 'Sync now'}</Button>
          {/* A public demo resets itself, so visitors cannot wipe each other's work. */}
          {simulated && demo?.resetMinutes === 0 && (
            <Button look="secondary" disabled={reset.isPending}
              onClick={() => { if (confirm('Reset the demo? This restores the sample clients and removes any you added.')) reset.mutate(undefined) }}>
              {reset.isPending ? 'Resetting…' : 'Reset demo'}
            </Button>
          )}
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {(syncAll.error || reset.error) && <Notice>{(syncAll.error ?? reset.error)!.message}</Notice>}
        {syncAll.data && <Notice tone="info">Checked {syncAll.data.tickets} tickets. Everything is up to date.</Notice>}
      </div>

      <div className="mt-6">
        <Tabs label="HubSpot sync sections" current={tab}
          tabs={tabs.map((t) => ({ id: t, name: t === 'tickets' ? `${TABS[t]} (${data.tickets.length})` : TABS[t] }))} />
      </div>

      {/* Hidden rather than removed, so a half-filled form survives switching tabs. */}
      <div className="mt-6 max-w-3xl">
        <div hidden={tab !== 'new'}><NewTicket /></div>
        <div hidden={tab !== 'tickets'}>
          {simulated && (
            <section aria-labelledby="tickets-title" className="panel">
              <h2 id="tickets-title" className="p-5 pb-0 text-xl">Tickets in HubSpot</h2>
              <ul className="divide-y divide-line">
                {data.tickets.map((t) => <Ticket key={t.id} ticket={t} projectId={projectFor(t.id)?.id} />)}
              </ul>
            </section>
          )}
        </div>

        <div hidden={tab !== 'log'} className="space-y-6">
        {webhook.length > 0 && (
          <section aria-labelledby="webhook-title" className="panel p-5">
            <h2 id="webhook-title" className="text-xl">Latest webhook</h2>
            <p className="text-muted">What happened when the newest ticket was created, {timeAgo(webhook[0].createdAt)}.</p>
            <Timeline events={webhook} />
          </section>
        )}
        <section aria-labelledby="log-title" className="panel p-5">
          <h2 id="log-title" className="text-xl">Sync log</h2>
          <p className="text-muted">{webhook.length > 0 ? 'Every other update sent to and received from HubSpot.' : 'Every update sent to and received from HubSpot.'}</p>
          <ol className="mt-4 space-y-4">
            {otherEvents.length === 0 && <li className="text-muted">Nothing yet. Create a client to see the first sync.</li>}
            {otherEvents.map((e) => (
              <li key={e.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-medium">
                    <span className={DIRECTIONS[e.direction].color}>{DIRECTIONS[e.direction].name}</span>{' '}{e.summary}
                  </span>
                  <time dateTime={e.createdAt} className="text-sm text-muted">{timeAgo(e.createdAt)}</time>
                </div>
                {!e.ok && <p className="text-sm font-medium text-alert">Failed: {e.error} Use Sync now to try again.</p>}
                <Payload payload={e.payload} />
              </li>
            ))}
          </ol>
        </section>
        </div>
      </div>
    </div>
  )
}
