export type Service = 'general' | 'website' | 'software' | 'automation'
export type Status = 'not_started' | 'in_progress' | 'in_review' | 'complete'
export type StepState = Status | 'locked'
export type FieldType = 'text' | 'textarea' | 'email' | 'url' | 'date' | 'select' | 'multiselect' | 'checkbox'
export type Values = Record<string, unknown>

export interface Field {
  key: string
  label: string
  type: FieldType
  required: boolean
  help?: string
  options?: string[]
  showIf?: { field: string; equals: string }
}

export interface Step {
  id: string
  service: Service
  kind: 'form' | 'status'
  title: string
  description: string
  fields: Field[]
  state: StepState
  waitingFor: string[]
  values: Values
  prefilled: string[]
  completedAt: string | null
}

export interface Message {
  id: string
  role: 'client' | 'staff'
  authorName: string
  body: string
  readAt: string | null
  createdAt: string
}

export interface Conversation {
  id: string
  stepId: string | null
  subject: string
  resolvedAt: string | null
  resolvedBy: string | null
  lastMessageAt: string
  messages: Message[]
}

interface ProjectBase {
  id: string
  companyName: string
  contactName: string
  contactEmail: string
  phone: string
  website: string
  services: Service[]
  createdAt: string
  completed: number
  total: number
  percent: number
  waitingOn: 'client' | 'team' | 'nobody'
  waitingSince: string
  lastNudgedAt: string | null
  /** Days since a client we're waiting on did anything. Null if they aren't quiet. */
  quietDays: number | null
}

export interface InboxItem {
  id: string
  subject: string
  resolvedAt: string | null
  lastMessageAt: string
  projectId: string
  companyName: string
  stepTitle: string | null
  lastMessage: { role: 'client' | 'staff'; authorName: string; body: string } | null
  unread: number
}

export interface ProjectSummary extends ProjectBase {
  unread: number
  nextStep: string | null
}

export interface Project extends ProjectBase {
  steps: Step[]
  conversations: Conversation[]
  leadName: string
}

export interface StaffProject extends Project {
  hubspotTicketId: string
  activity: { id: string; actor: string; text: string; createdAt: string }[]
}

export interface StepTemplate {
  id: string
  service: Service
  kind: 'form' | 'status'
  title: string
  description: string
  active: boolean
  fields: Field[]
  hubspotProperty: string | null
  key: string
  dependsOn: string[]
}

export interface CrmPanel {
  mode: 'simulated' | 'live'
  tickets: { id: string; companyName: string; contactName: string; properties: Record<string, string | null> }[]
  events: {
    id: string; direction: 'in' | 'out' | 'hubspot'; ticketId: string; summary: string
    payload: Record<string, string>; ok: boolean; error: string | null; createdAt: string
  }[]
  projects: { id: string; hubspotTicketId: string; companyName: string }[]
}
