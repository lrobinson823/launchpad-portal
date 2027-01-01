import { useEffect, useRef, useState } from 'react'
import { api, useSend } from '../lib/api'
import { timeAgo } from '../lib/format'
import type { Conversation, Project } from '../lib/types'
import { Button, Notice, UnreadBadge } from './ui'

type Viewer = 'client' | 'staff'

export const unreadIn = (conversations: Conversation[], viewer: Viewer) =>
  conversations.flatMap((c) => c.messages).filter((m) => m.role !== viewer && !m.readAt).length

function NewConversation({ base, project, onClose, onCreated }: {
  base: string; project: Project; onClose: () => void; onCreated: (id: string) => void
}) {
  const [form, setForm] = useState({ subject: '', stepId: '', body: '' })
  const create = useSend(() => api<{ id: string }>('POST', base, { ...form, stepId: form.stepId || null }))
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); create.mutate(undefined, { onSuccess: ({ id }) => onCreated(id) }) }}>
      <h3 className="text-lg">New conversation</h3>
      <label className="block text-sm font-medium">Subject
        <input required autoFocus maxLength={100} className="input mt-1" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
      </label>
      <label className="block text-sm font-medium">About
        <select className="input mt-1" value={form.stepId} onChange={(e) => setForm({ ...form, stepId: e.target.value })}>
          <option value="">The whole project</option>
          {project.steps.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">Message
        <textarea required rows={4} maxLength={4000} className="input mt-1" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
      </label>
      {create.error && <Notice>{create.error.message}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!form.subject.trim() || !form.body.trim() || create.isPending}>Send message</Button>
        <Button look="secondary" onClick={onClose}>Cancel</Button>
      </div>
    </form>
  )
}

function Thread({ base, conversation, about, viewer, visible, draft, setDraft, onBack }: {
  base: string; conversation: Conversation; about?: string; viewer: Viewer; visible: boolean
  draft: string; setDraft: (text: string) => void; onBack: () => void
}) {
  const url = `${base}/${conversation.id}`
  const list = useRef<HTMLOListElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const send = useSend(() => api('POST', `${url}/messages`, { body: draft }))
  const resolve = useSend((resolved: boolean) => api('PUT', `${url}/resolved`, { resolved }))
  const { mutate: markRead } = useSend(() => api('POST', `${url}/read`))

  const count = conversation.messages.length
  const hasUnread = unreadIn([conversation], viewer) > 0
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => { if (hasUnread && visible) markRead(undefined) }, [hasUnread, visible, markRead])
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }) }, [count, visible])

  return (
    <div>
      <button type="button" className="link" onClick={onBack}>All conversations</button>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 ref={heading} tabIndex={-1} className="wrap-anywhere text-lg outline-none">{conversation.subject}</h3>
          {about && <p className="text-sm text-muted">About: {about}</p>}
        </div>
        <Button look="secondary" disabled={resolve.isPending} onClick={() => resolve.mutate(!conversation.resolvedAt)}>
          {conversation.resolvedAt ? 'Reopen' : 'Mark resolved'}
        </Button>
      </div>
      {resolve.error && <div className="mt-3"><Notice>{resolve.error.message}</Notice></div>}

      <ol ref={list} tabIndex={0} aria-label="Messages in this conversation" className="my-4 max-h-96 space-y-4 overflow-y-auto">
        {conversation.messages.map((m) => (
          <li key={m.id} className={m.role === viewer ? 'pl-8' : 'pr-8'}>
            <p className={`wrap-anywhere rounded-lg px-3.5 py-2.5 whitespace-pre-wrap ${m.role === viewer ? 'bg-[#e8edfe]' : 'bg-wash'}`}>{m.body}</p>
            <p className="mt-1 text-sm text-muted">{m.authorName}, {timeAgo(m.createdAt)}</p>
          </li>
        ))}
      </ol>
      <div aria-live="polite">
        {conversation.resolvedAt && (
          <p className="mb-4 rounded-lg bg-[#dcf3e9] px-3.5 py-2.5 text-[#07583d]">
            Resolved by {conversation.resolvedBy}, {timeAgo(conversation.resolvedAt)}. Replying opens it again.
          </p>
        )}
      </div>

      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) send.mutate(undefined, { onSuccess: () => setDraft('') }) }}>
        <label className="block text-sm font-medium">Reply
          <textarea className="input mt-1" rows={3} maxLength={4000} value={draft} onChange={(e) => setDraft(e.target.value)} />
        </label>
        {send.error && <Notice>{send.error.message}</Notice>}
        <Button type="submit" disabled={!draft.trim() || send.isPending}>Send reply</Button>
      </form>
    </div>
  )
}

export function Messages({ project, viewer, visible = true, startOpen = null }: {
  project: Project; viewer: Viewer; visible?: boolean; startOpen?: string | null
}) {
  const base = `${viewer === 'staff' ? '/staff/projects' : '/portal'}/${project.id}/conversations`
  const [openId, setOpenId] = useState<string | null>(startOpen)
  const [showResolved, setShowResolved] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const aboutStep = (c: Conversation) => project.steps.find((s) => s.id === c.stepId)?.title
  const current = project.conversations.find((c) => c.id === openId)
  const groups = {
    open: project.conversations.filter((c) => !c.resolvedAt),
    resolved: project.conversations.filter((c) => c.resolvedAt),
  }
  const shown = showResolved ? groups.resolved : groups.open

  return (
    <section aria-labelledby="messages-title" className="panel p-5">
      <h2 id="messages-title" className="text-xl">Messages</h2>
      <p className="mb-4 text-sm text-muted">{viewer === 'client' ? `With ${project.leadName}, your project lead` : `With ${project.contactName}`}</p>

      {openId === 'new' ? (
        <NewConversation base={base} project={project} onClose={() => setOpenId(null)} onCreated={(id) => { setShowResolved(false); setOpenId(id) }} />
      ) : current ? (
        <Thread key={current.id} base={base} conversation={current} about={aboutStep(current)} viewer={viewer} visible={visible}
          draft={drafts[current.id] ?? ''} setDraft={(text) => setDrafts((d) => ({ ...d, [current.id]: text }))} onBack={() => setOpenId(null)} />
      ) : (
        <>
          <Button onClick={() => setOpenId('new')}>New conversation</Button>
          <div role="group" aria-label="Filter conversations" className="mt-4 flex gap-2">
            {([['Open', groups.open, false], ['Resolved', groups.resolved, true]] as const).map(([name, items, value]) => (
              <button key={name} type="button" aria-pressed={showResolved === value} onClick={() => setShowResolved(value)}
                className={`flex items-center rounded-lg border px-3 py-1.5 font-medium ${showResolved === value ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:border-ink'}`}>
                {name} ({items.length})
                {showResolved !== value && <UnreadBadge count={unreadIn(items, viewer)} />}
              </button>
            ))}
          </div>
          {shown.length === 0 && (
            <p className="mt-4 text-muted">{showResolved ? 'Nothing resolved yet.' : 'No open conversations. Start one to ask a question.'}</p>
          )}
          <ul className="mt-2 divide-y divide-line">
            {shown.map((c) => {
              const last = c.messages[c.messages.length - 1]
              const unread = unreadIn([c], viewer)
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setOpenId(c.id)} className="block w-full rounded-lg px-2 py-3 text-left hover:bg-wash">
                    <span className="flex items-start justify-between gap-2">
                      <span className={`wrap-anywhere ${unread ? 'font-semibold' : 'font-medium'}`}>{c.subject}</span>
                      <UnreadBadge count={unread} />
                    </span>
                    {aboutStep(c) && <span className="block text-sm text-muted">About: {aboutStep(c)}</span>}
                    {last && <span className="mt-1 block truncate text-sm">{last.role === viewer ? 'You' : last.authorName.split(' ')[0]}: {last.body}</span>}
                    <span className="block text-sm text-muted">{timeAgo(c.lastMessageAt)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
