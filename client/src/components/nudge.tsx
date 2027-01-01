import { api, useSend } from '../lib/api'
import { timeAgo } from '../lib/format'
import { Button } from './ui'

const DAY_MS = 86_400_000

export function NudgeButton({ project }: { project: { id: string; companyName: string; lastNudgedAt: string | null } }) {
  const nudge = useSend(() => api('POST', `/staff/projects/${project.id}/nudge`))
  if (project.lastNudgedAt && Date.now() - new Date(project.lastNudgedAt).getTime() < DAY_MS) {
    return <span className="text-sm text-muted">Nudged {timeAgo(project.lastNudgedAt)}</span>
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button look="secondary" aria-label={`Send ${project.companyName} a nudge`} disabled={nudge.isPending} onClick={() => nudge.mutate(undefined)}>Send a nudge</Button>
      {nudge.error && <span role="alert" className="text-sm text-alert">{nudge.error.message}</span>}
    </span>
  )
}
