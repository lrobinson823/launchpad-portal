import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import express, { type ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import { config } from './config'
import { HttpError } from './errors'
import { readLimit, webhookLimit, writeLimit } from './limits'
import { portal } from './routes/portal'
import { staff } from './routes/staff'
import { webhooks } from './routes/webhooks'
import { noteChange } from './services/auto-reset'

declare global {
  namespace Express {
    interface Request { rawBody?: string }
  }
}

export const app = express()
app.disable('x-powered-by')
app.use('/api', readLimit, writeLimit)
app.use('/webhooks', webhookLimit)
app.use(express.json({ limit: '200kb', verify: (req, _res, buf) => { (req as express.Request).rawBody = buf.toString('utf8') } }))

app.get('/api/health', (_req, res) => { res.json({ ok: true }) })
app.use(['/api', '/webhooks'], (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') res.on('finish', noteChange)
  next()
})
app.use('/api', portal)
app.use('/api/staff', staff)
app.use('/webhooks', webhooks)
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')))

// In production the server also serves the built client.
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url))
if (existsSync(clientDist)) {
  // Link previews need full addresses, which are only known once the app is hosted.
  const page = readFileSync(`${clientDist}/index.html`, 'utf8').replaceAll('__PUBLIC_URL__', config.publicUrl)
  app.use(express.static(clientDist, { index: false }))
  app.get('/{*path}', (_req, res) => { res.type('html').set('Cache-Control', 'no-cache').send(page) })
}

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(422).json({ error: err.issues[0]?.message ?? 'Invalid request' })
  } else if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, details: err.details })
  } else if (typeof err?.status === 'number' && err.status < 500) {
    res.status(err.status).json({ error: 'Invalid request' })
  } else {
    console.error(err)
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' })
  }
}
app.use(onError)
