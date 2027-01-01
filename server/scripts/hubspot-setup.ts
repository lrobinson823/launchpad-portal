// Creates the portal's ticket properties in HubSpot. Safe to run more than once.
import { config } from '../src/config'
import { HubspotError, hubspotRequest } from '../src/crm/live'
import { TICKET_PROPERTIES } from '../src/crm/properties'

if (!config.hubspotToken) {
  console.error('Set HUBSPOT_TOKEN in server/.env first.')
  process.exit(1)
}
const request = hubspotRequest(config.hubspotToken)

async function create(label: string, path: string, body: object) {
  try {
    await request('POST', path, body)
    console.log(`created  ${label}`)
  } catch (err) {
    if (!(err instanceof HubspotError) || err.hubspotStatus !== 409) throw err
    console.log(`exists   ${label}`)
  }
}

await create('group: launchpad', '/crm/v3/properties/tickets/groups', { name: 'launchpad', label: 'Launchpad portal' })
for (const property of TICKET_PROPERTIES) {
  await create(property.name, '/crm/v3/properties/tickets', { ...property, groupName: 'launchpad' })
}
