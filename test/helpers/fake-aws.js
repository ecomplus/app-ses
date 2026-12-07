'use strict'

// Minimal stand-in for aws-sdk v2: only what nodemailer's SES transport touches.
// Nothing here talks to the network.

const sent = []
const queuedErrors = []
const constructed = []

class SES {
  constructor (options = {}) {
    constructed.push(options)
    this.config = { region: options.region || 'us-east-1' }
  }

  sendRawEmail (params) {
    return {
      promise: () => {
        const err = queuedErrors.shift()
        if (err) {
          return Promise.reject(err)
        }
        sent.push(params)
        return Promise.resolve({ MessageId: `fake-${sent.length}` })
      }
    }
  }
}

// STS: only getCallerIdentity, answering for a fixed fake account
const sts = { account: '123456789012', errors: [], calls: 0 }

class STS {
  constructor (options = {}) {
    this.config = { region: options.region }
  }

  getCallerIdentity () {
    return {
      promise: () => {
        sts.calls++
        const err = sts.errors.shift()
        if (err) {
          return Promise.reject(err)
        }
        return Promise.resolve({
          Account: sts.account,
          Arn: `arn:aws:iam::${sts.account}:user/app-ses`,
          UserId: 'AIDAFAKEUSERID'
        })
      }
    }
  }
}

// mimics AWS SDK v2 errors: no `response`, only code/name/statusCode/retryable
const awsError = (code, message = code, extra = {}) => {
  const err = new Error(message)
  err.code = code
  err.name = code
  err.statusCode = extra.statusCode || 400
  err.retryable = Boolean(extra.retryable)
  err.time = new Date()
  return Object.assign(err, extra)
}

const parseRaw = params => {
  const raw = params.RawMessage.Data.toString()
  const headerBlock = raw.split('\r\n\r\n')[0].replace(/\r\n[ \t]+/g, ' ')
  const headers = {}
  headerBlock.split('\r\n').forEach(line => {
    const i = line.indexOf(':')
    if (i > 0) {
      headers[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim()
    }
  })
  return { raw, headers }
}

module.exports = {
  SES,
  STS,
  config: { update () {} },
  __sts: {
    get calls () {
      return sts.calls
    },
    setAccount (account) {
      sts.account = account
    },
    failNext (...errors) {
      sts.errors.push(...errors)
    },
    reset () {
      sts.account = '123456789012'
      sts.errors.length = 0
      sts.calls = 0
    }
  },
  __ses: {
    sent,
    constructed,
    failNext (...errors) {
      queuedErrors.push(...errors)
    },
    reset () {
      sent.length = 0
      queuedErrors.length = 0
      constructed.length = 0
    },
    awsError,
    parseRaw
  }
}
