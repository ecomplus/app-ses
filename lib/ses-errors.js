'use strict'

// AWS SDK errors have no axios-like `response`: the reason is in err.code / err.name.

// sending will not succeed by trying again: account paused, message or sender rejected
const NON_RETRYABLE = new Set([
  'AccountSendingPausedException',
  'ConfigurationSetSendingPausedException',
  'MessageRejected',
  'MailFromDomainNotVerified',
  'MailFromDomainNotVerifiedException',
  'InvalidParameterValue'
])

const THROTTLING = new Set([
  'Throttling',
  'ThrottlingException',
  'TooManyRequestsException'
])

const NETWORK = new Set([
  'NetworkingError',
  'TimeoutError',
  'RequestTimeout',
  'RequestTimeoutException',
  'ECONNRESET',
  'ECONNREFUSED',
  'ECONNABORTED',
  'ETIMEDOUT',
  'ESOCKETTIMEDOUT',
  'EPIPE',
  'EAI_AGAIN',
  'ENOTFOUND',
  'ENETUNREACH',
  'EHOSTUNREACH'
])

const getCode = err => (err && (err.code || err.name)) || 'UnknownError'

// only throttling and network failures are worth another attempt
const classify = err => {
  const code = getCode(err)
  if (NON_RETRYABLE.has(code)) {
    return { code, retryable: false }
  }
  if (THROTTLING.has(code) || NETWORK.has(code) || (err && err.originalError && NETWORK.has(getCode(err.originalError)))) {
    return { code, retryable: true }
  }
  return { code, retryable: false }
}

// marks an error thrown by the SES send call, so callers can tell it from Store API errors
const annotate = err => {
  const { code, retryable } = classify(err)
  return Object.assign(err, {
    isSesError: true,
    sesErrorCode: code,
    sesRetryable: retryable
  })
}

const format = (err, { storeId, orderId, cartId, status, retry }) => {
  const ids = cartId ? `cart_id=${cartId}` : `order_id=${orderId}`
  return `>> SES error code=${err.sesErrorCode || getCode(err)} store_id=${storeId} ${ids} ` +
    `status=${status} retry=${Boolean(retry)}: ${err.message}`
}

module.exports = { classify, annotate, format, NON_RETRYABLE, THROTTLING, NETWORK }
