import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import type { VercelRequest, VercelResponse } from './vercel.js'
import type { Db } from 'mongodb'

const COOKIE_NAME = 'xmas_participant'
const MAX_AGE = 60 * 60 * 24 * 365

function secret(): string {
  const value = process.env.SESSION_SECRET
  if (!value || value.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters')
  return value
}

function sign(id: string): string {
  return createHmac('sha256', secret()).update(id).digest('base64url')
}

export function setParticipantCookie(res: VercelResponse, id: string): void {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production' ? '; Secure' : ''
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${id}.${sign(id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`)
}

export function participantIdFromRequest(req: VercelRequest): string | null {
  const cookieHeader = req.headers.cookie
  if (!cookieHeader) return null
  const entry = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`))
  const token = entry?.slice(COOKIE_NAME.length + 1)
  if (!token) return null
  const separator = token.lastIndexOf('.')
  if (separator <= 0) return null
  const id = token.slice(0, separator), signature = token.slice(separator + 1)
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  try {
    const expected = Buffer.from(sign(id))
    const actual = Buffer.from(signature)
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
    return id
  } catch { return null }
}

export function createParticipantId(): string { return randomUUID() }

export function contestId(): string { return process.env.CONTEST_ID || 'christmas-2026' }

export async function registerParticipant(db: Db, participantId: string): Promise<void> {
  const now = new Date()
  await db.collection('participants').updateOne(
    { contestId: contestId(), participantId },
    { $setOnInsert: { contestId: contestId(), participantId, createdAt: now }, $set: { lastActivityAt: now } },
    { upsert: true },
  )
}
