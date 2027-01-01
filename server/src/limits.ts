import type { Request } from 'express'
import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import { config } from './config'

const MINUTE = 60_000
const isRead = (req: Request) => req.method === 'GET' || req.method === 'HEAD'
const visitor = (req: Request) => ipKeyGenerator((config.clientIpHeader && req.header(config.clientIpHeader)) || req.ip || 'unknown')
const limiter = (windowMs: number, limit: number, error: string) =>
  ({ windowMs, limit, keyGenerator: visitor, standardHeaders: 'draft-8' as const, legacyHeaders: false, message: { error } })

// Counted per visitor address. Open pages poll every few seconds, so reads need plenty of room.
export const readLimit = rateLimit({ ...limiter(MINUTE, 600, 'Too many requests. Wait a minute and try again.'), skip: (req) => !isRead(req) })
export const writeLimit = rateLimit({ ...limiter(MINUTE, 40, 'That is a lot of changes at once. Wait a minute and try again.'), skip: isRead })
export const ticketLimit = rateLimit(limiter(10 * MINUTE, 15, 'You have created a lot of clients. Wait ten minutes and try again.'))
export const resetLimit = rateLimit(limiter(10 * MINUTE, 5, 'The demo was reset several times already. Wait ten minutes and try again.'))
// Only failed calls count, which stops key guessing without slowing real webhooks.
export const webhookLimit = rateLimit({ ...limiter(MINUTE, 20, 'Too many failed calls. Wait a minute and try again.'), skipSuccessfulRequests: true })
