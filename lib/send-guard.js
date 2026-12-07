'use strict'

// Checks run on every recipient (customer "to" and merchant "cc") right before sending.

const logger = require('console-files')
const suppression = require('./suppression')
const validation = require('./recipient-validation')

const describeContext = ({ storeId, orderId, cartId, status }) => {
  const ids = cartId ? `cart_id=${cartId}` : `order_id=${orderId}`
  return `store_id=${storeId} ${ids} status=${status}`
}

const findSuppression = async email => {
  try {
    return await suppression.findSuppression(email)
  } catch (err) {
    // never block all e-mails because the local database failed
    logger.error('>> Suppression lookup failed, sending anyway', err)
    return null
  }
}

// returns a reason to skip the address, or null to send:
// syntax and placeholder/marketplace lists, then hard bounce/complaint, then MX
const checkAddress = async email => {
  return validation.checkSyntaxAndLists(email) ||
    (await findSuppression(email)) ||
    (await validation.checkMx(email))
}

// the merchant field is free text and may hold several addresses
const splitAddresses = value => String(value)
  .split(/[,;]/)
  .map(address => address.trim())
  .filter(Boolean)

const filterRecipients = async ({ to, cc }, context = {}) => {
  const recipients = {}
  for (const [field, value] of [['to', to], ['cc', cc]]) {
    if (!value) {
      continue
    }
    const allowed = []
    for (const email of splitAddresses(value)) {
      const reason = await checkAddress(email)
      if (reason) {
        logger.log(`>> Skip recipient (${field}): reason=${reason} email=${email} ${describeContext(context)}`)
      } else {
        allowed.push(email)
      }
    }
    if (allowed.length) {
      recipients[field] = allowed.join(',')
    }
  }
  return recipients
}

// thrown when nothing is left to send; callers must not retry nor mark the status as notified
const skipError = (reason, context, detail) => {
  const err = new Error(`SkipSend: ${reason}`)
  err.type = 'SkipSend'
  err.reason = reason
  const line = `>> Skip e-mail: reason=${reason}${detail ? ` ${detail}` : ''} ${describeContext(context)}`
  if (reason === 'store_rate_limit') {
    // unusual volume for a store: also goes to the error log
    logger.error(line)
  } else {
    logger.log(line)
  }
  return err
}

module.exports = { filterRecipients, skipError, describeContext }
