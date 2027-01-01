import { HttpError } from '../errors'
import { PROPERTY_NAMES } from './properties'
import type { CrmClient, CrmTicket } from './types'

interface HubspotObject {
  id: string
  properties: Record<string, string | null>
  associations?: Record<string, { results: { id: string }[] }>
}

export class HubspotError extends HttpError {
  constructor(public hubspotStatus: number, message: string) {
    super(502, `HubSpot: ${message}`)
  }
}

export function hubspotRequest(token: string) {
  return async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`https://api.hubapi.com${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
    const text = await res.text()
    if (!res.ok) {
      let message = `request failed with status ${res.status}`
      try { message = JSON.parse(text).message ?? message } catch { /* not JSON */ }
      throw new HubspotError(res.status, message)
    }
    return (text ? JSON.parse(text) : undefined) as T
  }
}

export function createLiveCrm(token: string): CrmClient {
  const request = hubspotRequest(token)

  async function findOrCreateContact(name: string, email: string, phone: string): Promise<string> {
    const [firstname, ...rest] = name.split(' ')
    try {
      const contact = await request<HubspotObject>('POST', '/crm/v3/objects/contacts', {
        properties: { email, firstname, lastname: rest.join(' '), phone },
      })
      return contact.id
    } catch (err) {
      if (!(err instanceof HubspotError) || err.hubspotStatus !== 409) throw err
      const existing = await request<HubspotObject>('GET', `/crm/v3/objects/contacts/${encodeURIComponent(email)}?idProperty=email`)
      return existing.id
    }
  }

  return {
    mode: 'live',

    async listTickets() {
      const found = await request<{ results: HubspotObject[] }>('POST', '/crm/v3/objects/tickets/search', {
        filterGroups: [{ filters: [{ propertyName: 'lp_services', operator: 'HAS_PROPERTY' }] }],
        sorts: [{ propertyName: 'createdate', direction: 'DESCENDING' }],
        limit: 25,
      })
      const tickets: CrmTicket[] = []
      for (const { id } of found.results) tickets.push(await this.getTicket(id))
      return tickets
    },

    async getTicket(id) {
      const ticket = await request<HubspotObject>(
        'GET',
        `/crm/v3/objects/tickets/${encodeURIComponent(id)}?properties=subject,${PROPERTY_NAMES.join(',')}&associations=companies,contacts`,
      )
      const companyId = ticket.associations?.companies?.results[0]?.id
      const contactId = ticket.associations?.contacts?.results[0]?.id
      const [company, contact] = await Promise.all([
        companyId ? request<HubspotObject>('GET', `/crm/v3/objects/companies/${companyId}?properties=name,website`) : null,
        contactId ? request<HubspotObject>('GET', `/crm/v3/objects/contacts/${contactId}?properties=firstname,lastname,email,phone`) : null,
      ])
      const { subject, ...properties } = ticket.properties
      const contactName = [contact?.properties.firstname, contact?.properties.lastname].filter(Boolean).join(' ')
      return {
        id: ticket.id,
        companyName: company?.properties.name || subject || `Ticket ${ticket.id}`,
        contactName: contactName || 'Client',
        contactEmail: contact?.properties.email ?? '',
        phone: contact?.properties.phone ?? '',
        website: company?.properties.website ?? '',
        properties,
      }
    },

    async createTicket(input) {
      const contactId = await findOrCreateContact(input.contactName, input.contactEmail, input.phone)
      const company = await request<HubspotObject>('POST', '/crm/v3/objects/companies', { properties: { name: input.companyName, website: input.website } })
      const ticket = await request<HubspotObject>('POST', '/crm/v3/objects/tickets', {
        // "0" and "1" are the default support pipeline and its first stage.
        properties: { subject: `Onboarding: ${input.companyName}`, hs_pipeline: '0', hs_pipeline_stage: '1', ...input.properties },
      })
      await request('PUT', `/crm/v4/objects/tickets/${ticket.id}/associations/default/companies/${company.id}`)
      await request('PUT', `/crm/v4/objects/tickets/${ticket.id}/associations/default/contacts/${contactId}`)
      return ticket.id
    },

    async updateTicket(id, properties) {
      await request('PATCH', `/crm/v3/objects/tickets/${encodeURIComponent(id)}`, { properties })
    },

    async updateClient(ticketId, { companyName, contactName, contactEmail, phone, website }) {
      const ticket = await request<HubspotObject>('GET', `/crm/v3/objects/tickets/${encodeURIComponent(ticketId)}?associations=companies,contacts`)
      const companyId = ticket.associations?.companies?.results[0]?.id
      const contactId = ticket.associations?.contacts?.results[0]?.id
      const changesContact = contactName !== undefined || contactEmail !== undefined || phone !== undefined
      const changesCompany = companyName !== undefined || website !== undefined
      // Check both before writing either, so a missing record can't leave a half-saved edit.
      if (changesCompany && !companyId) throw new HttpError(409, 'Attach a company to this ticket in HubSpot first')
      if (changesContact && !contactId) throw new HttpError(409, 'Attach a contact to this ticket in HubSpot first')
      // The contact goes first because HubSpot can reject it, for example when the email is already in use.
      if (changesContact) {
        const properties: Record<string, string> = {}
        if (contactName !== undefined) {
          const [firstname, ...rest] = contactName.split(' ')
          Object.assign(properties, { firstname, lastname: rest.join(' ') })
        }
        if (contactEmail !== undefined) properties.email = contactEmail
        if (phone !== undefined) properties.phone = phone
        await request('PATCH', `/crm/v3/objects/contacts/${contactId}`, { properties })
      }
      if (changesCompany) {
        await request('PATCH', `/crm/v3/objects/companies/${companyId}`, {
          properties: { ...(companyName !== undefined && { name: companyName }), ...(website !== undefined && { website }) },
        })
      }
    },
  }
}
