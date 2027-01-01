import { config } from '../config'
import { createLiveCrm } from './live'
import { simulatedCrm } from './simulated'

export const crm = config.hubspotToken ? createLiveCrm(config.hubspotToken) : simulatedCrm
