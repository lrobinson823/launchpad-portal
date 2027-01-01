import { randomInt } from 'node:crypto'
import type { SimTicket } from '@prisma/client'
import { db } from './db'
import { HttpError } from './errors'

export interface ClientDetails {
  companyName: string
  contactName: string
  contactEmail: string
  phone: string
  website: string
}

export interface CrmTicket extends ClientDetails {
  id: string
  properties: Record<string, string | null>
}

export interface NewTicket extends ClientDetails {
  properties: Record<string, string>
}

/** The ticket properties that drive delivery steps. */
export const STATUS_PROPERTIES = ['lp_design_status', 'lp_build_status', 'lp_automation_status'] as const

const toTicket = (row: SimTicket): CrmTicket => ({
  id: row.id,
  companyName: row.companyName,
  contactName: row.contactName,
  contactEmail: row.contactEmail,
  phone: row.phone,
  website: row.website,
  properties: row.properties as Record<string, string | null>,
})

/** Stands in for HubSpot. Tickets live in their own table, and the portal only reaches them through here. */
export const crm = {
  async listTickets() {
    return (await db.simTicket.findMany({ orderBy: { createdAt: 'desc' } })).map(toTicket)
  },

  async getTicket(id: string) {
    const row = await db.simTicket.findUnique({ where: { id } })
    if (!row) throw new HttpError(404, `Ticket ${id} was not found`)
    return toTicket(row)
  },

  async createTicket(input: NewTicket) {
    const row = await db.simTicket.create({ data: { id: String(randomInt(40_000_000_000, 49_999_999_999)), ...input } })
    return row.id
  },

  async updateTicket(id: string, properties: Record<string, string>) {
    const ticket = await crm.getTicket(id)
    await db.simTicket.update({ where: { id }, data: { properties: { ...ticket.properties, ...properties } } })
  },

  async updateClient(id: string, changes: Partial<ClientDetails>) {
    await crm.getTicket(id)
    await db.simTicket.update({ where: { id }, data: changes })
  },
}
