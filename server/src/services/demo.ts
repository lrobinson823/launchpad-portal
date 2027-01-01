import type { Prisma } from '@prisma/client'
import { config } from '../config'
import { crm } from '../crm'
import { db } from '../db'
import { HttpError } from '../errors'
import { DEFAULT_STEPS } from './default-steps'
import { STAFF_NAME } from './projects'
import { pullTicket, pushProject } from './sync'

/** Restores the original steps without touching steps that already exist elsewhere. */
export async function installDefaultSteps() {
  for (const [i, step] of DEFAULT_STEPS.entries()) {
    const data = {
      ...step,
      fields: (step.fields ?? []) as unknown as Prisma.InputJsonValue,
      dependsOn: step.dependsOn ?? [],
      hubspotProperty: step.hubspotProperty ?? null,
      sortOrder: (i + 1) * 10,
      active: true,
    }
    await db.stepTemplate.upsert({ where: { key: step.key }, update: data, create: data })
  }
}

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000)
const dateIn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

const kickoff = (business_summary: string, goal: string, days: number) => ({
  business_summary, goal, audience: ['Our customers', 'Our staff'], target_launch: dateIn(days), fixed_deadline: 'No, it is a goal',
})
const team = (approver_name: string, approver_email: string) => ({
  approver_name, approver_email, channel: 'Email', update_rhythm: 'Weekly',
})

interface DemoClient {
  company: string
  contact: string
  email: string
  phone: string
  website: string
  age: number
  /** Hours since the client last acted. */
  idle: number
  reviewLink?: { step: string; path: string }
  properties: Record<string, string>
  answers: Record<string, object>
  draft?: { key: string; values: object }
  conversations: {
    subject: string
    step?: string
    resolved?: boolean
    messages: { role: 'client' | 'staff'; body: string; hours: number; unread?: boolean }[]
  }[]
}

const CLIENTS: DemoClient[] = [
  {
    company: 'Juniper Home Goods', contact: 'Priya Shah', email: 'priya@juniperhome.example', phone: '555-0142', website: '', age: 700, idle: 30,
    properties: { lp_services: 'website', lp_design_status: 'complete' },
    answers: {
      kickoff: kickoff('Handmade furniture and home goods, sold in two shops.', 'Sell online without taking orders by email.', 6),
      team: team('Priya Shah', 'priya@juniperhome.example'),
      website_brief: { pages: ['Home', 'Online store', 'About', 'Contact'], look: 'Warm and personal', has_brand: 'Yes', brand_link: 'https://drive.example.com/juniper', copywriting: 'Split it' },
      website_launch: { domain: 'juniperhome.example', registrar: 'Cloudflare', dns_help: 'Launchpad, we will invite you', launch_ok: true },
      signoff: { training: 'Yes, live', support_plan: 'Monthly plan', feedback: 'Always knew what was next.', approved: true },
    },
    conversations: [
      {
        subject: 'First online order', resolved: true,
        messages: [
          { role: 'client', body: 'The first online order came in this morning. Thank you!', hours: 30 },
          { role: 'staff', body: 'Congratulations, Priya! We are keeping an eye on checkout this week.', hours: 29 },
        ],
      },
    ],
  },
  {
    company: 'Fieldline Logistics', contact: 'Marcus Bell', email: 'marcus@fieldline.example', phone: '555-0178', website: 'https://fieldline.example', age: 340, idle: 3,
    properties: { lp_services: 'software;automation', lp_build_status: 'in_progress', lp_automation_status: 'complete' },
    answers: {
      kickoff: kickoff('Regional freight with 60 drivers across three states.', 'Dispatch should stop retyping orders into three systems.', 45),
      team: team('Dana Whitlock', 'dana@fieldline.example'),
      software_requirements: { problem: 'Dispatchers assign loads from a spreadsheet and phone each driver.', must_have: 'Assign loads, show driver status, text drivers their stops.', users: '51 to 250', platforms: ['Desktop browser', 'Phone browser'], sensitive_data: 'No' },
      systems: { tools: ['QuickBooks', 'Google Workspace', 'Slack'], repetitive_task: 'Copying delivered loads into invoices.', hours: '16 to 40', failure_contact: 'dana@fieldline.example' },
    },
    conversations: [
      { subject: 'Driver texts in Spanish', step: 'software_build', messages: [{ role: 'client', body: 'Can drivers get their stops in Spanish as well?', hours: 3, unread: true }] },
      {
        subject: 'Invoice automation results', step: 'automation_build', resolved: true,
        messages: [
          { role: 'staff', body: 'The invoice automation is live. The first 40 loads matched your books exactly.', hours: 50 },
          { role: 'client', body: 'Checked on our side too. This is great.', hours: 48 },
        ],
      },
    ],
  },
  {
    company: 'Northside Dental Group', contact: 'Elena Rossi', email: 'elena@northsidedental.example', phone: '555-0113', website: 'https://northsidedental.example', age: 220, idle: 110,
    reviewLink: { step: 'website_design', path: '/samples/northside.html' },
    properties: { lp_services: 'website;automation', lp_design_status: 'in_review' },
    answers: {
      kickoff: kickoff('Four dental offices with one front-desk team.', 'New patients should be able to book online.', 60),
      team: team('Elena Rossi', 'elena@northsidedental.example'),
      website_brief: { pages: ['Home', 'Services', 'Booking', 'Contact'], look: 'Clean and minimal', has_brand: 'No, we need them', copywriting: 'Launchpad' },
    },
    draft: { key: 'systems', values: { tools: ['Google Workspace', 'Stripe'], repetitive_task: 'Calling patients to confirm appointments.' } },
    conversations: [
      { subject: 'Website ready to look at', step: 'website_design', messages: [{ role: 'staff', body: 'Your new site is ready to review. Open the preview from your checklist, then approve it or tell us what to change.', hours: 106, unread: true }] },
      {
        subject: 'Logo directions', step: 'website_design',
        messages: [
          { role: 'client', body: 'How many logo options will we see?', hours: 112 },
          { role: 'staff', body: 'Two directions. You can mix and match from there.', hours: 110 },
        ],
      },
    ],
  },
  {
    company: 'Harbor & Pine Coffee', contact: 'Theo Lindqvist', email: 'theo@harborpine.example', phone: '555-0196', website: 'https://harborpine.example', age: 5, idle: 5,
    properties: { lp_services: 'website', lp_target_launch: dateIn(75) },
    answers: {},
    conversations: [
      { subject: 'Welcome to Launchpad', messages: [{ role: 'staff', body: 'Welcome aboard, Theo! Start with the first step and message me here with any questions.', hours: 4, unread: true }] },
    ],
  },
]

/** Most clients the demo holds at once, samples included. */
const MAX_CLIENTS = 10

/**
 * Keeps the demo small. On a public demo the oldest client a visitor added makes way, so one person
 * filling it up never blocks the next. Anywhere else nothing is deleted without asking.
 */
export async function makeRoomForClient(replaceOldest: boolean) {
  if (crm.mode !== 'simulated') return
  const clients = await db.project.findMany({ where: { crmMode: 'simulated' }, orderBy: { createdAt: 'asc' }, select: { id: true, hubspotTicketId: true } })
  if (clients.length < MAX_CLIENTS) return
  if (!replaceOldest) throw new HttpError(409, `The demo holds up to ${MAX_CLIENTS} clients. Use Reset demo to go back to the samples.`)
  // Samples are backdated, so they always come first.
  const extra = clients.slice(CLIENTS.length, clients.length - MAX_CLIENTS + CLIENTS.length + 1)
  const tickets = extra.map((c) => c.hubspotTicketId)
  await db.$transaction([
    db.project.deleteMany({ where: { id: { in: extra.map((c) => c.id) } } }),
    db.syncEvent.deleteMany({ where: { crmMode: 'simulated', ticketId: { in: tickets } } }),
    db.simTicket.deleteMany({ where: { id: { in: tickets } } }),
  ])
}

// Shared, so two resets at once cannot mix their clients together.
let resetting: Promise<void> | null = null

/** Wipes the simulated data and rebuilds the sample clients. Never touches live HubSpot projects. */
export function resetDemo() {
  resetting ??= rebuild().finally(() => { resetting = null })
  return resetting
}

async function rebuild() {
  if (crm.mode !== 'simulated') throw new HttpError(409, 'Reset only works with the HubSpot simulator')
  await db.project.deleteMany({ where: { crmMode: 'simulated' } })
  await db.syncEvent.deleteMany({ where: { crmMode: 'simulated' } })
  await db.simTicket.deleteMany()
  const custom = { key: { notIn: DEFAULT_STEPS.map((s) => s.key) } }
  await db.stepTemplate.deleteMany({ where: { ...custom, projectSteps: { none: {} } } })
  await db.stepTemplate.updateMany({ where: custom, data: { active: false } })
  await installDefaultSteps()
  const stepIds = new Map((await db.stepTemplate.findMany()).map((s) => [s.key, s]))

  for (const client of CLIENTS) {
    const ticketId = await crm.createTicket({
      companyName: client.company, contactName: client.contact, contactEmail: client.email,
      phone: client.phone, website: client.website, properties: client.properties,
    })
    const projectId = (await pullTicket(ticketId))!
    await db.project.update({ where: { id: projectId }, data: { createdAt: hoursAgo(client.age), waitingSince: hoursAgo(client.idle) } })
    await db.activity.updateMany({ where: { projectId }, data: { createdAt: hoursAgo(client.age * 0.4) } })
    await db.activity.updateMany({ where: { projectId, text: { startsWith: 'Project created' } }, data: { createdAt: hoursAgo(client.age) } })
    await db.projectStep.updateMany({ where: { projectId, status: 'complete' }, data: { completedAt: hoursAgo(client.age * 0.4) } })

    for (const [i, [key, values]] of Object.entries(client.answers).entries()) {
      const step = stepIds.get(key)!
      const late = key === 'signoff' || key === 'website_launch'
      const at = hoursAgo(late ? client.age * 0.1 - i : client.age * 0.9 - i)
      await db.projectStep.create({ data: { projectId, stepId: step.id, status: 'complete', values, completedAt: at } })
      await db.activity.create({ data: { projectId, actor: client.contact, text: `Submitted "${step.title}"`, createdAt: at } })
    }
    if (client.reviewLink) {
      await db.projectStep.update({
        where: { projectId_stepId: { projectId, stepId: stepIds.get(client.reviewLink.step)!.id } },
        data: { values: { review_link: config.publicUrl + client.reviewLink.path } },
      })
    }
    if (client.draft) {
      await db.projectStep.create({
        data: { projectId, stepId: stepIds.get(client.draft.key)!.id, status: 'in_progress', values: client.draft.values },
      })
    }
    for (const c of client.conversations) {
      const last = hoursAgo(Math.min(...c.messages.map((m) => m.hours)))
      await db.conversation.create({
        data: {
          projectId, subject: c.subject, stepId: c.step ? stepIds.get(c.step)!.id : null,
          createdAt: hoursAgo(Math.max(...c.messages.map((m) => m.hours))), lastMessageAt: last,
          resolvedAt: c.resolved ? last : null, resolvedBy: c.resolved ? STAFF_NAME : null,
          messages: {
            create: c.messages.map((m) => ({
              role: m.role, body: m.body, createdAt: hoursAgo(m.hours),
              authorName: m.role === 'staff' ? STAFF_NAME : client.contact,
              readAt: m.unread ? null : hoursAgo(m.hours - 1),
            })),
          },
        },
      })
    }
    await pushProject(projectId)
  }
}
