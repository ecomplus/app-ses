'use strict'

const assert = require('assert')
const { __ses } = require('aws-sdk')
const emailSender = require('../lib/email-sender')

const baseOptions = () => ({
  html: '<p>ola</p>',
  from: 'lojista@lojateste.com.br',
  to: 'buyer@gmail.com',
  cc: 'lojista@lojateste.com.br',
  storeName: 'Loja Teste',
  subject: 'Pedido #1'
})

describe('email-sender (mocked SES)', () => {
  it('sends through the fake SES client with SendRawEmail', async () => {
    await emailSender(baseOptions())
    assert.strictEqual(__ses.sent.length, 1)
    const params = __ses.sent[0]
    assert.deepStrictEqual(params.Destinations.sort(), ['buyer@gmail.com', 'lojista@lojateste.com.br'])
    const { headers } = __ses.parseRaw(params)
    assert.ok(headers.from.includes('noreply@e-com.club'))
    assert.strictEqual(headers['reply-to'], 'lojista@lojateste.com.br')
  })

  it('rejects with the SDK error when SES fails', async () => {
    __ses.failNext(__ses.awsError('MessageRejected', 'Email address is not verified.'))
    await assert.rejects(emailSender(baseOptions()), err => err.code === 'MessageRejected')
    assert.strictEqual(__ses.sent.length, 0)
  })
})
