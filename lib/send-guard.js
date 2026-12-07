'use strict'

// Checks run on every recipient (customer "to" and merchant "cc") right before sending.

const logger = require('console-files')
const suppression = require('./suppression')

const describeContext = ({ storeId, orderId, cartId, status }) => {
  const ids = cartId ? `cart_id=${cartId}` : `order_id=${orderId}`
  return `store_id=${storeId} ${ids} status=${status}`
}

// returns a reason to skip the address, or null to send
const checkAddress = async email => {
  try {
    return await suppression.findSuppression(email)
  } catch (err) {
    // never block all e-mails because the local database failed
    logger.error('>> Suppression lookup failed, sending anyway', err)
    return null
  }
}

const filterRecipients = async ({ to, cc }, context = {}) => {
  const recipients = {}
  for (const [field, email] of [['to', to], ['cc', cc]]) {
    if (!email) {
      continue
    }
    const reason = await checkAddress(email)
    if (reason) {
      logger.log(`>> Skip recipient (${field}): reason=${reason} email=${email} ${describeContext(context)}`)
    } else {
      recipients[field] = email
    }
  }
  return recipients
}

// thrown when nothing is left to send; callers must not retry nor mark the status as notified
const skipError = (reason, context) => {
  const err = new Error(`SkipSend: ${reason}`)
  err.type = 'SkipSend'
  err.reason = reason
  logger.log(`>> Skip e-mail: reason=${reason} ${describeContext(context)}`)
  return err
}

module.exports = { filterRecipients, skipError, describeContext }
