'use strict'

const assert = require('assert')
const { __ses } = require('aws-sdk')
const logger = require('console-files')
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

const run = (order, trig, storeId = 2020) => {
  const appSdk = createAppSdk({ order, customer, store })
  emailNotification({ appSdk, configObj })(trig, storeId)
  return appSdk
}

const templatesSent = () => __ses.sent.map(params => {
  const match = __ses.parseRaw(params).raw.match(/tpl:([a-zA-Z_]+)/)
  return match && match[1]
})

describe('item 1: no e-mail for declined payments', () => {
  let restoreTimers
  beforeEach(() => {
    restoreTimers = fastTimers()
  })
  afterEach(async () => {
    await sleep(20)
    restoreTimers()
  })

  ;['unauthorized', 'voided', 'refused'].forEach(status => {
    it(`skips "${status}" without calling SES and logs store/order`, async () => {
      const record = paymentRecord('pay1', status)
      const appSdk = run(buildOrder([record]), trigger('payments_history', record))
      await sleep(30)
      assert.strictEqual(__ses.sent.length, 0)
      assert.strictEqual(appSdk.calls.length, 0, 'should not even fetch the order')
      assert.ok(logger.find(new RegExp(`Skip e-mail: declined payment status=${status} store_id=2020 order_id=order0000000000000000001`)))
    })
  })

  it('skips when the trigger is "pending" but the latest record is declined', async () => {
    const pending = paymentRecord('pay1', 'pending', 3)
    const declined = paymentRecord('pay2', 'unauthorized', 1)
    const appSdk = run(buildOrder([pending, declined]), trigger('payments_history', pending))
    await waitFor(() => appSdk.calls.some(call => call.url.startsWith('/customers/')))
    await sleep(30)
    assert.strictEqual(__ses.sent.length, 0)
    assert.ok(!appSdk.calls.some(call => call.method === 'PATCH'))
    assert.ok(logger.find(/Skip e-mail: declined payment status=unauthorized store_id=2020/))
  })

  it('still sends the new order e-mail for the first "paid" record', async () => {
    const paid = paymentRecord('pay1', 'paid')
    const appSdk = run(buildOrder([paid]), trigger('payments_history', paid))
    await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
    assert.deepStrictEqual(templatesSent(), ['new_order'])
  })

  it('still sends the "paid" e-mail after a notified "pending"', async () => {
    const pending = paymentRecord('pay1', 'pending', 5, { customer_notified: true })
    const paid = paymentRecord('pay2', 'paid', 1)
    const appSdk = run(buildOrder([pending, paid]), trigger('payments_history', paid))
    await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
    assert.deepStrictEqual(templatesSent(), ['paid'])
    const patch = appSdk.calls.find(call => call.method === 'PATCH')
    assert.strictEqual(patch.url, 'orders/order0000000000000000001/payments_history/pay2.json')
  })

  ;['invoice_issued', 'shipped', 'delivered'].forEach(status => {
    it(`still sends fulfillment "${status}"`, async () => {
      const record = paymentRecord('ful1', status)
      const appSdk = run(buildOrder([], [record]), trigger('fulfillments', record))
      await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
      assert.deepStrictEqual(templatesSent(), [status.replace(/_(\w)/g, (m, c) => c.toUpperCase())])
    })
  })

  it('sends the declined e-mail again only with SES_SEND_UNAUTHORIZED=true', async () => {
    process.env.SES_SEND_UNAUTHORIZED = 'true'
    const record = paymentRecord('pay1', 'unauthorized')
    const appSdk = run(buildOrder([record]), trigger('payments_history', record))
    await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
    assert.deepStrictEqual(templatesSent(), ['unauthorized'])
  })
})
