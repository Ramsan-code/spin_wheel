import 'dotenv/config'
import { MongoClient } from 'mongodb'

if (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production') {
  console.error('Refusing to seed a production database. Use an isolated non-production database.')
  process.exit(1)
}
const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DB_NAME
if (!uri || !dbName) throw new Error('Set MONGODB_URI and MONGODB_DB_NAME in your local environment')
if (!/(test|local|dev)/i.test(dbName)) throw new Error('Safe initialization only accepts a database named with test, local, or dev; never point this script at production inventory')
const contestId = process.env.CONTEST_ID || 'christmas-2026'
const client = new MongoClient(uri, { maxPoolSize: 2 })
try {
  await client.connect()
  const db = client.db(dbName)
  const contestSettings = db.collection('contest_settings')
  const prizes = db.collection('prizes')
  const now = new Date()
  await Promise.all([
    db.collection('participants').createIndex({ contestId: 1, participantId: 1 }, { unique: true }),
    db.collection('spins').createIndex({ contestId: 1, participantId: 1 }, { unique: true }),
    db.collection('spins').createIndex({ winningCode: 1 }, { unique: true, partialFilterExpression: { winningCode: { $type: 'string' } } }),
    db.collection('spins').createIndex({ contestId: 1, createdAt: -1 }),
    prizes.createIndex({ contestId: 1, prizeId: 1 }, { unique: true }),
    db.collection('claims').createIndex({ spinId: 1 }, { unique: true }),
    db.collection('claims').createIndex({ contestId: 1, winningCode: 1 }, { unique: true }),
    db.collection('admin_users').createIndex({ username: 1 }, { unique: true }),
    db.collection('admin_sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('rate_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ])
  await db.command({
    collMod: 'prizes',
    validator: { $jsonSchema: {
      bsonType: 'object',
      required: ['contestId', 'prizeId', 'name', 'quantity', 'allocated', 'enabled', 'selectionWeight'],
      properties: {
        contestId: { bsonType: 'string', minLength: 1, maxLength: 100 },
        prizeId: { bsonType: 'string', pattern: '^[a-z0-9-]{2,64}$' },
        name: { bsonType: 'string', minLength: 2, maxLength: 100 },
        quantity: { bsonType: ['int', 'long', 'double'], minimum: 0, maximum: 1000 },
        allocated: { bsonType: ['int', 'long', 'double'], minimum: 0, maximum: 1000 },
        enabled: { bsonType: 'bool' },
        selectionWeight: { bsonType: ['int', 'long', 'double'], minimum: 1, maximum: 10000 },
        value: { bsonType: ['int', 'long', 'double'], minimum: 0, maximum: 100000 },
        promotionalAuthorized: { bsonType: 'bool' },
      },
    } },
    validationLevel: 'strict', validationAction: 'error',
  })
  await contestSettings.updateOne({ _id: contestId }, { $setOnInsert: {
    name: 'Christmas Spin & Win 2026', status: 'draft', message: 'A little Christmas surprise for my WhatsApp friends. Spin your luck and win exciting gifts!',
    winningProbability: 0.7, maxSpins: null, spinCount: 0, startDate: null, endDate: null, whatsappClaimNumber: process.env.WHATSAPP_CLAIM_NUMBER || null,
    reloadBudgetCap: 618, closureReason: null, createdAt: now, updatedAt: now,
  } }, { upsert: true })
  const defaults = [
    { prizeId: 'chatgpt-business', name: 'ChatGPT Business Access', type: 'access', value: 0, quantity: 1, allocated: 0, selectionWeight: 1, enabled: false, promotionalAuthorized: false, promotionApproval: null },
    { prizeId: 'reload-100', name: 'LKR 100 Normal Reload', type: 'reload', value: 100, quantity: 3, allocated: 0, selectionWeight: 1, enabled: true },
    { prizeId: 'reload-159', name: 'LKR 159 Data Reload', type: 'reload', value: 159, quantity: 2, allocated: 0, selectionWeight: 1, enabled: true },
  ]
  for (const prize of defaults) await prizes.updateOne({ contestId, prizeId: prize.prizeId }, { $setOnInsert: { ...prize, contestId, createdAt: now, updatedAt: now } }, { upsert: true })
  console.log(`Initialized closed/draft contest ${contestId} in ${dbName}; existing settings and inventory were preserved.`)
} finally { await client.close() }
