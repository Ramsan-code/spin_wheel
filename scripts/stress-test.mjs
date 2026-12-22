import assert from 'node:assert/strict'
import { MongoClient } from 'mongodb'

const base = process.env.TEST_BASE_URL || ''
const dbName = process.env.MONGODB_TEST_DB_NAME || ''
const uri = process.env.MONGODB_TEST_URI || ''
if (!/^http:\/\/localhost(?::\d+)?$|^http:\/\/127\.0\.0\.1(?::\d+)?$/.test(base)) throw new Error('TEST_BASE_URL must be a localhost URL; remote/live targets are blocked')
if (!/test|local|dev/i.test(dbName) || !uri) throw new Error('Use an isolated MONGODB_TEST_DB_NAME containing test/local/dev and MONGODB_TEST_URI')
if (process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production') throw new Error('Stress tests refuse production mode')
const contestKey = process.env.TEST_CONTEST_ID || ''
if (!contestKey || process.env.CONTEST_ID !== contestKey) throw new Error('Set TEST_CONTEST_ID and CONTEST_ID to the same isolated contest id for both this script and the local API server')
const client = new MongoClient(uri, { maxPoolSize: 8 })
let connected = false
const cookieFrom = (response) => {
  const cookie = response.headers.get('set-cookie')
  if (!cookie) throw new Error('Participant session did not issue a cookie')
  return cookie.split(';')[0]
}
try {
  await client.connect()
  connected = true
  const db = client.db(dbName), now = new Date()
  await db.collection('contest_settings').insertOne({ _id: contestKey, name: 'Isolated concurrency test', status: 'open', winningProbability: 1, maxSpins: 100, spinCount: 0, reloadBudgetCap: 618, startDate: null, endDate: null, whatsappClaimNumber: '+94770000000', createdAt: now, updatedAt: now })
  await db.collection('prizes').insertMany([
    { contestId: contestKey, prizeId: 'chatgpt-business', name: 'ChatGPT Business Access', type: 'access', value: 0, quantity: 1, allocated: 0, selectionWeight: 1, enabled: true, promotionalAuthorized: true },
    { contestId: contestKey, prizeId: 'reload-100', name: 'LKR 100 Normal Reload', type: 'reload', value: 100, quantity: 3, allocated: 0, selectionWeight: 1, enabled: true },
    { contestId: contestKey, prizeId: 'reload-159', name: 'LKR 159 Data Reload', type: 'reload', value: 159, quantity: 2, allocated: 0, selectionWeight: 1, enabled: true },
  ])
  const sessions = await Promise.all(Array.from({ length: 100 }, async () => {
    const response = await fetch(`${base}/api/participant/session`, { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: '{}' })
    assert.equal(response.status, 200, 'all 100 participant sessions should be issued')
    return cookieFrom(response)
  }))
  const duplicateAttempts = await Promise.all([0, 1].map(() => fetch(`${base}/api/spin`, { method: 'POST', headers: { Cookie: sessions[0], Origin: base, 'Content-Type': 'application/json' }, body: '{}' })))
  for (const response of duplicateAttempts) assert.equal(response.status, 200)
  const duplicateBodies = await Promise.all(duplicateAttempts.map((response) => response.json()))
  assert.deepEqual(duplicateBodies[0].data, duplicateBodies[1].data, 'duplicate requests for the same participant must return one committed result')
  const results = await Promise.all(sessions.slice(1).map(async (cookie) => {
    const response = await fetch(`${base}/api/spin`, { method: 'POST', headers: { Cookie: cookie, Origin: base, 'Content-Type': 'application/json' }, body: '{}' })
    assert.ok(response.status === 200 || response.status === 409, `unexpected spin response ${response.status}`)
    return response.json()
  }))
  const spins = await db.collection('spins').find({ contestId: contestKey }).toArray()
  const prizes = await db.collection('prizes').find({ contestId: contestKey }).toArray()
  const claims = await db.collection('claims').find({ contestId: contestKey }).toArray()
  assert.equal(spins.length, 6, 'all six prizes should have a committed winning spin')
  assert.equal(new Set(spins.map((spin) => spin.participantId)).size, spins.length)
  assert.equal(claims.length, spins.length)
  for (const spin of spins) {
    const claim = claims.find((item) => spin._id.equals(item.spinId))
    assert.ok(claim && spin.winningCode && claim.winningCode === spin.winningCode, 'each win needs a matching claim')
  }
  assert.equal(new Set(spins.filter((spin) => spin.winningCode).map((spin) => spin.winningCode)).size, spins.filter((spin) => spin.winningCode).length, 'winning codes must be unique')
  for (const prize of prizes) assert.ok(prize.allocated >= 0 && prize.allocated <= prize.quantity, `${prize.prizeId} quantity must never be exceeded`)
  assert.equal(prizes.find((prize) => prize.prizeId === 'chatgpt-business')?.allocated, 1, 'enabled ChatGPT access is allocated exactly once when available')
  assert.equal(prizes.find((prize) => prize.prizeId === 'reload-100')?.allocated, 3, 'normal reload quantity limit')
  assert.equal(prizes.find((prize) => prize.prizeId === 'reload-159')?.allocated, 2, 'data reload quantity limit')
  const budget = prizes.filter((prize) => prize.type === 'reload').reduce((total, prize) => total + prize.value * prize.allocated, 0)
  assert.ok(budget <= 618, 'reload value cannot exceed LKR 618')
  const contest = await db.collection('contest_settings').findOne({ _id: contestKey })
  assert.equal(contest?.spinCount, spins.length)
  assert.equal(contest.status, 'closed', 'contest should close after exhaustion')
  assert.equal(contest.closureReason, 'prizes_exhausted')
  console.log(`PASS: 100 participant sessions; ${spins.length} unique committed spins; inventory, unique codes, LKR 618 budget, idempotency and automatic closure verified.`)
  void results
} finally {
  if (connected) {
    const db = client.db(dbName)
    await Promise.all(['spins', 'claims', 'participants', 'prizes'].map((name) => db.collection(name).deleteMany({ contestId: contestKey })))
    await db.collection('contest_settings').deleteOne({ _id: contestKey })
  }
  await client.close()
}
