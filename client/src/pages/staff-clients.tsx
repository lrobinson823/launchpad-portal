import { useState } from 'react'
import { Link } from 'react-router-dom'
import { NudgeButton } from '../components/nudge'
import { PageState, ProgressBar, serviceList } from '../components/ui'
import { useGet } from '../lib/api'
import { WAITING_NAMES } from '../lib/format'
import type { ProjectSummary } from '../lib/types'

const FILTERS = { all: 'All', quiet: 'Gone quiet', client: WAITING_NAMES.client, team: WAITING_NAMES.team, nobody: WAITING_NAMES.nobody }

export function StaffClientsPage() {
  const { data: projects, error } = useGet<ProjectSummary[]>('/staff/projects')
  const [filter, setFilter] = useState<keyof typeof FILTERS>('all')
  if (!projects) return <PageState error={error} />

  const inFilter = (key: keyof typeof FILTERS) => projects.filter((p) => key === 'all' || (key === 'quiet' ? p.quietDays !== null : p.waitingOn === key))
  const shown = inFilter(filter)

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl">Clients</h1>
        <Link to="/staff/hubspot?tab=new" className="link">Create a HubSpot ticket</Link>
      </div>
      <div role="group" aria-label="Filter clients" className="mt-5 flex flex-wrap gap-2">
        {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((key) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
            className={`rounded-lg border px-3 py-1.5 font-medium ${filter === key ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:border-ink'}`}>
            {FILTERS[key]} ({inFilter(key).length})
          </button>
        ))}
      </div>

      <div className="panel mt-5 overflow-x-auto">
        <table className="w-full min-w-3xl text-left">
          <thead className="border-b border-line text-sm text-muted">
            <tr>{['Client', 'Progress', 'Status', 'Next step', 'Messages'].map((h) => <th key={h} scope="col" className="px-5 py-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((p) => (
              <tr key={p.id} className="hover:bg-wash">
                <td className="px-5 py-4">
                  <Link to={`/staff/projects/${p.id}`} className="link">{p.companyName}</Link>
                  <span className="block text-sm text-muted">{serviceList(p.services)}</span>
                </td>
                <td className="w-44 px-5 py-4">
                  <ProgressBar percent={p.percent} label={`${p.companyName} progress`} />
                  <span className="mt-1 block text-sm text-muted">{p.completed} of {p.total} steps</span>
                </td>
                <td className="px-5 py-4 whitespace-nowrap">
                  {WAITING_NAMES[p.waitingOn]}
                  {p.quietDays !== null && (
                    <span className="mt-1 block space-y-1">
                      <span className="block text-sm font-medium text-alert">Quiet for {p.quietDays} days</span>
                      <NudgeButton project={p} />
                    </span>
                  )}
                </td>
                <td className="px-5 py-4">{p.nextStep ?? 'None'}</td>
                <td className="px-5 py-4 whitespace-nowrap">
                  {p.unread ? <span className="rounded-md bg-signal px-2 py-0.5 text-sm font-semibold">{p.unread} new</span> : <span className="text-muted">Read</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-5 text-muted">No clients here right now.</p>}
      </div>
    </div>
  )
}
