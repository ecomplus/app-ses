'use strict'

const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const sqlite = require('sqlite3')
const { __ses } = require('aws-sdk')
const logger = require('console-files')

// fresh instance of lib/database (and of the modules that hold it), so the shared
// connection used by the other tests is untouched
const withFreshModules = async (names, fn) => {
  const paths = names.map(name => require.resolve(`../lib/${name}`))
  const saved = paths.map(modulePath => require.cache[modulePath])
  paths.forEach(modulePath => delete require.cache[modulePath])
  const envPath = process.env.ECOM_AUTH_DB
  try {
    return await fn(names.reduce((modules, name) => Object.assign(modules, { [name]: require(`../lib/${name}`) }), {}))
  } finally {
    process.env.ECOM_AUTH_DB = envPath
    paths.forEach((modulePath, i) => {
      require.cache[modulePath] = saved[i]
    })
  }
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-ses-db-test-'))
const missingPath = path.join(tmpDir, 'missing-dir', 'db.sqlite')

describe('database connection', () => {
  it('fails (instead of hanging) when the file cannot be opened, then recovers', async () => {
    await withFreshModules(['database'], async ({ database }) => {
      const envPath = process.env.ECOM_AUTH_DB
      process.env.ECOM_AUTH_DB = missingPath
      await assert.rejects(database.open(), err => err.code === 'SQLITE_CANTOPEN')
      await assert.rejects(database.get('SELECT 1 AS one'), err => err.code === 'SQLITE_CANTOPEN')
      assert.ok(logger.find(/SQLite open error/, 'error'))

      process.env.ECOM_AUTH_DB = envPath
      assert.deepStrictEqual(await database.get('SELECT 1 AS one'), { one: 1 })
    })
  })

  it('closes the connection when a migration fails', async () => {
    const originalClose = sqlite.Database.prototype.close
    let closed = 0
    sqlite.Database.prototype.close = function (...args) {
      closed++
      return originalClose.apply(this, args)
    }
    try {
      await withFreshModules(['database'], async ({ database }) => {
        // SQLite opens any file, the first statement then fails with SQLITE_NOTADB
        const notADatabase = path.join(tmpDir, 'not-a-database.sqlite')
        fs.writeFileSync(notADatabase, 'plain text, not a SQLite file '.repeat(100))
        process.env.ECOM_AUTH_DB = notADatabase
        await assert.rejects(database.open(), err => err.code === 'SQLITE_NOTADB')
        await assert.rejects(database.open(), err => err.code === 'SQLITE_NOTADB')
        assert.strictEqual(closed, 2, 'every failed connection is closed')
        assert.ok(logger.find(/SQLite migration error/, 'error'))
      })
    } finally {
      sqlite.Database.prototype.close = originalClose
    }
  })

  it('still sends when the database cannot be opened', async () => {
    const modules = ['database', 'suppression', 'send-guard', 'email-sender']
    await withFreshModules(modules, async ({ 'email-sender': emailSender }) => {
      process.env.ECOM_AUTH_DB = missingPath
      await emailSender({
        html: '<p>x</p>',
        from: 'lojista@lojateste.com.br',
        to: 'buyer@gmail.com',
        cc: 'lojista@lojateste.com.br',
        storeName: 'Loja Teste',
        subject: 'Pedido'
      }, { storeId: 4040, orderId: 'o1', status: 'paid' })
      assert.strictEqual(__ses.sent.length, 1)
      assert.ok(logger.find(/Suppression lookup failed, sending anyway/, 'error'))
    })
  })
})
