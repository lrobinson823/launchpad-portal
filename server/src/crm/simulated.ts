import { randomInt } from 'node:crypto'
import type { SimTicket } from '@prisma/client'
import { db } from '../db'
import { HttpError } from '../errors'
import type { CrmClient, CrmTicket } from './types'

const toTicket = (row: SimTicket): CrmTicket => ({
  id: row.id,
  companyName: row.companyName,
  contactName: row.contactName,
  contactEmail: row.contactEmail,
  phone: row.phone,
  website: row.website,
  properties: row.properties as Record<string, string | null>,
})

export const simulatedCrm: CrmClient = {
  mode: 'simulated',

  async listTickets() {
    return (await db.simTicket.findMany({ orderBy: { createdAt: 'desc' } })).map(toTicket)
  },

  async getTicket(id) {
    const row = await db.simTicket.findUnique({ where: { id } })
    if (!row) throw new HttpError(404, `Ticket ${id} was not found`)
    return toTicket(row)
  },

  async createTicket(input) {
    const row = await db.simTicket.create({ data: { id: String(randomInt(40_000_000_000, 49_999_999_999)), ...input } })
    return row.id
  },

  async updateTicket(id, properties) {
    const ticket = await this.getTicket(id)
    await db.simTicket.update({ where: { id }, data: { properties: { ...ticket.properties, ...properties } } })
  },

  async updateClient(id, changes) {
    await this.getTicket(id)
    await db.simTicket.update({ where: { id }, data: changes })
  },
}
