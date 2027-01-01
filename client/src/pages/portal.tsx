import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Messages } from '../components/messages'
import { Review } from '../components/review'
import { StepForm } from '../components/step-form'
import { Notice, PageState, ProgressBar, StateBadge } from '../components/ui'
import { useGet } from '../lib/api'
import { isClientTurn } from '../lib/format'
import type { Project, Step } from '../lib/types'

function Marker({ step, number }: { step: Step; number: number }) {
  const done = step.state === 'complete'
  return (
    <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full font-display font-semibold ${
      done ? 'bg-done text-white' : step.state === 'locked' ? 'border border-line bg-white text-muted' : 'bg-ink text-white'}`}>
      {done ? '✓' : number}
    </span>
  )
}

export function PortalPage() {
  const { id = '' } = useParams()
  const { data: project, error } = useGet<Project>(`/portal/${id}`)
  const [chosen, setChosen] = useState<string | null>()
  const [notice, setNotice] = useState('')
  const noticeBox = useRef<HTMLDivElement>(null)
  useEffect(() => { if (notice) noticeBox.current?.scrollIntoView({ block: 'center' }) }, [notice])
  if (!project) return <PageState error={error} />

  // Until the client picks a step, open the first one that needs them.
  const next = project.steps.find(isClientTurn)
  const openId = chosen === undefined ? next?.id : chosen
  // A nudge stands until the client does something.
  const nudged = project.lastNudgedAt && project.lastNudgedAt > project.waitingSince
  const firstName = project.contactName.split(' ')[0]
  const heading = project.waitingOn === 'nobody' ? `You're live, ${firstName}!` : `Welcome, ${firstName}`
  const summary = project.waitingOn === 'client' && next ? `Next for you: ${next.state === 'in_review' ? 'review your ' + next.title.toLowerCase() : next.title}`
    : project.waitingOn === 'team' ? 'Nothing needed from you right now. Our team is working on the next step.'
    : 'Every step is complete. Message us any time you need a hand.'

  return (
    <>
      <div className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <p className="text-white/80">{project.companyName}</p>
          <h1 className="mt-1 text-4xl">{heading}</h1>
          <p className="mt-2 text-lg text-white/85">{summary}</p>
          <div className="mt-6 flex max-w-xl items-center gap-4">
            <div className="flex-1"><ProgressBar dark percent={project.percent} label="Onboarding progress" /></div>
            <span className="whitespace-nowrap">{project.completed} of {project.total} steps</span>
          </div>
        </div>
      </div>

      {nudged && next && (
        <div className="bg-signal">
          <p className="mx-auto max-w-6xl px-4 py-3 font-medium">{project.leadName} is waiting on you for "{next.title}".</p>
        </div>
      )}

      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-start gap-6 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Your steps" className="min-w-0">
          <div ref={noticeBox} aria-live="polite">{notice && <div className="mb-4"><Notice tone="info">{notice}</Notice></div>}</div>
          <ol className="space-y-3">
            {project.steps.map((step, i) => {
              const canOpen = step.state === 'in_review' || (step.kind === 'form' && step.state !== 'locked')
              const isOpen = canOpen && step.id === openId
              const title = (
                <>
                  <Marker step={step} number={i + 1} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg font-semibold">{step.title}</span>
                    <span className="block text-muted">
                      {step.state === 'locked' ? `Opens after: ${step.waitingFor.join(', ')}` : step.description}
                    </span>
                    {step.kind === 'status' && step.state !== 'complete' && step.state !== 'in_review' && <span className="block text-sm text-muted">Our team handles this one.</span>}
                  </span>
                  <StateBadge state={step.state} />
                </>
              )
              const row = 'flex w-full items-start gap-4 p-5 text-left'
              return (
                <li key={step.id} className="panel">
                  <h2 className="font-sans font-normal">
                    {canOpen ? (
                      <button type="button" aria-expanded={isOpen} className={`${row} rounded-xl`}
                        onClick={() => { setChosen(isOpen ? null : step.id); setNotice('') }}>{title}</button>
                    ) : <span className={row}>{title}</span>}
                  </h2>
                  {isOpen && (
                    <div className="border-t border-line p-5 sm:pl-18">
                      {step.kind === 'status' ? (
                        <Review projectId={project.id} step={step} onDone={(approved) => {
                          setChosen(undefined)
                          setNotice(approved ? `Approved! "${step.title}" is complete.` : 'Thanks, your notes are with the team. You can follow up in Messages.')
                        }} />
                      ) : (
                        <StepForm projectId={project.id} step={step} onDone={(submitted) => {
                          setChosen(submitted ? undefined : null)
                          setNotice(submitted ? `Thanks! "${step.title}" is submitted.` : 'Saved. Come back to it whenever you like.')
                        }} />
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        </section>
        <Messages project={project} viewer="client" />
      </div>
    </>
  )
}
