'use strict'

const assert = require('assert')
const { __ses } = require('aws-sdk')
const logger = require('console-files')
const rateLimit = require('../lib/store-rate-limit')
const emailSender = require('../lib/email-sender')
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

const options = () => ({
  html: '<p>x</p>',
  from: 'lojista@lojateste.com.br',
  to: 'buyer@gmail.com',
  cc: 'lojista@lojateste.com.br',
  storeName: 'Loja Teste',
  subject: 'Pedido'
})

describe('item 7: e-mails per store per 10 minutes', () => {
  it('defaults to 60', () => {
    const now = Date.now()
    for (let i = 0; i < 60; i++) {
      assert.strictEqual(rateLimit.tryConsume(1, now).allowed, true)
    }
    assert.deepStrictEqual(rateLimit.tryConsume(1, now), { allowed: false, count: 60, limit: 60 })
  })

  it('reads SES_STORE_MAX_EMAILS_PER_10MIN and ignores invalid values', () => {
    process.env.SES_STORE_MAX_EMAILS_PER_10MIN = '2'
    assert.strictEqual(rateLimit.tryConsume(2).limit, 2)
    process.env.SES_STORE_MAX_EMAILS_PER_10MIN = 'abc'
    assert.strictEqual(rateLimit.tryConsume(3).limit, 60)
  })

  it('uses a sliding 10-minute window per store', () => {
    process.env.SES_STORE_MAX_EMAILS_PER_10MIN = '2'
    const t0 = Date.now()
    assert.strictEqual(rateLimit.tryConsume(10, t0).allowed, true)
    assert.strictEqual(rateLimit.tryConsume(10, t0 + 60000).allowed, true)
    assert.strictEqual(rateLimit.tryConsume(10, t0 + 120000).allowed, false)
    assert.strictEqual(rateLimit.tryConsume(11, t0 + 120000).allowed, true, 'other stores are not affected')
    // first send leaves the window after 10 minutes
    assert.strictEqual(rateLimit.tryConsume(10, t0 + rateLimit.WINDOW_MS).allowed, true)
    assert.strictEqual(rateLimit.tryConsume(10, t0 + rateLimit.WINDOW_MS + 1).allowed, false)
  })

  it('skips the send above the limit and logs the store', async () => {
    process.env.SES_STORE_MAX_EMAILS_PER_10MIN = '3'
    const context = { storeId: 9090, orderId: 'order0000000000000000010', status: 'paid' }
    for (let i = 0; i < 3; i++) {
      await emailSender(options(), context)
    }
    await assert.rejects(emailSender(options(), context), err => err.type === 'SkipSend' && err.reason === 'store_rate_limit')
    assert.strictEqual(__ses.sent.length, 3)
    assert.ok(logger.find(/Skip e-mail: reason=store_rate_limit limit=3\/10min store_id=9090 order_id=order0000000000000000010 status=paid/, 'error'))
    // another store still sends
    await emailSender(options(), Object.assign({}, context, { storeId: 9191 }))
    assert.strictEqual(__ses.sent.length, 4)
  })

  it('does not count sends skipped for having no valid recipient', async () => {
    process.env.SES_STORE_MAX_EMAILS_PER_10MIN = '1'
    const context = { storeId: 9292, orderId: 'o', status: 'paid' }
    await assert.rejects(emailSender(Object.assign(options(), { to: 'naoinformado@x.com', cc: null }), context))
    await emailSender(options(), context)
    assert.strictEqual(__ses.sent.length, 1)
  })

  it('does not count nor block sends with rateLimited: false', async () => {
    process.env.SES_STORE_MAX_EMAILS_PER_10MIN = '1'
    const context = { storeId: 9494, orderId: 'o', status: 'shipped', rateLimited: false }
    rateLimit.tryConsume(9494)
    await emailSender(options(), context)
    await emailSender(options(), context)
    assert.strictEqual(__ses.sent.length, 2)
    assert.deepStrictEqual(rateLimit.tryConsume(9494), { allowed: false, count: 1, limit: 1 })
  })

  describe('order notifications over the limit', () => {
    let restoreTimers
    beforeEach(() => {
      process.env.SES_STORE_MAX_EMAILS_PER_10MIN = '1'
      restoreTimers = fastTimers()
    })
    afterEach(async () => {
      await sleep(20)
      restoreTimers()
    })

    const notify = (order, trig, storeId) => {
      rateLimit.tryConsume(storeId)
      const appSdk = createAppSdk({ order, customer, store })
      emailNotification({ appSdk, configObj })(trig, storeId)
      return appSdk
    }

    it('still sends a payment update after the first e-mail (e.g. boleto paid)', async () => {
      const pending = paymentRecord('pay1', 'pending', 60, { customer_notified: true })
      const paid = paymentRecord('pay2', 'paid', 1)
      const appSdk = notify(buildOrder([pending, paid]), trigger('payments_history', paid), 9595)
      await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
      assert.strictEqual(__ses.sent.length, 1)
      assert.ok(/tpl:paid/.test(__ses.parseRaw(__ses.sent[0]).raw))
      assert.ok(!logger.find(/store_rate_limit/, 'error'))
    })

    it('still sends fulfillment updates (e.g. ERP marking orders as shipped)', async () => {
      const paid = paymentRecord('pay1', 'paid', 60, { customer_notified: true })
      const shipped = paymentRecord('ful1', 'shipped', 1)
      const appSdk = notify(buildOrder([paid], [shipped]), trigger('fulfillments', shipped), 9696)
      await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
      assert.strictEqual(__ses.sent.length, 1)
      assert.ok(/tpl:shipped/.test(__ses.parseRaw(__ses.sent[0]).raw))
      assert.ok(appSdk.calls.some(call => call.method === 'PATCH' && call.url === 'orders/order0000000000000000001/fulfillments/ful1.json'))
    })
  })

  it('order notification above the limit: no send, no PATCH, no retry', async () => {
    process.env.SES_STORE_MAX_EMAILS_PER_10MIN = '1'
    rateLimit.tryConsume(9393)
    const restoreTimers = fastTimers()
    try {
      const paid = paymentRecord('pay1', 'paid')
      const appSdk = createAppSdk({ order: buildOrder([paid]), customer, store })
      emailNotification({ appSdk, configObj })(trigger('payments_history', paid), 9393)
      await waitFor(() => logger.find(/store_rate_limit/, 'error'))
      await sleep(50)
      assert.strictEqual(__ses.sent.length, 0)
      assert.ok(!appSdk.calls.some(call => call.method === 'PATCH'))
      assert.strictEqual(appSdk.calls.filter(call => /^\/orders\//.test(call.url)).length, 1)
    } finally {
      restoreTimers()
    }
  })
})
