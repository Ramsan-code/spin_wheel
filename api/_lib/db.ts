import { MongoClient, type Db } from 'mongodb'

const globalForMongo = globalThis as typeof globalThis & { mongoClientPromise?: Promise<MongoClient> }
const globalForIndexes = globalThis as typeof globalThis & { mongoIndexPromise?: Promise<void> }

export async function database(): Promise<Db> {
  const uri = process.env.MONGODB_URI
  const dbName = process.env.MONGODB_DB_NAME
  if (!uri || !dbName) throw new Error('Database configuration is missing')

  if (!globalForMongo.mongoClientPromise) {
    const client = new MongoClient(uri, { maxPoolSize: 8, minPoolSize: 0, serverSelectionTimeoutMS: 8000, retryWrites: true })
    globalForMongo.mongoClientPromise = client.connect().catch((error: unknown) => {
      globalForMongo.mongoClientPromise = undefined
      throw error
    })
  }
  const db = await globalForMongo.mongoClientPromise.then((client) => client.db(dbName))
  await ensureIndexes(db)
  return db
}

export async function ensureIndexes(db: Db): Promise<void> {
  if (!globalForIndexes.mongoIndexPromise) globalForIndexes.mongoIndexPromise = Promise.all([
    db.collection('participants').createIndex({ contestId: 1, participantId: 1 }, { unique: true }),
    db.collection('spins').createIndex({ contestId: 1, participantId: 1 }, { unique: true }),
    db.collection('spins').createIndex({ winningCode: 1 }, { unique: true, partialFilterExpression: { winningCode: { $type: 'string' } } }),
    db.collection('spins').createIndex({ contestId: 1, createdAt: -1 }),
    db.collection('prizes').createIndex({ contestId: 1, prizeId: 1 }, { unique: true }),
    db.collection('claims').createIndex({ spinId: 1 }, { unique: true }),
    db.collection('claims').createIndex({ contestId: 1, winningCode: 1 }, { unique: true }),
    db.collection('admin_users').createIndex({ username: 1 }, { unique: true }),
    db.collection('admin_sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('rate_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]).then(() => undefined).catch((error: unknown) => {
    globalForIndexes.mongoIndexPromise = undefined
    throw error
  })
  await globalForIndexes.mongoIndexPromise
}
