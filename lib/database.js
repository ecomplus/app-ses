'use strict'

// Single shared SQLite connection for the app's own tables, in the ECOM_AUTH_DB file
// (the same file the app SDK uses for store tokens).
// busy_timeout makes concurrent writers wait for the lock instead of failing with SQLITE_BUSY.

const logger = require('console-files')
const sqlite = require('sqlite3')

const BUSY_TIMEOUT_MS = 5000

let db = null
let ready = null

const rawRun = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, function (err) {
    if (err) {
      reject(err)
    } else {
      resolve({ changes: this.changes, lastID: this.lastID })
    }
  })
})

const rawQuery = (method, sql, params = []) => new Promise((resolve, reject) => {
  db[method](sql, params, (err, result) => {
    if (err) {
      reject(err)
    } else {
      resolve(result)
    }
  })
})

// applied in order on every start, each one must be idempotent
const migrations = [
  () => rawRun(`CREATE TABLE IF NOT EXISTS amazon_notifications (
    problem_type  STRING NOT NULL,
    email_address STRING NOT NULL
  )`),
  () => rawRun(`CREATE TABLE IF NOT EXISTS ecomplus_cart_watch (
    id              INTEGER    PRIMARY KEY AUTOINCREMENT NOT NULL,
    cart_id         STRING     NOT NULL UNIQUE,
    store_id        INTEGER    NOT NULL,
    created_at      DATETIME,
    customers_ids   STRING     NOT NULL,
    send            INTEGER    DEFAULT (0)
  )`),

  // SES feedback details: bounce type (only Permanent bounces suppress), origin store/order
  async () => {
    const columns = (await rawQuery('all', 'PRAGMA table_info(amazon_notifications)')).map(({ name }) => name)
    const newColumns = [
      ['feedback_type', 'TEXT'],
      ['feedback_subtype', 'TEXT'],
      ['store_id', 'INTEGER'],
      ['order_id', 'TEXT'],
      ['created_at', 'DATETIME']
    ]
    for (const [name, type] of newColumns) {
      if (!columns.includes(name)) {
        await rawRun(`ALTER TABLE amazon_notifications ADD COLUMN ${name} ${type}`)
      }
    }
  },
  // suppression lookup runs before every send
  () => rawRun('CREATE INDEX IF NOT EXISTS amazon_notifications_email ON amazon_notifications (email_address COLLATE NOCASE)')
]

// Waits for the open callback: when the file cannot be opened, node-sqlite3 (4.x) never calls
// back the queries queued on that connection, so they would hang instead of failing.
const connect = () => new Promise((resolve, reject) => {
  const connection = new sqlite.Database(process.env.ECOM_AUTH_DB, err => {
    if (err) {
      reject(err)
    } else {
      resolve(connection)
    }
  })
})

const open = () => {
  if (!ready) {
    ready = connect()
      .catch(err => {
        logger.error('> SQLite open error', err)
        throw err
      })
      .then(connection => {
        db = connection
        db.configure('busyTimeout', BUSY_TIMEOUT_MS)
        return migrations
          .reduce((chain, migrate) => chain.then(migrate), Promise.resolve())
          .catch(err => {
            logger.error('> SQLite migration error', err)
            // the next call opens a new connection: close this one, or a lasting failure
            // (the suppression lookup runs before every send) would leak one handle per e-mail
            db = null
            connection.close(() => {})
            throw err
          })
      })
      .catch(err => {
        // callers fail now (the send guard then sends anyway), the next call tries again
        ready = null
        throw err
      })
  }
  return ready
}

module.exports = {
  BUSY_TIMEOUT_MS,
  open,
  run: (sql, params) => open().then(() => rawRun(sql, params)),
  get: (sql, params) => open().then(() => rawQuery('get', sql, params)),
  all: (sql, params) => open().then(() => rawQuery('all', sql, params))
}
