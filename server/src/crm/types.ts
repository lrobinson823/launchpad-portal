export interface CrmTicket extends ClientDetails {
  id: string
  properties: Record<string, string | null>
}

export interface ClientDetails {
  companyName: string
  contactName: string
  contactEmail: string
  phone: string
  website: string
}

export interface NewTicket extends ClientDetails {
  properties: Record<string, string>
}

/** Everything the portal needs from a CRM. Implemented by the simulator and by real HubSpot. */
export interface CrmClient {
  mode: 'simulated' | 'live'
  listTickets(): Promise<CrmTicket[]>
  getTicket(id: string): Promise<CrmTicket>
  createTicket(input: NewTicket): Promise<string>
  updateTicket(id: string, properties: Record<string, string>): Promise<void>
  /** Updates the company and contact attached to a ticket. */
  updateClient(ticketId: string, changes: Partial<ClientDetails>): Promise<void>
}
