import type { VercelRequest, VercelResponse } from '../_lib/vercel.js'
import { database } from '../_lib/db.js'
import { contestId } from '../_lib/participant.js'
import { checkRateLimit, methodNotAllowed, rateLimitKey, secureHeaders, sendData, sendError } from '../_lib/http.js'

type Contest = { _id: string; name: string; status: string; message: string; startDate?: Date | null; endDate?: Date | null; closureReason?: string | null; whatsappClaimNumber?: string | null }
type Prize = { contestId: string; prizeId: string; name: string; quantity: number; allocated: number; enabled: boolean; value?: number; promotionalAuthorized?: boolean }

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
  try {
    const db = await database()
    if (!await checkRateLimit(db, `contest-status:${rateLimitKey(req)}`, 120, 60_000)) return sendError(res, 429, 'RATE_LIMITED', 'Please wait before refreshing contest information')
    const contest = await db.collection<Contest>('contest_settings').findOne({ _id: contestId() })
    const prizes = await db.collection<Prize>('prizes').find({ contestId: contestId() }, { projection: { _id: 0, prizeId: 1, name: 1, quantity: 1, allocated: 1, enabled: 1, value: 1, promotionalAuthorized: 1 } }).toArray()
    const settings = contest ?? { _id: contestId(), name: 'Christmas Spin & Win 2026', status: 'draft', message: 'A little Christmas surprise for my WhatsApp friends. Spin your luck and win exciting gifts!' }
    const now = new Date()
    const deadlineExpired = Boolean(settings.endDate && settings.endDate <= now)
    if (deadlineExpired && settings.status === 'open') await db.collection<Contest>('contest_settings').updateOne({ _id: contestId(), status: 'open', endDate: { $lte: now } }, { $set: { status: 'closed', closureReason: 'deadline', updatedAt: now } })
    const effectiveStatus = settings.status === 'open' && settings.endDate && settings.endDate <= now ? 'closed' : settings.status === 'open' && settings.startDate && settings.startDate > now ? 'draft' : settings.status
    const visiblePrizes = prizes.map((prize) => ({
      id: prize.prizeId, name: prize.name, quantity: prize.quantity,
      remaining: Math.max(0, prize.quantity - prize.allocated), enabled: prize.enabled && (prize.prizeId !== 'chatgpt-business' || prize.promotionalAuthorized === true), value: prize.value,
    }))
    sendData(res, { name: settings.name, status: effectiveStatus, message: settings.message, closureReason: deadlineExpired ? 'deadline' : settings.closureReason, startDate: settings.startDate ?? null, endDate: settings.endDate ?? null, whatsappClaimNumber: settings.whatsappClaimNumber ?? null, prizes: visiblePrizes, remainingPrizes: visiblePrizes.reduce((sum, prize) => sum + (prize.enabled ? prize.remaining : 0), 0) })
  } catch {
    sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Contest information is temporarily unavailable')
  }
}
