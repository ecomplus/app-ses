'use strict'

const assert = require('assert')
const dns = require('dns')
const { __ses } = require('aws-sdk')
const logger = require('console-files')
const validation = require('../lib/recipient-validation')
const emailSender = require('../lib/email-sender')

const options = (to, cc = 'lojista@lojateste.com.br') => ({
  html: '<p>x</p>',
  from: 'lojista@lojateste.com.br',
  to,
  cc,
  storeName: 'Loja Teste',
  subject: 'Pedido'
})
const context = { storeId: 8080, orderId: 'order0000000000000000008', status: 'paid' }

describe('item 6: recipient validation', () => {
  beforeEach(() => validation.clearMxCache())

  describe('syntax and lists', () => {
    const cases = {
      'buyer@gmail.com': null,
      'Buyer.Name+tag@Hotmail.com.br': null,
      'nome@empresa.xn--p1ai': null,
      '': 'invalid_syntax',
      'buyer@': 'invalid_syntax',
      'buyer gmail.com': 'invalid_syntax',
      'buyer@gmail': 'invalid_syntax',
      'buyer@@gmail.com': 'invalid_syntax',
      'buyer@gmail..com': 'invalid_syntax',
      '.buyer@gmail.com': 'invalid_syntax',
      [`${'a'.repeat(65)}@gmail.com`]: 'invalid_syntax',
      'fulano@example.com': 'blocked_domain',
      'fulano@mail.example.org': 'blocked_domain',
      'fulano@loja.test': 'blocked_domain',
      'abc123@mail.mercadolivre.com': 'blocked_domain',
      'abc123@mercadolibre.com': 'blocked_domain',
      'abc123@marketplace.amazon.com.br': 'blocked_domain',
      'fulano@teste.com.br': 'blocked_domain',
      'naoinformado@gmail.com': 'placeholder_address',
      'nao-informado@hotmail.com': 'placeholder_address',
      'semEmail@loja.com.br': 'placeholder_address',
      'noemail2@yahoo.com': 'placeholder_address',
      'teste@gmail.com': 'placeholder_address',
      'nomailson@gmail.com': null
    }
    Object.keys(cases).forEach(email => {
      it(`"${email}" -> ${cases[email]}`, () => {
        assert.strictEqual(validation.checkSyntaxAndLists(email), cases[email])
      })
    })

    it('accepts extra domains from SES_BLOCKED_DOMAINS (with subdomains)', () => {
      process.env.SES_BLOCKED_DOMAINS = 'shopee.com.br, Magalu.com '
      assert.strictEqual(validation.checkSyntaxAndLists('x@mail.shopee.com.br'), 'blocked_domain')
      assert.strictEqual(validation.checkSyntaxAndLists('x@magalu.com'), 'blocked_domain')
      assert.strictEqual(validation.checkSyntaxAndLists('x@notmagalu.com'), null)
    })
  })

  describe('MX lookup', () => {
    it('flags domains without MX (NXDOMAIN, no records, null MX)', async () => {
      dns.__mx.set('nxdomain.com.br', dns.__mx.error('ENOTFOUND'))
      dns.__mx.set('nodata.com.br', dns.__mx.error('ENODATA'))
      dns.__mx.set('nullmx.com.br', [{ exchange: '.', priority: 0 }])
      assert.strictEqual(await validation.checkMx('a@nxdomain.com.br'), 'no_mx')
      assert.strictEqual(await validation.checkMx('a@nodata.com.br'), 'no_mx')
      assert.strictEqual(await validation.checkMx('a@nullmx.com.br'), 'no_mx')
      assert.strictEqual(await validation.checkMx('a@gmail.com'), null)
    })

    it('accepts domains without MX that have an A or AAAA record (implicit MX)', async () => {
      dns.__mx.set('only-a.com.br', dns.__mx.error('ENODATA'))
      dns.__a.set('only-a.com.br', ['203.0.113.10'])
      dns.__mx.set('only-aaaa.com.br', dns.__mx.error('ENODATA'))
      dns.__aaaa.set('only-aaaa.com.br', ['2001:db8::10'])
      assert.strictEqual(await validation.checkMx('loja@only-a.com.br'), null)
      assert.strictEqual(await validation.checkMx('loja@only-aaaa.com.br'), null)
      // NXDOMAIN needs no address lookup
      dns.__mx.set('nxdomain.com.br', dns.__mx.error('ENOTFOUND'))
      assert.strictEqual(await validation.checkMx('a@nxdomain.com.br'), 'no_mx')
      assert.ok(!dns.__addressCalls.some(call => call.endsWith('nxdomain.com.br')))
    })

    it('never blocks when the A/AAAA fallback fails', async () => {
      dns.__mx.set('flaky-a.com.br', dns.__mx.error('ENODATA'))
      dns.__a.set('flaky-a.com.br', dns.__mx.error('ETIMEOUT'))
      assert.strictEqual(await validation.checkMx('a@flaky-a.com.br'), null)
    })

    it('never blocks on DNS failures', async () => {
      dns.__mx.set('flaky.com.br', dns.__mx.error('ETIMEOUT'))
      assert.strictEqual(await validation.checkMx('a@flaky.com.br'), null)
      dns.__mx.set('servfail.com.br', dns.__mx.error('ESERVFAIL'))
      assert.strictEqual(await validation.checkMx('a@servfail.com.br'), null)
    })

    it('caches lookups per domain, including concurrent ones', async () => {
      await Promise.all([
        validation.checkMx('a@cached.com.br'),
        validation.checkMx('b@cached.com.br'),
        validation.checkMx('c@CACHED.com.br')
      ])
      await validation.checkMx('d@cached.com.br')
      assert.deepStrictEqual(dns.__mx.calls, ['cached.com.br'])
    })

    it('can be turned off with SES_MX_CHECK=false', async () => {
      process.env.SES_MX_CHECK = 'false'
      dns.__mx.set('nxdomain.com.br', dns.__mx.error('ENOTFOUND'))
      assert.strictEqual(await validation.checkMx('a@nxdomain.com.br'), null)
      assert.deepStrictEqual(dns.__mx.calls, [])
    })
  })

  describe('before sending', () => {
    it('drops an invalid customer, logs the reason and still copies the merchant', async () => {
      await emailSender(options('naoinformado@gmail.com'), context)
      assert.deepStrictEqual(__ses.sent[0].Destinations, ['lojista@lojateste.com.br'])
      assert.ok(logger.find(/Skip recipient \(to\): reason=placeholder_address email=naoinformado@gmail.com store_id=8080 order_id=order0000000000000000008 status=paid/))
    })

    it('drops a customer whose domain has no MX', async () => {
      dns.__mx.set('dominio-inventado.com.br', dns.__mx.error('ENOTFOUND'))
      await emailSender(options('fake@dominio-inventado.com.br'), context)
      assert.deepStrictEqual(__ses.sent[0].Destinations, ['lojista@lojateste.com.br'])
      assert.ok(logger.find(/reason=no_mx email=fake@dominio-inventado.com.br store_id=8080/))
    })

    it('does not call SES when no address is valid', async () => {
      await assert.rejects(emailSender(options('fulano@example.com', 'sem-email@x.com'), context), err => err.type === 'SkipSend')
      assert.strictEqual(__ses.sent.length, 0)
    })

    it('checks each address of a merchant list separately', async () => {
      await emailSender(options('buyer@gmail.com', 'loja@lojateste.com.br; errado@, financeiro@lojateste.com.br'), context)
      assert.deepStrictEqual(__ses.sent[0].Destinations.sort(),
        ['buyer@gmail.com', 'financeiro@lojateste.com.br', 'loja@lojateste.com.br'])
      assert.ok(logger.find(/Skip recipient \(cc\): reason=invalid_syntax email=errado@/))
    })
  })
})
