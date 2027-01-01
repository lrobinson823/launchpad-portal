import { useState } from 'react'

const STAGES = [
  {
    title: 'A ticket is created in HubSpot', from: 'hubspot', wire: null,
    text: 'The deal is signed. The ticket holds the client, their contact details and the products they bought.',
  },
  {
    title: 'HubSpot calls the webhook', from: 'hubspot', wire: 'Webhook sends the ticket ID',
    text: 'The call carries the ticket ID and a secret key. Nothing else is trusted from it.',
  },
  {
    title: 'The portal reads the ticket', from: 'portal', wire: 'Get ticket, company and contact',
    text: 'It asks HubSpot for the current company, contact and products, so a late or repeated call still gets the right answer.',
  },
  {
    title: 'The client gets their portal', from: 'portal', wire: null,
    text: 'The checklist has only the steps for what they bought. Anything already known is filled in.',
  },
  {
    title: 'Progress goes back to HubSpot', from: 'portal', wire: 'Update progress and portal link',
    text: 'Each finished step updates the ticket, so sales and support never have to ask how it is going.',
  },
] as const

const STEPS = ['Tell us about your project', 'Plan your website', 'Website design and build', 'Sign off and launch']

/** One ticket's trip from HubSpot to a working portal and back, a stage at a time. */
export function TicketWalkthrough() {
  const [at, setAt] = useState(0)
  const stage = STAGES[at]
  const hasPortal = at >= 3
  const updated = at === 4

  return (
    <div className="grid gap-8 lg:grid-cols-[20rem_1fr] lg:gap-12">
      <ol className="space-y-1">
        {STAGES.map((s, i) => (
          <li key={s.title}>
            <button type="button" aria-current={i === at ? 'step' : undefined} onClick={() => setAt(i)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left font-medium transition-colors ${i === at ? 'bg-ink text-white' : 'hover:bg-white'}`}>
              <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${i === at ? 'bg-signal text-ink' : i < at ? 'bg-done text-white' : 'bg-line text-ink'}`}>
                {i < at ? '✓' : i + 1}
              </span>
              {s.title}
            </button>
          </li>
        ))}
      </ol>

      <div>
        <p aria-live="polite" className="min-h-21 max-w-[60ch] text-lg">{stage.text}</p>

        <div className="mt-5 grid items-stretch gap-3 md:grid-cols-[1fr_11rem_1fr]">
          <div className={`rounded-xl border-2 bg-white p-5 transition-colors ${stage.from === 'hubspot' ? 'border-[#d9532c]' : 'border-line'}`}>
            <p className="text-sm font-semibold text-[#a33b12]">HubSpot ticket</p>
            <p className="mt-1 font-display text-lg font-semibold">Harbor & Pine Coffee</p>
            <dl className="mt-3 space-y-1.5 text-base">
              {[['Contact', 'Theo Lindqvist'], ['Bought', 'Website'], ['Progress', updated ? '17%' : 'Not set'], ['Portal', updated ? 'Linked' : 'Not set']].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-muted">{k}</dt>
                  <dd className={`rounded px-1.5 transition-colors ${updated && (k === 'Progress' || k === 'Portal') ? 'bg-signal font-semibold' : v === 'Not set' ? 'text-muted' : ''}`}>{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex min-h-16 flex-col items-center justify-center gap-1 text-center">
            {stage.wire && (
              <>
                <span aria-hidden className="text-3xl leading-none text-cobalt max-md:rotate-90">{stage.from === 'hubspot' ? '→' : at === 2 ? '⇄' : '←'}</span>
                <span className="wrap-anywhere text-sm font-medium">{stage.wire}</span>
              </>
            )}
          </div>

          <div className={`rounded-xl border-2 p-5 transition-colors ${hasPortal ? 'bg-white' : 'border-dashed'} ${stage.from === 'portal' ? 'border-cobalt' : 'border-[#aab4cf]'}`}>
            <p className="text-sm font-semibold text-cobalt">Client portal</p>
            {hasPortal ? (
              <>
                <p className="mt-1 font-display text-lg font-semibold">Welcome, Theo</p>
                <ul className="mt-3 space-y-1.5 text-base">
                  {STEPS.map((s, i) => (
                    <li key={s} className="flex items-center gap-2">
                      <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full text-xs ${updated && i === 0 ? 'bg-done text-white' : 'border border-[#8a94b0]'}`}>{updated && i === 0 ? '✓' : ''}</span>
                      {s}
                    </li>
                  ))}
                </ul>
              </>
            ) : <p className="mt-1 text-muted">{at === 2 ? 'Reading the ticket…' : 'Nothing here yet'}</p>}
          </div>
        </div>

        <div className="mt-5 flex gap-3">
          <button type="button" disabled={at === 0} onClick={() => setAt(at - 1)} className="min-h-10 rounded-lg border border-[#8a94b0] bg-white px-4 font-medium disabled:opacity-50">Back</button>
          <button type="button" onClick={() => setAt(updated ? 0 : at + 1)} className="min-h-10 rounded-lg bg-cobalt px-4 font-medium text-white hover:bg-cobalt-dark">{updated ? 'Start over' : 'Next'}</button>
        </div>
      </div>
    </div>
  )
}
