'use strict'

const assert = require('assert')
const { __ses } = require('aws-sdk')
const emailSender = require('../lib/email-sender')
const db = require('../lib/database')
const cartsAbandoned = require('../lib/carts-abandoned')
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

describe('item 5: store and order identification', () => {
  it('adds X-Ecom-Store-Id / X-Ecom-Order-Id headers and store_id / order_status tags', async () => {
    await emailSender(options(), { storeId: 7070, orderId: 'order0000000000000000007', status: 'paid' })
    const params = __ses.sent[0]
    const { headers } = __ses.parseRaw(params)
    assert.strictEqual(headers['x-ecom-store-id'], '7070')
    assert.strictEqual(headers['x-ecom-order-id'], 'order0000000000000000007')
    assert.strictEqual(headers.loja, 'Loja Teste')
    assert.deepStrictEqual(params.Tags, [
      { Name: 'store_id', Value: '7070' },
      { Name: 'order_status', Value: 'paid' }
    ])
  })

  it('keeps tag values within the SES charset', async () => {
    await emailSender(options(), { storeId: 7070, orderId: 'o1', status: 'em análise' })
    assert.deepStrictEqual(__ses.sent[0].Tags[1], { Name: 'order_status', Value: 'em_an_lise' })
  })

  it('order notifications carry the store, order and resolved status', async () => {
    const restoreTimers = fastTimers()
    try {
      const paid = paymentRecord('pay1', 'paid')
      const appSdk = createAppSdk({ order: buildOrder([paid]), customer, store })
      emailNotification({ appSdk, configObj })(trigger('payments_history', paid), 7171)
      await waitFor(() => appSdk.calls.some(call => call.method === 'PATCH'))
      await sleep(10)
    } finally {
      restoreTimers()
    }
    const params = __ses.sent[0]
    const { headers } = __ses.parseRaw(params)
    assert.strictEqual(headers['x-ecom-store-id'], '7171')
    assert.strictEqual(headers['x-ecom-order-id'], 'order0000000000000000001')
    assert.deepStrictEqual(params.Tags, [
      { Name: 'store_id', Value: '7171' },
      { Name: 'order_status', Value: 'paid' }
    ])
  })

  it('abandoned cart e-mails carry the store and cart', async () => {
    process.env.SES_ABANDONED_CART_ENABLED = 'true'
    await db.run('DELETE FROM ecomplus_cart_watch')
    await db.run('INSERT INTO ecomplus_cart_watch (cart_id, store_id, created_at, customers_ids) VALUES (?, ?, ?, ?)',
      ['cart77', 7272, new Date(Date.now() - 3 * 86400000).toISOString(), '["c1"]'])
    await cartsAbandoned.runCycle({
      apiApp: async () => ({ response: { data: { data: {}, hidden_data: { lojista_mail: 'lojista@lojateste.com.br' } } } }),
      apiRequest: async (storeId, url) => ({
        response: { data: /^carts/.test(url) ? { _id: 'cart77', available: true, completed: false, customers: ['c1'] } : { name: 'Loja', main_email: 'buyer@gmail.com' } }
      })
    })
    const params = __ses.sent[0]
    const { headers } = __ses.parseRaw(params)
    assert.strictEqual(headers['x-ecom-store-id'], '7272')
    assert.strictEqual(headers['x-ecom-cart-id'], 'cart77')
    assert.strictEqual(headers['x-ecom-order-id'], undefined)
    assert.deepStrictEqual(params.Tags, [
      { Name: 'store_id', Value: '7272' },
      { Name: 'order_status', Value: 'abandoned_cart' }
    ])
  })
})
