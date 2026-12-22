import { createHmac } from 'node:crypto'
import type { VercelRequest, VercelResponse } from './vercel.js'

export function methodNotAllowed(res: VercelResponse, allow: string): void {
  res.setHeader('Allow', allow)
  sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed')
}

export function sendData<T>(res: VercelResponse, data: T, status = 200): void {
  res.status(status).json({ data })
}

export function sendError(res: VercelResponse, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } })
}

export function secureHeaders(res: VercelResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
}

export function onlySameOrigin(req: VercelRequest, res: VercelResponse): boolean {
  const origin = req.headers.origin
  if (!origin) {
    if (req.headers['sec-fetch-site'] === 'same-origin') return true
    sendError(res, 403, 'ORIGIN_REQUIRED', 'A same-origin browser request is required')
    return false
  }
  const host = req.headers.host
  try {
    if (new URL(origin).host !== host) {
      sendError(res, 403, 'ORIGIN_REJECTED', 'Request origin is not allowed')
      return false
    }
  } catch {
    sendError(res, 403, 'ORIGIN_REJECTED', 'Request origin is not allowed')
    return false
  }
  return true
}

export function rateLimitKey(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for']
  const realIp = req.headers['x-real-ip']
  const ip = typeof realIp === 'string' ? realIp : typeof forwarded === 'string' ? forwarded.split(',').at(-1)?.trim() ?? 'unknown' : 'unknown'
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters')
  return createHmac('sha256', secret).update(ip.slice(0, 80)).digest('base64url')
}

export async function checkRateLimit(db: Awaited<ReturnType<typeof import('./db.js').database>>, key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = new Date()
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs)
  const id = `${key}:${windowStart.toISOString()}`
  const result = await db.collection<{ _id: string; count?: number; expiresAt: Date }>('rate_limits').findOneAndUpdate(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart.getTime() + windowMs * 2) } },
    { upsert: true, returnDocument: 'after' },
  )
  return (result?.count ?? 0) <= limit
}
