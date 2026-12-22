import type { VercelRequest, VercelResponse } from '../../_lib/vercel.js'
import { database } from '../../_lib/db.js'
import { audit } from '../../_lib/admin.js'
import { requireAdmin } from '../../_lib/admin.js'
import { methodNotAllowed, secureHeaders, sendError } from '../../_lib/http.js'
import { contestId } from '../../_lib/participant.js'
function csv(value: unknown): string {
  const raw = value instanceof Date ? value.toISOString() : String(value ?? '')
  const safe = /^[\t\r ]*[=+\-@]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replaceAll('"', '""')}"`
}
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
  try {
    const db = await database(), admin = await requireAdmin(db, req, res)
    if (!admin) return
    const kind = req.query.kind === 'spins' ? 'spins' : 'winners'
    const rows = kind === 'spins'
      ? await db.collection('spins').find({ contestId: contestId() }).sort({ createdAt: -1 }).limit(10000).toArray()
      : await db.collection('claims').find({ contestId: contestId() }).sort({ createdAt: -1 }).limit(10000).toArray()
    const columns = kind === 'spins' ? ['createdAt', 'outcome', 'prizeName', 'winningCode', 'participantId'] : ['createdAt', 'winningCode', 'prizeName', 'participantId', 'claimStatus', 'deliveryStatus', 'claimedAt', 'deliveredAt', 'administratorNotes']
    const content = [columns.map(csv).join(','), ...rows.map((row) => columns.map((column) => csv(row[column])).join(','))].join('\r\n')
    await audit(db, admin, 'report.exported', kind, { rows: rows.length })
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="christmas-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`)
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).send(content)
  } catch { sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Report export is temporarily unavailable') }
}
