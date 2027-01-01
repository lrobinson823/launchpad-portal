import { app } from './app'
import { config } from './config'
import { crm } from './crm'
import { startAutoReset } from './services/auto-reset'

await startAutoReset()
app.listen(config.port, () => {
  console.log(`Launchpad API on http://localhost:${config.port} (HubSpot: ${crm.mode})`)
})
