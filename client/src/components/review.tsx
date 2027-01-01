import { useState } from 'react'
import { api, useSend } from '../lib/api'
import type { Step } from '../lib/types'
import { Button, Notice } from './ui'

/** Where a client approves finished work or sends it back with notes. */
export function Review({ projectId, step, onDone }: { projectId: string; step: Step; onDone: (approved: boolean) => void }) {
  const [asking, setAsking] = useState(false)
  const [notes, setNotes] = useState('')
  const send = useSend(async (approved: boolean) => {
    await api('POST', `/portal/${projectId}/steps/${step.id}/review`, { approved, notes: approved ? '' : notes })
    onDone(approved)
  })
  const link = typeof step.values.review_link === 'string' ? step.values.review_link : null

  return (
    <div className="space-y-4">
      <p>{link ? 'Take a look, then approve it or tell us what to change.' : 'Your project lead will share it in Messages. Approve it here, or tell us what to change.'}</p>
      {link && <a href={link} target="_blank" rel="noreferrer" className="link inline-block">Open the preview (new tab)</a>}
      {asking ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); send.mutate(false) }}>
          <label className="block font-medium">What should we change?
            <textarea required autoFocus rows={4} maxLength={4000} className="input mt-1" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!notes.trim() || send.isPending}>Send changes</Button>
            <Button look="secondary" disabled={send.isPending} onClick={() => setAsking(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button disabled={send.isPending} onClick={() => send.mutate(true)}>Approve</Button>
          <Button look="secondary" disabled={send.isPending} onClick={() => setAsking(true)}>Request changes</Button>
        </div>
      )}
      {send.error && <Notice>{send.error.message}</Notice>}
    </div>
  )
}
