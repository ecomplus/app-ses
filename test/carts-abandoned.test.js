'use strict'

const assert = require('assert')
const sqlite = require('sqlite3')
const { __ses } = require('aws-sdk')
const logger = require('console-files')
const db = require('../lib/database')
const cartsAbandoned = require('../lib/carts-abandoned')
const saveCarts = require('../lib/save-carts')
const { sleep } = require('./helpers/fixtures')

const DAY_MS = 24 * 60 * 60 * 1000

const createCartSdk = ({ cart, config = {}, cartError } = {}) => {
  const calls = []
  return {
    calls,
    apiApp: async () => ({ response: { data: { data: {}, hidden_data: Object.assign({ lojista_mail: 'lojista@lojateste.com.br', is_abandoned_after_days: 1 }, config) } } }),
    apiRequest: async (storeId, url, method = 'GET') => {
      calls.push({ storeId, url, method })
      if (/^carts\//.test(url)) {
        if (cartError) throw cartError
        return { response: { data: cart } }
      }
      if (/stores\/me\.json$/.test(url)) return { response: { data: { name: 'Loja Teste' } } }
      if (/^customers\//.test(url)) return { response: { data: { main_email: 'buyer@gmail.com' } } }
      throw new Error(`unexpected ${url}`)
    }
  }
}

const insertCart = async ({ cartId = 'cart1', storeId = 3030, daysAgo = 2, customers = ['cust1'] } = {}) => {
  const createdAt = new Date(Date.now() - daysAgo * DAY_MS).toISOString()
  await db.run('INSERT INTO ecomplus_cart_watch (cart_id, store_id, created_at, customers_ids) VALUES (?, ?, ?, ?)',
    [cartId, storeId, createdAt, JSON.stringify(customers)])
}

const rows = () => db.all('SELECT cart_id, send FROM ecomplus_cart_watch ORDER BY id')

const openCart = (id = 'cart1') => ({ _id: id, available: true, completed: false, customers: ['cust1'] })

describe('item 2: abandoned carts', () => {
  beforeEach(async () => {
    await db.run('DELETE FROM ecomplus_cart_watch')
  })

  describe('SES_ABANDONED_CART_ENABLED flag (off by default)', () => {
    it('does not start the loop nor send anything when off', async () => {
      await insertCart()
      const appSdk = createCartSdk({ cart: openCart() })
      cartsAbandoned(appSdk)
      await cartsAbandoned.runCycle(appSdk)
      assert.ok(logger.find(/Carts abandoned: disabled/))
      assert.strictEqual(appSdk.calls.length, 0)
      assert.strictEqual(__ses.sent.length, 0)
      assert.deepStrictEqual(await rows(), [{ cart_id: 'cart1', send: 0 }])
    })

    it('does not queue new carts from the webhook when off', async () => {
      const appSdk = createCartSdk({ cart: openCart('cart9') })
      await saveCarts({ appSdk })({ store_id: 3030, inserted_id: 'cart9' })
      assert.strictEqual(appSdk.calls.length, 0)
      assert.deepStrictEqual(await rows(), [])
    })

    it('queues carts from the webhook when on', async () => {
      process.env.SES_ABANDONED_CART_ENABLED = 'true'
      const appSdk = createCartSdk({ cart: openCart('cart9') })
      await saveCarts({ appSdk })({ store_id: 3030, inserted_id: 'cart9' })
      await saveCarts({ appSdk })({ store_id: 3030, inserted_id: 'cart9' })
      assert.deepStrictEqual(await rows(), [{ cart_id: 'cart9', send: 0 }])
    })
  })

  describe('send loop (flag on)', () => {
    beforeEach(() => {
      process.env.SES_ABANDONED_CART_ENABLED = 'true'
    })

    it('awaits the e-mail: the cycle resolves only after SES was called, then removes the row', async () => {
      await insertCart()
      await cartsAbandoned.runCycle(createCartSdk({ cart: openCart() }))
      assert.strictEqual(__ses.sent.length, 1)
      assert.deepStrictEqual(await rows(), [])
    })

    it('does not send carts that are not due yet', async () => {
      await insertCart({ daysAgo: 0.5 })
      await cartsAbandoned.runCycle(createCartSdk({ cart: openCart() }))
      assert.strictEqual(__ses.sent.length, 0)
      assert.deepStrictEqual(await rows(), [{ cart_id: 'cart1', send: 0 }])
    })

    it('drops completed or unavailable carts without sending', async () => {
      await insertCart({ cartId: 'cart1', storeId: 1 })
      await insertCart({ cartId: 'cart2', storeId: 2 })
      const appSdk = createCartSdk()
      appSdk.apiRequest = async (storeId, url) => ({
        response: { data: storeId === 1 ? { _id: 'cart1', available: true, completed: true } : { _id: 'cart2', available: false, completed: false } }
      })
      await cartsAbandoned.runCycle(appSdk)
      assert.strictEqual(__ses.sent.length, 0)
      assert.deepStrictEqual(await rows(), [])
    })

    it('marks the row as sent before sending: a failed cleanup never causes a resend', async () => {
      await insertCart()
      const originalRun = db.run
      db.run = (sql, params) => /^DELETE FROM ecomplus_cart_watch WHERE (store_id|customers_ids)/.test(sql)
        ? Promise.reject(Object.assign(new Error('SQLITE_BUSY: database is locked'), { code: 'SQLITE_BUSY' }))
        : originalRun(sql, params)
      try {
        const appSdk = createCartSdk({ cart: openCart() })
        await cartsAbandoned.runCycle(appSdk)
        await cartsAbandoned.runCycle(appSdk)
        await cartsAbandoned.runCycle(appSdk)
      } finally {
        db.run = originalRun
      }
      assert.strictEqual(__ses.sent.length, 1)
      assert.deepStrictEqual(await rows(), [{ cart_id: 'cart1', send: 1 }])
      assert.ok(logger.find(/already flagged as sent/, 'error'))
    })

    it('does not retry a cart whose send failed', async () => {
      await insertCart()
      __ses.failNext(__ses.awsError('Throttling', 'Maximum sending rate exceeded.', { retryable: true }))
      const appSdk = createCartSdk({ cart: openCart() })
      await cartsAbandoned.runCycle(appSdk)
      await cartsAbandoned.runCycle(appSdk)
      assert.strictEqual(__ses.sent.length, 0)
      assert.deepStrictEqual(await rows(), [{ cart_id: 'cart1', send: 1 }])
    })

    it('two overlapping cycles never take the same cart', async () => {
      await insertCart()
      const appSdk = createCartSdk({ cart: openCart() })
      await Promise.all([cartsAbandoned.runCycle(appSdk), cartsAbandoned.runCycle(appSdk)])
      assert.strictEqual(__ses.sent.length, 1)
    })

    it('only one concurrent claim wins (other process or cycle)', async () => {
      await insertCart()
      const [{ id }] = await db.all('SELECT id FROM ecomplus_cart_watch')
      const results = await Promise.all([cartsAbandoned.claimCart(id), cartsAbandoned.claimCart(id), cartsAbandoned.claimCart(id)])
      assert.deepStrictEqual(results.filter(Boolean).length, 1)
    })

    it('processes the oldest pending cart of each store, one per cycle', async () => {
      await insertCart({ cartId: 'a1', storeId: 1, customers: ['c1'] })
      await insertCart({ cartId: 'a2', storeId: 1, customers: ['c2'] })
      await insertCart({ cartId: 'b1', storeId: 2, customers: ['c3'] })
      const appSdk = createCartSdk()
      const fetched = []
      const baseRequest = appSdk.apiRequest
      appSdk.apiRequest = async (storeId, url, method) => {
        const match = url.match(/^carts\/(\w+)\.json$/)
        if (match) {
          fetched.push(match[1])
          return { response: { data: { _id: match[1], available: true, completed: false, customers: ['x'] } } }
        }
        return baseRequest(storeId, url, method)
      }
      await cartsAbandoned.runCycle(appSdk)
      assert.deepStrictEqual(fetched.sort(), ['a1', 'b1'])
      assert.strictEqual(__ses.sent.length, 2)
    })
  })

  describe('SQLITE_BUSY', () => {
    it('waits for a lock held by another connection instead of failing (busy_timeout)', async () => {
      await db.open()
      const other = new sqlite.Database(process.env.ECOM_AUTH_DB)
      await new Promise((resolve, reject) => other.run('BEGIN EXCLUSIVE', err => (err ? reject(err) : resolve())))
      const write = db.run('INSERT INTO ecomplus_cart_watch (cart_id, store_id, created_at, customers_ids) VALUES (?, ?, ?, ?)',
        ['locked', 1, new Date().toISOString(), '[]'])
      // node-sqlite3 already waits 1s by default, hold the lock longer than that
      await sleep(1500)
      await new Promise((resolve, reject) => other.run('COMMIT', err => (err ? reject(err) : resolve())))
      await write
      other.close()
      assert.deepStrictEqual(await rows(), [{ cart_id: 'locked', send: 0 }])
    })
  })
})
