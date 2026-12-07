'use strict'

const assert = require('assert')
const { __ses } = require('aws-sdk')
const logger = require('console-files')
const sesErrors = require('../lib/ses-errors')
const {
  sleep,
  waitFor,
  fastTimers,
  createAppSdk,
  paymentRecord,
  buildOrder,
  customer,
  store,
  configObj,
  trigger
} = require('./helpers/fixtures')
const emailNotification = require('../lib/email-notification')

const networkError = () => {
  const err = __ses.awsError('NetworkingError', 'socket hang up', { retryable: true })
  err.originalError = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })
  return err
}

describe('item 3: SES errors', () => {
  describe('classify()', () => {
    ;['AccountSendingPausedException', 'MessageRejected', 'MailFromDomainNotVerified',
      'MailFromDomainNotVerifiedException', 'InvalidParameterValue'].forEach(code => {
      it(`does not retry ${code}`, () => {
        assert.deepStrictEqual(sesErrors.classify(__ses.awsError(code)), { code, retryable: false })
      })
    })

    it('retries Throttling', () => {
      assert.strictEqual(sesErrors.classify(__ses.awsError('Throttling')).retryable, true)
    })

    it('retries network errors', () => {
      assert.strictEqual(sesErrors.classify(networkError()).retryable, true)
      assert.strictEqual(sesErrors.classify(__ses.awsError('TimeoutError')).retryable, true)
      assert.strictEqual(sesErrors.classify(Object.assign(new Error('x'), { code: 'ECONNRESET' })).retryable, true)
    })

    it('does not retry unknown errors', () => {
      assert.strictEqual(sesErrors.classify(__ses.awsError('SomethingElse')).retryable, false)
      assert.strictEqual(sesErrors.classify(new Error('boom')).retryable, false)
    })

    it('reads err.name when err.code is missing', () => {
      const err = new Error('paused')
      err.name = 'AccountSendingPausedException'
      assert.deepStrictEqual(sesErrors.classify(err), { code: 'AccountSendingPausedException', retryable: false })
    })
  })

  describe('order notifications', () => {
    let restoreTimers
    beforeEach(() => {
      restoreTimers = fastTimers()
    })
    afterEach(async () => {
      await sleep(30)
      restoreTimers()
    })

    const run = (failures = {}) => {
      const paid = paymentRecord('pay1', 'paid')
      const appSdk = createAppSdk({ order: buildOrder([paid]), customer, store, failures })
      emailNotification({ appSdk, configObj })(trigger('payments_history', paid), 2020)
      return appSdk
    }

    const orderFetches = appSdk => appSdk.calls.filter(call => call.url === '/orders/order0000000000000000001.json').length

    ;['AccountSendingPausedException', 'MessageRejected', 'MailFromDomainNotVerified', 'InvalidParameterValue'].forEach(code => {
      it(`logs ${code} with store, order and status and does not retry`, async () => {
        __ses.failNext(__ses.awsError(code, `${code} message`))
        const appSdk = run()
        await waitFor(() => logger.find(/SES error/, 'error'))
        await sleep(50)
        assert.strictEqual(orderFetches(appSdk), 1, 'only one attempt')
        assert.strictEqual(__ses.sent.length, 0)
        assert.ok(!appSdk.calls.some(call => call.method === 'PATCH'))
        assert.strictEqual(logger.lines('error').length, 1)
        assert.ok(logger.find(new RegExp(
          `SES error code=${code} store_id=2020 order_id=order0000000000000000001 status=paid retry=false`
        ), 'error'))
      })
    })

    it('retries once on Throttling and then sends', async () => {
      __ses.failNext(__ses.awsError('Throttling', 'Maximum sending rate exceeded.', { retryable: true }))
      const appSdk = run()
      await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
      assert.strictEqual(orderFetches(appSdk), 2)
      assert.strictEqual(__ses.sent.length, 1)
      assert.ok(logger.find(/SES error code=Throttling store_id=2020 order_id=order0000000000000000001 status=paid retry=true/, 'error'))
    })

    it('retries once on a network error', async () => {
      __ses.failNext(networkError())
      const appSdk = run()
      await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
      assert.strictEqual(__ses.sent.length, 1)
      assert.ok(logger.find(/SES error code=NetworkingError .* retry=true/, 'error'))
    })

    it('gives up after the single retry (no loop)', async () => {
      __ses.failNext(
        __ses.awsError('Throttling', 'Maximum sending rate exceeded.', { retryable: true }),
        __ses.awsError('Throttling', 'Maximum sending rate exceeded.', { retryable: true }),
        __ses.awsError('Throttling', 'Maximum sending rate exceeded.', { retryable: true })
      )
      const appSdk = run()
      await waitFor(() => logger.find(/retry=false/, 'error'))
      await sleep(50)
      assert.strictEqual(orderFetches(appSdk), 2)
      assert.strictEqual(__ses.sent.length, 0)
    })

    it('keeps retrying Store API 5xx once, as before', async () => {
      const apiError = Object.assign(new Error('Bad gateway'), { response: { status: 502, data: {} } })
      const appSdk = run({ 'GET orders/order0000000000000000001.json': [apiError] })
      await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
      assert.strictEqual(orderFetches(appSdk), 2)
      assert.strictEqual(__ses.sent.length, 1)
    })
  })

  describe('abandoned carts', () => {
    it('logs the SES error code with store and cart', async () => {
      process.env.SES_ABANDONED_CART_ENABLED = 'true'
      const db = require('../lib/database')
      const cartsAbandoned = require('../lib/carts-abandoned')
      await db.run('DELETE FROM ecomplus_cart_watch')
      await db.run('INSERT INTO ecomplus_cart_watch (cart_id, store_id, created_at, customers_ids) VALUES (?, ?, ?, ?)',
        ['cartX', 4040, new Date(Date.now() - 3 * 86400000).toISOString(), '["c1"]'])
      __ses.failNext(__ses.awsError('AccountSendingPausedException', 'Sending paused for this account.'))
      await cartsAbandoned.runCycle({
        apiApp: async () => ({ response: { data: { data: {}, hidden_data: { lojista_mail: 'lojista@lojateste.com.br' } } } }),
        apiRequest: async (storeId, url) => ({
          response: { data: /^carts/.test(url) ? { _id: 'cartX', available: true, completed: false, customers: ['c1'] } : { name: 'Loja', main_email: 'buyer@gmail.com' } }
        })
      })
      assert.ok(logger.find(/SES error code=AccountSendingPausedException store_id=4040 cart_id=cartX status=abandoned_cart retry=false/, 'error'))
    })
  })
})
