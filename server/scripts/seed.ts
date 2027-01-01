import { crm } from '../src/crm'
import { db } from '../src/db'
import { installDefaultSteps, resetDemo } from '../src/services/demo'

if (crm.mode === 'live') {
  await installDefaultSteps()
  console.log('Installed the default steps. Clients come from HubSpot in live mode.')
} else {
  await resetDemo()
  console.log('Loaded the sample clients.')
}
await db.$disconnect()
