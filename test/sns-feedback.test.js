'use strict'

const assert = require('assert')
const fs = require('fs')
const path = require('path')
const http = require('http')
const crypto = require('crypto')
const express = require('express')
const bodyParser = require('body-parser')
const { __ses } = require('aws-sdk')
const logger = require('console-files')
const db = require('../lib/database')
const snsVerify = require('../lib/sns-verify')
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

const TOPIC = 'arn:aws:sns:us-west-2:123456789012:ses-feedback-uswest2'
const CERT_URL = 'https://sns.us-west-2.amazonaws.com/SimpleNotificationService-0000000000000000000000.pem'
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
})
const verifier = snsVerify.createVerifier({ getCert: async () => publicKey })

const sign = (message, version = '1') => {
  const algorithm = version === '2' ? 'RSA-SHA256' : 'RSA-SHA1'
  const Signature = crypto.createSign(algorithm).update(snsVerify.stringToSign(message), 'utf8').sign(privateKey, 'base64')
  return Object.assign({}, message, { SignatureVersion: version, Signature, SigningCertURL: CERT_URL })
}

const notification = (sesMessage, extra = {}) => sign(Object.assign({
  Type: 'Notification',
  MessageId: crypto.randomBytes(8).toString('hex'),
  TopicArn: TOPIC,
  Message: typeof sesMessage === 'string' ? sesMessage : JSON.stringify(sesMessage),
  Timestamp: new Date().toISOString()
}, extra))

const subscriptionConfirmation = (extra = {}) => sign(Object.assign({
  Type: 'SubscriptionConfirmation',
  MessageId: 'sub-1',
  Token: 'token-1',
  TopicArn: TOPIC,
  Message: 'You have chosen to subscribe to the topic.',
  SubscribeURL: `https://sns.us-west-2.amazonaws.com/?Action=ConfirmSubscription&TopicArn=${TOPIC}&Token=token-1`,
  Timestamp: new Date().toISOString()
}, extra))

const sesMail = {
  messageId: 'ses-1',
  source: 'Loja <noreply@e-com.club>',
  headers: [
    { name: 'X-Ecom-Store-Id', value: '5050' },
    { name: 'X-Ecom-Order-Id', value: 'order0000000000000000009' }
  ]
}

const bounce = (bounceType, emails, bounceSubType = 'General') => ({
  notificationType: 'Bounce',
  bounce: { bounceType, bounceSubType, bouncedRecipients: emails.map(emailAddress => ({ emailAddress })) },
  mail: sesMail
})

// mounted exactly like bin/web.js does
const startServer = deps => new Promise(resolve => {
  const app = express()
  app.use(bodyParser.urlencoded({ extended: false }))
  app.use(bodyParser.json())
  app.post('/aws-sns', bodyParser.text({ limit: '1mb' }), require('../routes/aws/ses')(deps))
  app.get('/aws-sns/status', require('../routes/aws/sns-status')())
  const server = app.listen(0, () => resolve(server))
})

const getStatus = server => new Promise((resolve, reject) => {
  http.get({ port: server.address().port, path: '/aws-sns/status' }, res => {
    let body = ''
    res.setEncoding('utf8')
    res.on('data', chunk => {
      body += chunk
    })
    res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body, json: JSON.parse(body) }))
  }).on('error', reject)
})

const post = (server, body, contentType = 'text/plain; charset=UTF-8') => new Promise((resolve, reject) => {
  const req = http.request({
    port: server.address().port,
    method: 'POST',
    path: '/aws-sns',
    headers: { 'Content-Type': contentType }
  }, res => {
    res.resume()
    res.on('end', () => resolve(res.statusCode))
  })
  req.on('error', reject)
  req.end(typeof body === 'string' ? body : JSON.stringify(body))
})

const feedbackRows = () => db.all(`SELECT problem_type, email_address, feedback_type, feedback_subtype, store_id, order_id
  FROM amazon_notifications ORDER BY rowid`)

describe('item 4: SES bounce feedback', () => {
  beforeEach(async () => {
    await db.run('DELETE FROM amazon_notifications')
  })

  describe('SNS signature', () => {
    it('builds the canonical string in the documented field order', () => {
      const message = { Type: 'Notification', MessageId: 'id', TopicArn: 'arn', Subject: 'subj', Message: 'msg', Timestamp: 'ts' }
      assert.strictEqual(snsVerify.stringToSign(message),
        'Message\nmsg\nMessageId\nid\nSubject\nsubj\nTimestamp\nts\nTopicArn\narn\nType\nNotification\n')
      const confirmation = { Type: 'SubscriptionConfirmation', MessageId: 'id', Token: 'tk', TopicArn: 'arn', Message: 'msg', SubscribeURL: 'url', Timestamp: 'ts' }
      assert.strictEqual(snsVerify.stringToSign(confirmation),
        'Message\nmsg\nMessageId\nid\nSubscribeURL\nurl\nTimestamp\nts\nToken\ntk\nTopicArn\narn\nType\nSubscriptionConfirmation\n')
    })

    it('accepts SignatureVersion 1 and 2', async () => {
      await verifier(notification(bounce('Permanent', ['a@b.com'])))
      await verifier(sign({ Type: 'Notification', MessageId: '1', TopicArn: TOPIC, Message: '{}', Timestamp: 'now' }, '2'))
    })

    it('rejects tampered messages, foreign cert URLs and unknown versions', async () => {
      const tampered = Object.assign(notification(bounce('Permanent', ['a@b.com'])), { Message: '{"x":1}' })
      await assert.rejects(verifier(tampered), /invalid SNS signature/)
      await assert.rejects(verifier(Object.assign(notification('{}'), { SigningCertURL: 'https://evil.example.com/cert.pem' })), /untrusted/)
      await assert.rejects(verifier(Object.assign(notification('{}'), { SigningCertURL: CERT_URL.replace('https', 'http') })), /untrusted/)
      await assert.rejects(verifier(Object.assign(notification('{}'), { SignatureVersion: '3' })), /SignatureVersion/)
    })
  })

  describe('POST /aws-sns', () => {
    let server
    let confirmed
    beforeEach(async () => {
      process.env.SES_SNS_TOPIC_ARN = TOPIC
      confirmed = []
      server = await startServer({ verify: verifier, confirmSubscription: async url => confirmed.push(url) })
    })
    afterEach(() => server.close())

    it('bin/web.js calls the factory exported by routes/aws/ses.js', () => {
      const source = fs.readFileSync(path.join(__dirname, '../bin/web.js'), 'utf8')
      assert.ok(/router\.post\('\/aws-sns', bodyParser\.text\([^)]*\), require\(`\$\{routes\}\/aws\/ses`\)\(\)\)/.test(source))
      assert.strictEqual(typeof require('../routes/aws/ses')(), 'function')
    })

    it('confirms the subscription', async () => {
      const message = subscriptionConfirmation()
      assert.strictEqual(await post(server, message), 200)
      assert.deepStrictEqual(confirmed, [message.SubscribeURL])
      assert.ok(logger.find(/SNS subscription confirmed/))
    })

    it('without SES_SNS_TOPIC_ARN, accepts only ses-feedback-uswest2 of the app\'s own AWS account', async () => {
      // the fake STS answers for account 123456789012, the account of TOPIC
      delete process.env.SES_SNS_TOPIC_ARN
      const sameNameOtherAccount = 'arn:aws:sns:us-west-2:999999999999:ses-feedback-uswest2'
      const otherNameSameAccount = 'arn:aws:sns:us-west-2:123456789012:other-topic'
      assert.strictEqual(await post(server, subscriptionConfirmation({ TopicArn: sameNameOtherAccount })), 403)
      assert.strictEqual(await post(server, subscriptionConfirmation({ TopicArn: otherNameSameAccount })), 403)
      const message = subscriptionConfirmation()
      assert.strictEqual(await post(server, message), 200)
      assert.deepStrictEqual(confirmed, [message.SubscribeURL])
    })

    it('SES_SNS_TOPIC_ARN wins over the account default', async () => {
      const custom = 'arn:aws:sns:us-west-2:999999999999:custom-feedback'
      process.env.SES_SNS_TOPIC_ARN = custom
      assert.strictEqual(await post(server, subscriptionConfirmation()), 403)
      const message = subscriptionConfirmation({ TopicArn: custom })
      assert.strictEqual(await post(server, message), 200)
      assert.deepStrictEqual(confirmed, [message.SubscribeURL])
    })

    it('refuses everything when SES_SNS_TOPIC_ARN is not set and the AWS account cannot be read', async () => {
      delete process.env.SES_SNS_TOPIC_ARN
      const { __sts } = require('aws-sdk')
      require('../lib/sns-topics').reset()
      __sts.failNext(__ses.awsError('NetworkingError', 'getaddrinfo EAI_AGAIN sts.amazonaws.com'))
      assert.strictEqual(await post(server, subscriptionConfirmation()), 403)
      assert.deepStrictEqual(confirmed, [])
      assert.ok(logger.find(/SES_SNS_TOPIC_ARN is not configured and the AWS account could not be read \(getaddrinfo EAI_AGAIN/, 'error'))
    })

    it('refuses other topics, foreign SubscribeURLs and forged signatures', async () => {
      const otherTopic = 'arn:aws:sns:us-west-2:999999999999:ses-feedback-uswest2'
      assert.strictEqual(await post(server, subscriptionConfirmation({ TopicArn: otherTopic })), 403)
      assert.strictEqual(await post(server, subscriptionConfirmation({ SubscribeURL: 'https://evil.example.com/confirm' })), 403)
      const forged = Object.assign(notification(bounce('Permanent', ['victim@gmail.com'])), { Signature: Buffer.from('x').toString('base64') })
      assert.strictEqual(await post(server, forged), 403)
      assert.deepStrictEqual(confirmed, [])
      assert.deepStrictEqual(await feedbackRows(), [])
    })

    it('stores every recipient of a Bounce with type, store and order', async () => {
      const message = notification(bounce('Permanent', ['Fake1@Gmail.com', '"Fake" <fake2@nomx.example>'], 'NoEmail'))
      assert.strictEqual(await post(server, message), 200)
      assert.deepStrictEqual(await feedbackRows(), [
        { problem_type: 'Bounce', email_address: 'fake1@gmail.com', feedback_type: 'Permanent', feedback_subtype: 'NoEmail', store_id: 5050, order_id: 'order0000000000000000009' },
        { problem_type: 'Bounce', email_address: 'fake2@nomx.example', feedback_type: 'Permanent', feedback_subtype: 'NoEmail', store_id: 5050, order_id: 'order0000000000000000009' }
      ])
      assert.ok(logger.find(/SES feedback saved: Bounce Permanent\/NoEmail email=fake1@gmail.com store_id=5050/))
    })

    it('stores Complaints', async () => {
      const message = notification({
        notificationType: 'Complaint',
        complaint: { complaintFeedbackType: 'abuse', complainedRecipients: [{ emailAddress: 'angry@hotmail.com' }] },
        mail: sesMail
      })
      assert.strictEqual(await post(server, message), 200)
      assert.deepStrictEqual(await feedbackRows(), [
        { problem_type: 'Complaint', email_address: 'angry@hotmail.com', feedback_type: 'abuse', feedback_subtype: null, store_id: 5050, order_id: 'order0000000000000000009' }
      ])
    })

    it('ignores other notifications and non-JSON test messages', async () => {
      assert.strictEqual(await post(server, notification({ notificationType: 'Delivery', delivery: {}, mail: sesMail })), 200)
      assert.strictEqual(await post(server, notification('hello from the console')), 200)
      assert.deepStrictEqual(await feedbackRows(), [])
    })

    it('answers 400 to invalid bodies', async () => {
      assert.strictEqual(await post(server, 'not json'), 400)
    })

    it('answers 500 (so SNS retries) when the database write fails', async () => {
      server.close()
      server = await startServer({ verify: verifier, saveFeedback: async () => { throw new Error('SQLITE_BUSY') } })
      assert.strictEqual(await post(server, notification(bounce('Permanent', ['a@b.com']))), 500)
    })
  })

  describe('GET /aws-sns/status', () => {
    let server
    beforeEach(async () => {
      process.env.SES_SNS_TOPIC_ARN = TOPIC
    })
    afterEach(() => server && server.close())

    const start = async (deps = {}) => {
      server = await startServer(Object.assign({ verify: verifier, confirmSubscription: async () => {} }, deps))
      return server
    }

    it('is registered in bin/web.js', () => {
      const source = fs.readFileSync(path.join(__dirname, '../bin/web.js'), 'utf8')
      assert.ok(/router\.get\('\/aws-sns\/status', require\(`\$\{routes\}\/aws\/sns-status`\)\(\)\)/.test(source))
    })

    it('shows the topic source and the last confirmation', async () => {
      await start()
      assert.strictEqual(await post(server, subscriptionConfirmation()), 200)
      const { statusCode, headers, json } = await getStatus(server)
      assert.strictEqual(statusCode, 200)
      assert.strictEqual(headers['cache-control'], 'no-store')
      assert.deepStrictEqual(json.topic, { ready: true, source: 'env' })
      assert.strictEqual(json.last_confirmation.type, 'SubscriptionConfirmation')
      assert.strictEqual(json.last_confirmation.result, 'confirmed')
    })

    it('shows the topic read from the AWS account, or that it is unavailable', async () => {
      delete process.env.SES_SNS_TOPIC_ARN
      await start()
      assert.deepStrictEqual((await getStatus(server)).json.topic, { ready: true, source: 'sts' })

      require('../lib/sns-topics').reset()
      require('aws-sdk').__sts.failNext(__ses.awsError('NetworkingError'))
      assert.deepStrictEqual((await getStatus(server)).json.topic, { ready: false, source: 'sts', error: 'account_unavailable' })
    })

    it('records each refusal with a fixed reason code, newest first', async () => {
      await start()
      await post(server, 'not json')
      await post(server, subscriptionConfirmation({ TopicArn: 'arn:aws:sns:us-west-2:999999999999:ses-feedback-uswest2' }))
      await post(server, subscriptionConfirmation({ SubscribeURL: 'https://evil.example.com/confirm' }))
      await post(server, Object.assign(notification('{}'), { Signature: Buffer.from('x').toString('base64') }))
      await post(server, { Type: '<script>alert(1)</script>', TopicArn: TOPIC })
      const { recent } = (await getStatus(server)).json
      assert.deepStrictEqual(recent.map(({ type, result }) => [type, result]), [
        ['other', 'missing_signature'],
        ['Notification', 'invalid_signature'],
        ['SubscriptionConfirmation', 'untrusted_subscribe_url'],
        ['SubscriptionConfirmation', 'unexpected_topic'],
        ['other', 'invalid_body']
      ])
    })

    it('tells a certificate download failure from a failed confirmation call', async () => {
      const unreachableCert = snsVerify.createVerifier({ getCert: async () => { throw new Error('GET answered 403') } })
      await start({ verify: unreachableCert })
      assert.strictEqual(await post(server, subscriptionConfirmation()), 403)
      assert.strictEqual((await getStatus(server)).json.last_confirmation.result, 'cert_fetch_failed')
      assert.ok(logger.find(/could not download the SNS certificate: GET answered 403/, 'error'))

      server.close()
      await start({ confirmSubscription: async () => { throw new Error('connect ETIMEDOUT') } })
      assert.strictEqual(await post(server, subscriptionConfirmation()), 500)
      assert.strictEqual((await getStatus(server)).json.last_confirmation.result, 'confirm_failed')
    })

    it('records stored feedback with the number of recipients, and store failures', async () => {
      await start()
      await post(server, notification(bounce('Permanent', ['a@gmail.com', 'b@gmail.com'])))
      const { type, result, count } = (await getStatus(server)).json.recent[0]
      assert.deepStrictEqual({ type, result, count }, { type: 'Notification', result: 'stored', count: 2 })
      server.close()
      await start({ saveFeedback: async () => { throw new Error('SQLITE_BUSY') } })
      await post(server, notification(bounce('Permanent', ['a@gmail.com'])))
      assert.strictEqual((await getStatus(server)).json.recent[0].result, 'store_failed')
    })

    it('never shows ARNs, the account ID, tokens, URLs nor e-mail addresses', async () => {
      await start()
      await post(server, subscriptionConfirmation())
      await post(server, notification(bounce('Permanent', ['victim@gmail.com'])))
      await post(server, subscriptionConfirmation({ TopicArn: 'arn:aws:sns:us-west-2:999999999999:x' }))
      const { body } = await getStatus(server)
      ;['arn:', '123456789012', '999999999999', 'token-1', 'http', '@'].forEach(text => {
        assert.ok(!body.includes(text), `status page shows "${text}"`)
      })
    })

    it('keeps the last 20 entries without losing the last confirmation', async () => {
      await start()
      await post(server, subscriptionConfirmation())
      for (let i = 0; i < 25; i++) {
        await post(server, 'not json')
      }
      const { json } = await getStatus(server)
      assert.strictEqual(json.recent.length, 20)
      assert.ok(json.recent.every(({ result }) => result === 'invalid_body'))
      assert.strictEqual(json.last_confirmation.result, 'confirmed')
    })
  })

  describe('suppression before sending', () => {
    const saveFeedback = message => require('../lib/suppression').saveFeedback(message)
    const options = () => ({
      html: '<p>x</p>',
      from: 'lojista@lojateste.com.br',
      to: 'buyer@gmail.com',
      cc: 'lojista@lojateste.com.br',
      storeName: 'Loja Teste',
      subject: 'Pedido'
    })
    const context = { storeId: 6060, orderId: 'order0000000000000000006', status: 'paid' }

    it('skips a hard-bounced customer and still sends to the merchant', async () => {
      await saveFeedback(bounce('Permanent', ['BUYER@gmail.com']))
      await emailSender(options(), context)
      assert.deepStrictEqual(__ses.sent[0].Destinations, ['lojista@lojateste.com.br'])
      assert.ok(logger.find(/Skip recipient \(to\): reason=hard_bounce email=buyer@gmail.com store_id=6060 order_id=order0000000000000000006 status=paid/))
    })

    it('skips a merchant cc that complained', async () => {
      await saveFeedback({ notificationType: 'Complaint', complaint: { complainedRecipients: [{ emailAddress: 'lojista@lojateste.com.br' }] }, mail: {} })
      await emailSender(options(), context)
      assert.deepStrictEqual(__ses.sent[0].Destinations, ['buyer@gmail.com'])
      assert.ok(logger.find(/Skip recipient \(cc\): reason=complaint/))
    })

    it('does not call SES when every recipient is suppressed', async () => {
      await saveFeedback(bounce('Permanent', ['buyer@gmail.com', 'lojista@lojateste.com.br']))
      await assert.rejects(emailSender(options(), context), err => err.type === 'SkipSend')
      assert.strictEqual(__ses.sent.length, 0)
      assert.ok(logger.find(/Skip e-mail: reason=no_valid_recipient store_id=6060 order_id=order0000000000000000006/))
    })

    it('keeps sending after transient (soft) bounces', async () => {
      await saveFeedback(bounce('Transient', ['buyer@gmail.com'], 'MailboxFull'))
      await emailSender(options(), context)
      assert.deepStrictEqual(__ses.sent[0].Destinations.sort(), ['buyer@gmail.com', 'lojista@lojateste.com.br'])
    })

    it('treats legacy rows without bounce type as hard bounces', async () => {
      await db.run('INSERT INTO amazon_notifications (problem_type, email_address) VALUES (?, ?)', ['Bounce', 'buyer@gmail.com'])
      await emailSender(options(), context)
      assert.deepStrictEqual(__ses.sent[0].Destinations, ['lojista@lojateste.com.br'])
    })

    it('order notification: no send, no PATCH and no retry when all recipients are suppressed', async () => {
      const restoreTimers = fastTimers()
      try {
        await saveFeedback(bounce('Permanent', ['buyer@gmail.com', 'lojista@lojateste.com.br']))
        const paid = paymentRecord('pay1', 'paid')
        const appSdk = createAppSdk({ order: buildOrder([paid]), customer, store })
        emailNotification({ appSdk, configObj })(trigger('payments_history', paid), 6060)
        await waitFor(() => logger.find(/no_valid_recipient/))
        await sleep(50)
        assert.strictEqual(__ses.sent.length, 0)
        assert.ok(!appSdk.calls.some(call => call.method === 'PATCH'))
        assert.strictEqual(appSdk.calls.filter(call => /^\/orders\//.test(call.url)).length, 1)
      } finally {
        restoreTimers()
      }
    })
  })
})
