import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useGet } from '../lib/api'
import type { ProjectSummary } from '../lib/types'
import { UnreadBadge } from './ui'

/** The navy tile vanishes on a navy background, so dark areas use the white one. */
export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className="flex items-center gap-2.5 font-display text-xl font-semibold">
      <img src={onDark ? '/icon-light.svg' : '/icon.svg'} alt="" className="size-8" /> Launchpad
    </span>
  )
}

const LINKS = [
  {
    label: 'Portfolio', href: 'https://lamar-robinson.dev',
    icon: <g fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2c3 3 4 6.5 4 10s-1 7-4 10c-3-3-4-6.5-4-10s1-7 4-10z" /></g>,
  },
  {
    label: 'LinkedIn', href: 'https://www.linkedin.com/in/lamar-robinson-0823/',
    icon: <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.13 1.45-2.13 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zm1.78 13.02H3.56V9h3.56v11.45zM22.23 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0h.01z" />,
  },
  {
    label: 'GitHub', href: 'https://github.com/lrobinson823',
    icon: <path d="M12 .3a12 12 0 0 0-3.79 23.38c.6.12.83-.26.83-.57L9 21.07c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.08-.74.09-.73.09-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6.02 0c2.28-1.55 3.29-1.23 3.29-1.23.64 1.66.24 2.88.12 3.18a4.65 4.65 0 0 1 1.23 3.22c0 4.61-2.8 5.63-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .31.2.69.82.57A12 12 0 0 0 12 .3" />,
  },
]

export function Footer() {
  return (
    <footer className="mt-8 border-t border-line text-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-1 px-4 py-4">
        <div className="flex flex-wrap items-center gap-x-3">
          <p className="font-medium">Created by Lamar Robinson</p>
          <p className="flex gap-1">
            {LINKS.map(({ label, href, icon }) => (
              <a key={href} href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} className="rounded-lg p-2 text-muted hover:text-cobalt">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-5">{icon}</svg>
              </a>
            ))}
          </p>
        </div>
        <p className="text-muted">Launchpad is a demo with made-up clients.</p>
      </div>
    </footer>
  )
}

const tab = ({ isActive }: { isActive: boolean }) =>
  `border-b-2 py-3 font-medium whitespace-nowrap ${isActive ? 'border-cobalt text-ink' : 'border-transparent text-muted hover:text-ink'}`

export function Layout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const isStaff = pathname.startsWith('/staff')
  const clientId = pathname.match(/^\/portal\/([^/]+)/)?.[1]
  const { data } = useGet<{ resetMinutes: number; projects: ProjectSummary[] }>('/demo')

  return (
    <div className="flex min-h-screen flex-col">
      <p className="bg-ink px-4 py-2 text-center text-sm text-white">
        This is a shared demo. Please don't enter real information, because other visitors can see it.
        {!!data?.resetMinutes && ` It resets after ${data.resetMinutes} minutes without changes.`}
      </p>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to="/" aria-label="Launchpad, back to the demo start page"><Logo /></Link>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">Viewing as</span>
            <select className="max-w-52 rounded-lg border border-[#8a94b0] bg-white px-2 py-1.5 font-medium"
              value={isStaff ? 'staff' : clientId ?? ''}
              onChange={(e) => navigate(e.target.value === 'staff' ? '/staff' : `/portal/${e.target.value}`)}>
              <option value="staff">Launchpad staff</option>
              <optgroup label="Clients">
                {data?.projects.map((p) => <option key={p.id} value={p.id}>{p.companyName}</option>)}
              </optgroup>
            </select>
          </label>
        </div>
        {isStaff && (
          <nav aria-label="Staff" className="mx-auto flex max-w-6xl gap-6 overflow-x-auto px-4">
            <NavLink to="/staff" end className={tab}>Clients</NavLink>
            <NavLink to="/staff/messages" className={tab}>Messages<UnreadBadge count={data?.projects.reduce((sum, p) => sum + p.unread, 0) ?? 0} /></NavLink>
            <NavLink to="/staff/steps" className={tab}>Steps</NavLink>
            <NavLink to="/staff/hubspot" className={tab}>HubSpot sync</NavLink>
          </nav>
        )}
      </header>
      <main className="flex-1"><Outlet /></main>
      <Footer />
    </div>
  )
}
