'use strict'

// Verifies Amazon SNS HTTP(S) messages:
// https://docs.aws.amazon.com/sns/latest/dg/sns-verify-signature-of-message.html
// Feedback stored from SNS blocks future sends, so forged POSTs must be refused.

const https = require('https')
const crypto = require('crypto')
const { URL } = require('url')

const SNS_HOST = /^sns\.[a-z0-9-]+\.amazonaws\.com(\.cn)?$/

// fields in the exact order SNS signs them
const SIGNED_FIELDS = {
  Notification: ['Message', 'MessageId', 'Subject', 'Timestamp', 'TopicArn', 'Type'],
  SubscriptionConfirmation: ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'],
  UnsubscribeConfirmation: ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type']
}

const isSnsUrl = (value, { pem = false } = {}) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && SNS_HOST.test(url.hostname) && (!pem || url.pathname.endsWith('.pem'))
  } catch (err) {
    return false
  }
}

const stringToSign = message => {
  const fields = SIGNED_FIELDS[message.Type]
  if (!fields) {
    throw new Error(`unsupported SNS message type ${message.Type}`)
  }
  return fields
    .filter(field => message[field] !== undefined && message[field] !== null)
    .map(field => `${field}\n${message[field]}\n`)
    .join('')
}

const httpsGetText = (url, maxBytes = 64 * 1024) => new Promise((resolve, reject) => {
  const req = https.get(url, { timeout: 5000 }, res => {
    if (res.statusCode !== 200) {
      res.resume()
      return reject(new Error(`GET ${url} answered ${res.statusCode}`))
    }
    let body = ''
    res.setEncoding('utf8')
    res.on('data', chunk => {
      body += chunk
      if (body.length > maxBytes) {
        req.destroy(new Error(`GET ${url} response too large`))
      }
    })
    res.on('end', () => resolve(body))
  })
  req.on('timeout', () => req.destroy(new Error(`GET ${url} timed out`)))
  req.on('error', reject)
})

const certCache = new Map()
const fetchCert = url => {
  if (!certCache.has(url)) {
    certCache.set(url, httpsGetText(url).catch(err => {
      certCache.delete(url)
      throw err
    }))
  }
  return certCache.get(url)
}

const createVerifier = ({ getCert = fetchCert } = {}) => async message => {
  if (!message || !message.Signature || !message.SigningCertURL) {
    throw new Error('missing SNS signature')
  }
  if (!isSnsUrl(message.SigningCertURL, { pem: true })) {
    throw new Error(`untrusted SigningCertURL ${message.SigningCertURL}`)
  }
  const version = String(message.SignatureVersion)
  const algorithm = version === '1' ? 'RSA-SHA1' : version === '2' ? 'RSA-SHA256' : null
  if (!algorithm) {
    throw new Error(`unsupported SignatureVersion ${message.SignatureVersion}`)
  }
  const cert = await getCert(message.SigningCertURL)
  const isValid = crypto
    .createVerify(algorithm)
    .update(stringToSign(message), 'utf8')
    .verify(cert, message.Signature, 'base64')
  if (!isValid) {
    throw new Error('invalid SNS signature')
  }
}

module.exports = {
  createVerifier,
  verify: createVerifier(),
  stringToSign,
  isSnsUrl,
  httpsGetText
}
