import { Link } from 'react-router-dom'
import { Footer, Logo } from '../components/layout'
import { TicketWalkthrough } from '../components/ticket-walkthrough'
import { Notice, ProgressBar, serviceList } from '../components/ui'
import { useGet } from '../lib/api'
import type { ProjectSummary } from '../lib/types'

const CHANGES = [
  ['Intake forms, emails and a CRM ticket, all in different places', 'One checklist, built from what the client bought'],
  ['Clients unsure what is needed from them', 'The next step is always open at the top of their portal'],
  ['Staff asking around to find out who is holding things up', 'Every client marked as waiting on them, or on us'],
  ['Feedback lost in long email threads', 'Approvals and conversations tied to the step they are about'],
]

const VIEWS = [
  {
    image: 'review', alt: 'Client portal open at a finished website, with buttons to approve it or request changes',
    title: 'Clients always know what is next',
    text: 'They fill in short forms, approve finished work or ask for changes, and message their project lead. Steps open in order, so nobody starts something too early.',
  },
  {
    image: 'staff', alt: 'Staff view of one client, with the products they bought, their progress, and a button to nudge them because they have been quiet for four days',
    title: 'Staff see who needs attention',
    text: 'Each client shows what they bought, how far along they are and who is holding things up. Anyone quiet for three days is flagged, and one click sends a friendly nudge.',
  },
  {
    image: 'inbox', alt: 'Staff inbox listing conversations from every client',
    title: 'Questions do not get lost',
    text: 'Each conversation covers one topic and can be resolved. The inbox puts the ones that need a reply first, across every client.',
  },
]

const DECISIONS = [
  ['Each side owns its own facts', 'HubSpot owns client details, products and delivery status. The portal owns the client\'s answers. Staff edits go to HubSpot first, then get read back.'],
  ['The webhook is only a signal', 'Webhooks can arrive late, twice or out of order. The portal re-reads the ticket every time, and a repeat call updates the same client.'],
  ['An outage never costs a client their work', 'Answers are saved before HubSpot is called. A failed update shows up in the sync log, and the next sync sends it.'],
  ['The CRM can be swapped', 'The simulator and the HubSpot client share one interface. The rest of the app does not know which one is running.'],
]

const TRY = [
  ['/staff/hubspot?tab=new', 'Create a client', 'Fill in a ticket, then open the sync log to see what the webhook did.'],
  ['/staff', 'Find who has gone quiet', 'Filter the client list and send a nudge, then switch to that client to see it arrive.'],
  ['/staff/steps', 'Change a question', 'Edit any form and the client sees the new version right away.'],
]

const STACK = ['React', 'TypeScript', 'Vite', 'Tailwind CSS', 'TanStack Query', 'Node', 'Express', 'Prisma', 'PostgreSQL']

export function StartPage() {
  const { data, error } = useGet<{ mode: string; projects: ProjectSummary[] }>('/demo')
  return (
    <div className="text-lg leading-relaxed">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 text-base">
          <Logo onDark />
          <a href="#how-it-works" className="font-medium underline underline-offset-4 hover:text-signal">How it works</a>
        </div>
        <div className="mx-auto max-w-6xl px-4 pt-14 pb-16 sm:pt-20 sm:pb-20">
          <h1 className="max-w-[17ch] text-5xl leading-[1.05] sm:text-7xl">A client signs. Their onboarding starts itself.</h1>
          <p className="mt-6 max-w-[58ch] text-xl text-white/85">
            Launchpad is a client onboarding portal with two-way HubSpot sync. It is a demo, inspired by a portal I built at work. The company, clients and data are made up.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/staff" className="rounded-lg bg-signal px-5 py-3 font-semibold text-ink hover:bg-[#ffd76e]">Open the staff workspace</Link>
            <a href="#clients" className="rounded-lg bg-white px-5 py-3 font-semibold text-ink hover:bg-[#e8edfe]">See it as a client</a>
          </div>
          <div className="relative mt-12 pb-[6%] sm:mt-16">
            <img src="/about/hero-staff.webp" alt="" width={2400} height={1400} className="h-auto w-[88%] rounded-lg sm:rounded-xl" />
            <img src="/about/hero-client.webp" alt="" width={780} height={1560}
              className="absolute right-0 bottom-0 h-auto w-[24%] rounded-lg border-2 border-white shadow-2xl sm:rounded-3xl sm:border-[6px]" />
          </div>
        </div>
      </header>

      <main>
        <section id="clients" className="mx-auto max-w-6xl scroll-mt-4 px-4 pt-20">
          <h2 className="text-4xl">Step into a client's portal</h2>
          <p className="mt-3 max-w-[60ch]">Each client bought something different and is at a different point in onboarding. There is no login, so pick one and look around.</p>
          {data?.mode === 'live' && <p className="mt-2 text-muted">Connected to a HubSpot test account.</p>}
          {error && <div className="mt-6"><Notice>{error.message}</Notice></div>}
          <ul className="mt-8 grid gap-4 text-base md:grid-cols-2">
            {data?.projects.map((p) => (
              <li key={p.id}>
                <Link to={`/portal/${p.id}`} className="panel block h-full p-5 transition-colors hover:border-cobalt">
                  <span className="flex items-baseline justify-between gap-4">
                    <span className="font-display text-xl font-semibold">{p.companyName}</span>
                    <span className="text-sm whitespace-nowrap text-muted">{p.completed} of {p.total} steps</span>
                  </span>
                  <span className="mt-0.5 mb-3 block text-muted">{serviceList(p.services)}</span>
                  <ProgressBar percent={p.percent} label={`${p.companyName} progress`} />
                </Link>
              </li>
            ))}
          </ul>
          {data?.projects.length === 0 && <p className="mt-6">No clients yet. <Link className="link" to="/staff/hubspot?tab=new">Create one from a HubSpot ticket</Link>.</p>}
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="max-w-[22ch] text-4xl">Signing a client is easy. Getting them started is the messy part.</h2>
          <div className="mt-10 overflow-hidden rounded-xl border border-line bg-white">
            <div aria-hidden className="hidden grid-cols-2 font-display text-xl font-semibold md:grid">
              <p className="px-6 py-4">Before</p>
              <p className="bg-ink px-6 py-4 text-white">With the portal</p>
            </div>
            <ul>
              {CHANGES.map(([before, after]) => (
                <li key={before} className="grid border-t border-line max-md:first:border-0 md:grid-cols-2">
                  <p className="px-6 py-4 text-muted"><span className="font-semibold md:sr-only">Before: </span>{before}</p>
                  <p className="bg-[#e8edfe] px-6 py-4 font-medium"><span className="md:sr-only">With the portal: </span>{after}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="how-it-works" className="border-y border-line bg-[#e9eefa] py-20">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-4xl">Follow one ticket</h2>
            <p className="mt-3 mb-10 max-w-[60ch]">This is how HubSpot and the portal keep each other up to date. Step through it, or <Link className="link" to="/staff/hubspot?tab=new">create a ticket</Link> and watch it happen for real.</p>
            <TicketWalkthrough />
          </div>
        </section>

        <section className="mx-auto max-w-6xl space-y-20 px-4 py-20">
          <h2 className="sr-only">What I built</h2>
          {VIEWS.map((v, i) => (
            <div key={v.image} className={`grid items-center gap-8 lg:gap-14 ${i % 2 ? 'lg:grid-cols-[3fr_2fr]' : 'lg:grid-cols-[2fr_3fr]'}`}>
              <div className={i % 2 ? 'lg:order-2' : ''}>
                <h3 className="text-3xl">{v.title}</h3>
                <p className="mt-3">{v.text}</p>
              </div>
              <img src={`/about/${v.image}.webp`} alt={v.alt} width={2400} height={1520} loading="lazy"
                className="h-auto w-full rounded-xl border border-line" />
            </div>
          ))}
        </section>

        <section className="bg-ink py-20 text-white">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-4xl">Decisions worth a look</h2>
            <dl className="mt-10 grid gap-x-14 gap-y-10 md:grid-cols-2">
              {DECISIONS.map(([title, text]) => (
                <div key={title} className="border-t-2 border-signal pt-4">
                  <dt className="font-display text-2xl font-semibold">{title}</dt>
                  <dd className="mt-2 text-white/85">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="text-4xl">Three things to try</h2>
          <ul className="mt-8 divide-y divide-line border-y border-line">
            {TRY.map(([to, title, text]) => (
              <li key={to}>
                <Link to={to} className="group grid gap-x-8 gap-y-1 py-6 hover:bg-white md:grid-cols-[20rem_1fr_auto] md:items-baseline md:px-4">
                  <span className="font-display text-2xl font-semibold text-cobalt group-hover:underline">{title}</span>
                  <span>{text}</span>
                  <span aria-hidden className="hidden text-2xl text-cobalt md:block">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto grid max-w-6xl gap-12 px-4 pb-20 md:grid-cols-2">
          <div>
            <h2 className="text-2xl">What is simulated</h2>
            <p className="mt-3">The demo runs on a built-in stand-in for HubSpot, so anyone can try it. The webhook call is real, but tickets live in the demo's own database. Code for the real HubSpot API is included. There is no login, so you can switch between client and staff views.</p>
          </div>
          <div>
            <h2 className="text-2xl">Built with</h2>
            <ul className="mt-4 flex flex-wrap gap-2 text-base">
              {STACK.map((s) => <li key={s} className="rounded-lg border border-line bg-white px-3 py-1.5 font-medium">{s}</li>)}
            </ul>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}
