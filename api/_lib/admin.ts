import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import type { VercelRequest, VercelResponse } from './vercel.js'
import type { Db } from 'mongodb'
import bcrypt from 'bcryptjs'
import { checkRateLimit, onlySameOrigin, rateLimitKey, sendError } from './http.js'

const COOKIE = 'xmas_admin'
const SESSION_MS = 12 * 60 * 60 * 1000
export type AdminIdentity = { adminId: string; username: string; role: string; sessionId: string }
type AdminUser = { _id: string; username: string; passwordHash: string; role: string; active?: boolean }
type AdminSession = { _id: string; adminId: string; expiresAt: Date; revokedAt?: Date }
function secret(): string { const value = process.env.SESSION_SECRET; if (!value || value.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters'); return value }
function signature(value: string): string { return createHmac('sha256', secret()).update(value).digest('base64url') }
function secureCookie(): string { return process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production' ? '; Secure' : '' }

export async function loginAdmin(db: Db, username: string, password: string, res: VercelResponse): Promise<boolean> {
  const user = await db.collection<AdminUser>('admin_users').findOne({ username })
  if (!user || user.active === false || !await bcrypt.compare(password, user.passwordHash)) return false
  const sessionId = randomUUID(), expiresAt = new Date(Date.now() + SESSION_MS)
  await db.collection<AdminSession>('admin_sessions').insertOne({ _id: sessionId, adminId: user._id, expiresAt })
  const tokenData = `${user._id}.${sessionId}.${expiresAt.getTime()}`
  res.setHeader('Set-Cookie', `${COOKIE}=${tokenData}.${signature(tokenData)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MS / 1000}${secureCookie()}`)
  return true
}

export async function requireAdmin(db: Db, req: VercelRequest, res: VercelResponse): Promise<AdminIdentity | null> {
  const raw = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  if (!raw) { sendError(res, 401, 'ADMIN_AUTH_REQUIRED', 'Administrator authentication is required'); return null }
  const segments = raw.split('.'), provided = segments.pop() ?? '', tokenData = segments.join('.'), [adminId, sessionId, expiresRaw] = segments
  if (!adminId || !sessionId || !expiresRaw || !/^\d+$/.test(expiresRaw)) { sendError(res, 401, 'ADMIN_SESSION_INVALID', 'Administrator session is invalid'); return null }
  try {
    const expected = Buffer.from(signature(tokenData)), actual = Buffer.from(provided)
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual) || Number(expiresRaw) <= Date.now()) throw new Error('Invalid session')
    const session = await db.collection<AdminSession>('admin_sessions').findOne({ _id: sessionId, adminId, expiresAt: { $gt: new Date() }, revokedAt: { $exists: false } })
    const user = await db.collection<AdminUser>('admin_users').findOne({ _id: adminId, active: { $ne: false } })
    if (!session || !user) throw new Error('Invalid session')
    return { adminId, username: user.username, role: user.role, sessionId }
  } catch {
    sendError(res, 401, 'ADMIN_SESSION_INVALID', 'Administrator session is invalid or expired')
    return null
  }
}

export async function logoutAdmin(db: Db, req: VercelRequest, res: VercelResponse): Promise<void> {
  const raw = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  if (raw) {
    const segments = raw.split('.')
    segments.pop()
    const [adminId, sessionId] = segments
    if (adminId && sessionId) await db.collection<AdminSession>('admin_sessions').updateOne({ _id: sessionId, adminId }, { $set: { revokedAt: new Date() } })
  }
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureCookie()}`)
}

export async function adminLoginLimit(db: Db, req: VercelRequest): Promise<boolean> {
  return checkRateLimit(db, `admin-login:${rateLimitKey(req)}`, 8, 15 * 60_000)
}

export function protectMutation(req: VercelRequest, res: VercelResponse): boolean { return onlySameOrigin(req, res) }

export async function audit(db: Db, admin: AdminIdentity, action: string, target: string, details: Record<string, unknown> = {}): Promise<void> {
  await db.collection('audit_logs').insertOne({ adminId: admin.adminId, username: admin.username, action, target, details, createdAt: new Date() })
}
