import type { VercelRequest, VercelResponse } from '../../_lib/vercel.js'
import { z } from 'zod'
import { database } from '../../_lib/db.js'
import { audit, protectMutation, requireAdmin } from '../../_lib/admin.js'
import { methodNotAllowed, secureHeaders, sendData, sendError } from '../../_lib/http.js'
import { contestId } from '../../_lib/participant.js'

const input = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  quantity: z.number().int().min(0).max(1000).optional(),
  enabled: z.boolean().optional(),
  selectionWeight: z.number().int().min(1).max(10000).optional(),
  promotionApproval: z.object({ authorizationConfirmed: z.literal(true), eligibilityConfirmed: z.literal(true), accessDuration: z.string().trim().min(2).max(120) }).strict().optional(),
}).strict().refine((value) => Object.keys(value).length > 0)

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'PATCH') return methodNotAllowed(res, 'PATCH')
  if (!protectMutation(req, res)) return
  const prizeId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id
  if (!prizeId || !/^[a-z0-9-]{2,64}$/.test(prizeId)) return sendError(res, 400, 'INVALID_PRIZE', 'Prize id is invalid')
  const parsed = input.safeParse(req.body)
  if (!parsed.success) return sendError(res, 400, 'INVALID_REQUEST', 'Prize settings are invalid')
  try {
    const db = await database(), admin = await requireAdmin(db, req, res)
    if (!admin) return
    const session = db.client.startSession()
    let changed: Record<string, unknown> | null = null
    try {
      await session.withTransaction(async () => {
        const collection = db.collection<{ _id?: unknown; contestId: string; prizeId: string; name: string; quantity: number; allocated: number; value?: number; enabled: boolean; selectionWeight: number; promotionalAuthorized?: boolean; promotionApproval?: Record<string, unknown> }>('prizes')
        const current = await collection.findOne({ contestId: contestId(), prizeId }, { session })
        if (!current) throw Object.assign(new Error('Prize not found'), { code: 'NOT_FOUND' })
        const patch = parsed.data
        const quantity = patch.quantity ?? current.quantity
        if (quantity < current.allocated) throw Object.assign(new Error('Quantity cannot be lower than prizes already allocated'), { code: 'QUANTITY_CONFLICT' })
        const approval = patch.promotionApproval
        if (prizeId === 'chatgpt-business' && patch.enabled === true && !approval && !current.promotionalAuthorized) throw Object.assign(new Error('Confirm authorization, promotional eligibility and access duration before enabling'), { code: 'APPROVAL_REQUIRED' })
        const update: Record<string, unknown> = { updatedAt: new Date() }
        if (patch.name !== undefined) update.name = patch.name
        if (patch.quantity !== undefined) update.quantity = quantity
        if (patch.enabled !== undefined) update.enabled = patch.enabled
        if (patch.selectionWeight !== undefined) update.selectionWeight = patch.selectionWeight
        if (approval) { update.promotionApproval = { ...approval, confirmedAt: new Date(), confirmedBy: admin.adminId }; update.promotionalAuthorized = true }
        const updated = await collection.findOneAndUpdate({ contestId: contestId(), prizeId, allocated: current.allocated }, { $set: update }, { session, returnDocument: 'after' })
        if (!updated) throw Object.assign(new Error('Prize changed concurrently; reload and retry'), { code: 'CONFLICT' })
        const all = await collection.find({ contestId: contestId() }, { session }).toArray()
        const cap = await db.collection<{ _id: string; reloadBudgetCap?: number }>('contest_settings').findOne({ _id: contestId() }, { session })
        const reloadBudget = all.filter((prize) => typeof prize.value === 'number').reduce((total, prize) => total + prize.value! * prize.quantity, 0)
        if (reloadBudget > (cap?.reloadBudgetCap ?? 618)) throw Object.assign(new Error('Configured reload prizes exceed the LKR budget cap'), { code: 'BUDGET_EXCEEDED' })
        changed = { prizeId, before: { name: current.name, quantity: current.quantity, enabled: current.enabled }, after: { name: updated.name, quantity: updated.quantity, enabled: updated.enabled, allocated: updated.allocated } }
      })
    } finally { await session.endSession() }
    if (changed) await audit(db, admin, 'prize.updated', prizeId, changed)
    sendData(res, changed)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
    if (code === 'NOT_FOUND') return sendError(res, 404, code, 'Prize not found')
    if (code === 'QUANTITY_CONFLICT' || code === 'APPROVAL_REQUIRED' || code === 'BUDGET_EXCEEDED' || code === 'CONFLICT') return sendError(res, 409, code, error instanceof Error ? error.message : 'Prize change was rejected')
    sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Prize settings could not be updated')
  }
}
