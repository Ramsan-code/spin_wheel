import type { VercelRequest, VercelResponse } from '../_lib/vercel.js'
import { z } from 'zod'
import { database } from '../_lib/db.js'
import { audit, protectMutation, requireAdmin } from '../_lib/admin.js'
import { methodNotAllowed, secureHeaders, sendData, sendError } from '../_lib/http.js'
import { contestId } from '../_lib/participant.js'

const patchSchema = z.object({
  status: z.enum(['open', 'paused', 'closed']).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  message: z.string().trim().min(4).max(500).optional(),
  startDate: z.string().datetime({ offset: true }).nullable().optional(),
  endDate: z.string().datetime({ offset: true }).nullable().optional(),
  maxSpins: z.number().int().min(1).max(100000).nullable().optional(),
  whatsappClaimNumber: z.string().trim().regex(/^\+?[1-9]\d{7,14}$/).nullable().optional(),
  winningProbability: z.number().min(0).max(1).optional(),
}).strict().refine((value) => Object.keys(value).length > 0)

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'GET' && req.method !== 'PATCH') return methodNotAllowed(res, 'GET, PATCH')
  if (req.method === 'PATCH' && !protectMutation(req, res)) return
  try {
    const db = await database(), admin = await requireAdmin(db, req, res)
    if (!admin) return
    const collection = db.collection<{ _id: string; name: string; status: string; message: string; winningProbability: number; maxSpins?: number | null; startDate?: Date | null; endDate?: Date | null; whatsappClaimNumber?: string | null; closureReason?: string | null; spinCount?: number; reloadBudgetCap?: number }>('contest_settings')
    const current = await collection.findOne({ _id: contestId() })
    if (req.method === 'GET') {
      if (!current) return sendError(res, 404, 'SETTINGS_NOT_FOUND', 'Contest settings have not been initialized')
      const prizes = await db.collection('prizes').find({ contestId: contestId() }, { projection: { _id: 0 } }).toArray()
      return sendData(res, { ...current, prizes })
    }
    const parsed = patchSchema.safeParse(req.body)
    if (!parsed.success) return sendError(res, 400, 'INVALID_REQUEST', 'Contest settings are invalid')
    if (!current) return sendError(res, 404, 'SETTINGS_NOT_FOUND', 'Contest settings have not been initialized')
    const patch = parsed.data
    const startDate = patch.startDate === undefined ? current.startDate : patch.startDate ? new Date(patch.startDate) : null
    const endDate = patch.endDate === undefined ? current.endDate : patch.endDate ? new Date(patch.endDate) : null
    const actualSpinCount = await db.collection('spins').countDocuments({ contestId: contestId() })
    if (startDate && endDate && startDate >= endDate) return sendError(res, 400, 'INVALID_DATES', 'Contest end date must be after its start date')
    if (patch.maxSpins !== undefined && patch.maxSpins !== current.maxSpins && current.status === 'open') return sendError(res, 409, 'PAUSE_TO_CHANGE_SPIN_LIMIT', 'Pause the contest before changing its maximum spin count')
    if (patch.maxSpins !== undefined && patch.maxSpins !== null && patch.maxSpins < actualSpinCount) return sendError(res, 409, 'SPIN_LIMIT_BELOW_TOTAL', 'Maximum spins cannot be lower than spins already recorded')
    if (patch.status === 'open') {
      const available = await db.collection('prizes').countDocuments({ contestId: contestId(), enabled: true, $expr: { $lt: ['$allocated', '$quantity'] }, $or: [{ prizeId: { $ne: 'chatgpt-business' } }, { promotionalAuthorized: true }] })
      if (!available) return sendError(res, 409, 'NO_AVAILABLE_PRIZES', 'Enable at least one prize with remaining stock before opening the contest')
      if (endDate && endDate <= new Date()) return sendError(res, 409, 'DEADLINE_PASSED', 'A contest with an expired end date cannot be opened')
      if (!current.whatsappClaimNumber || !/^\+?[1-9]\d{7,14}$/.test(current.whatsappClaimNumber)) return sendError(res, 409, 'WHATSAPP_REQUIRED', 'Configure a valid WhatsApp claim number before opening the contest')
    }
    const update: Record<string, unknown> = { updatedAt: new Date() }
    for (const [key, value] of Object.entries(patch)) {
      if (key === 'startDate' || key === 'endDate') update[key] = value ? new Date(value) : null
      else update[key] = value
    }
    if (patch.maxSpins !== undefined) update.spinCount = actualSpinCount
    if (patch.status === 'open') update.closureReason = null
    if (patch.status === 'closed') update.closureReason = 'manual'
    if (patch.status !== 'closed' && endDate && endDate <= new Date()) { update.status = 'closed'; update.closureReason = 'deadline' }
    if (patch.status !== 'closed' && patch.maxSpins && patch.maxSpins <= actualSpinCount) { update.status = 'closed'; update.closureReason = 'max_spins' }
    const saved = await collection.findOneAndUpdate({ _id: contestId() }, { $set: update }, { returnDocument: 'after' })
    if (!saved) return sendError(res, 409, 'SETTINGS_CONFLICT', 'Contest settings changed; reload and retry')
    await audit(db, admin, 'contest.settings.updated', contestId(), { changed: Object.keys(patch), from: current.status, to: saved.status })
    sendData(res, { name: saved.name, status: saved.status, message: saved.message, winningProbability: saved.winningProbability, maxSpins: saved.maxSpins, startDate: saved.startDate, endDate: saved.endDate, whatsappClaimNumber: saved.whatsappClaimNumber, closureReason: saved.closureReason })
  } catch { sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Contest settings could not be loaded or updated') }
}
