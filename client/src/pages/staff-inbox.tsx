import { Link } from 'react-router-dom'
import { PageState, Tabs, UnreadBadge, useTab } from '../components/ui'
import { useGet } from '../lib/api'
import { timeAgo } from '../lib/format'
import type { InboxItem } from '../lib/types'

const TABS = { reply: 'Needs a reply', open: 'All open', resolved: 'Resolved' }
type Tab = keyof typeof TABS
const TAB_IDS = Object.keys(TABS) as Tab[]

const belongs = (c: InboxItem, tab: Tab) =>
  tab === 'resolved' ? !!c.resolvedAt : !c.resolvedAt && (tab === 'open' || c.lastMessage?.role === 'client')

export function StaffInboxPage() {
  const { data, error } = useGet<InboxItem[]>('/staff/conversations')
  const tab = useTab(TAB_IDS)
  if (!data) return <PageState error={error} />
  const shown = data.filter((c) => belongs(c, tab))

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-3xl">Messages</h1>
      <p className="mt-1 text-muted">Conversations from every client, newest first.</p>
      <div className="mt-6">
        <Tabs label="Conversations" current={tab} tabs={TAB_IDS.map((t) => ({ id: t, name: `${TABS[t]} (${data.filter((c) => belongs(c, t)).length})` }))} />
      </div>
      {shown.length === 0 ? (
        <p className="mt-6 text-muted">{tab === 'reply' ? 'You are all caught up.' : 'Nothing here yet.'}</p>
      ) : (
        <ul className="panel mt-6 divide-y divide-line">
          {shown.map((c) => (
            <li key={c.id}>
              <Link to={`/staff/projects/${c.projectId}?tab=messages&conversation=${c.id}`} className="block p-5 hover:bg-wash">
                <span className="flex items-start justify-between gap-3">
                  <span className={`wrap-anywhere ${c.unread ? 'font-semibold' : 'font-medium'}`}>{c.subject}</span>
                  <span className="flex shrink-0 items-center text-sm text-muted">{timeAgo(c.lastMessageAt)}<UnreadBadge count={c.unread} /></span>
                </span>
                <span className="block text-sm text-muted">{c.companyName}{c.stepTitle && `, about ${c.stepTitle}`}</span>
                {c.lastMessage && <span className="mt-1 block truncate">{c.lastMessage.role === 'staff' ? 'You' : c.lastMessage.authorName.split(' ')[0]}: {c.lastMessage.body}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
