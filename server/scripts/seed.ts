import { db } from '../src/db'
import { resetDemo } from '../src/services/demo'

await resetDemo()
console.log('Loaded the sample clients.')
await db.$disconnect()
