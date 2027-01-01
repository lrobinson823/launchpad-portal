import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SERVICE_NAMES, STATE_NAMES } from '../lib/format'
import type { Service, StepState } from '../lib/types'

const BUTTONS = {
  primary: 'bg-cobalt text-white hover:bg-cobalt-dark',
  secondary: 'border border-[#8a94b0] bg-white hover:bg-wash',
  quiet: 'text-cobalt hover:bg-wash',
}

export function Button({ look = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof BUTTONS }) {
  return (
    <button
      type="button"
      className={`min-h-10 rounded-lg px-4 py-2 font-medium whitespace-nowrap transition-colors disabled:opacity-50 ${BUTTONS[look]} ${className}`}
      {...props}
    />
  )
}

export function ProgressBar({ percent, label, dark = false }: { percent: number; label: string; dark?: boolean }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
      className={`h-2 overflow-hidden rounded-full ${dark ? 'bg-white/20' : 'bg-line'}`}>
      <div className={`h-full rounded-full transition-[width] duration-700 ${dark ? 'bg-signal' : percent === 100 ? 'bg-done' : 'bg-cobalt'}`}
        style={{ width: `${percent}%` }} />
    </div>
  )
}

const STATE_STYLES: Record<StepState, string> = {
  locked: 'bg-wash text-muted',
  not_started: 'bg-wash text-ink',
  in_progress: 'bg-[#fff1c9] text-[#6b4a00]',
  in_review: 'bg-[#e8edfe] text-cobalt-dark',
  complete: 'bg-[#dcf3e9] text-[#07583d]',
}

export function StateBadge({ state }: { state: StepState }) {
  return <span className={`rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap ${STATE_STYLES[state]}`}>{STATE_NAMES[state]}</span>
}

export const serviceList = (services: Service[]) => services.map((s) => SERVICE_NAMES[s]).join(', ')

export function Notice({ tone = 'error', children }: { tone?: 'error' | 'info'; children: ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-lg px-4 py-3 ${tone === 'error' ? 'bg-[#fdeceb] text-alert' : 'bg-[#e8edfe] text-ink'}`}>
      {children}
    </div>
  )
}

/** A round count of unread messages. Shows nothing at zero. */
export function UnreadBadge({ count }: { count: number }) {
  if (!count) return null
  return (
    <span className="ml-2 inline-grid h-6 min-w-6 place-items-center rounded-full bg-signal px-1.5 text-sm font-semibold text-ink">
      <span>{count}<span className="sr-only"> new</span></span>
    </span>
  )
}

/** The open tab lives in the address, so refreshing or sharing a link keeps it. Defaults to the first. */
export function useTab<T extends string>(tabs: readonly T[]): T {
  const [params] = useSearchParams()
  return tabs.find((t) => t === params.get('tab')) ?? tabs[0]
}

export function Tabs({ label, tabs, current }: { label: string; tabs: { id: string; name: ReactNode }[]; current: string }) {
  return (
    <nav aria-label={label} className="flex gap-6 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <Link key={t.id} to={`?tab=${t.id}`} replace aria-current={t.id === current ? 'page' : undefined}
          className={`border-b-2 py-3 font-medium whitespace-nowrap ${t.id === current ? 'border-cobalt text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
          {t.name}
        </Link>
      ))}
    </nav>
  )
}

/** Loading and error states shared by every page. */
export function PageState({ error }: { error: Error | null }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      {error ? <Notice>{error.message}</Notice> : <p role="status" className="text-muted">Loading…</p>}
    </div>
  )
}
