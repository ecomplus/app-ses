'use strict'

const logger = require('console-files')
let transactionalMails
try {
  transactionalMails = require('@ecomplus/transactional-mails')
  logger.log('Recebemos')
  logger.log(transactionalMails)
} catch (e) {
  logger.log('error to get transactional')
  logger.log(e)
}
const errorHandling = require('./store-api/error-handling')
const fetchCustomer = require('./store-api/fetch-customer')
const fetchOrder = require('./store-api/fetch-orders')
const fetchStore = require('./store-api/fetch-store')
const emailTriggers = require('./trigger-actions')
const emailSender = require('./email-sender')
const sesErrors = require('./ses-errors')
const settings = require('./settings')

// Declined payments never trigger e-mails unless SES_SEND_UNAUTHORIZED=true.
// Card testing attacks create one order per stolen card, and each declined card
// used to e-mail the (fake) buyer address immediately, driving the SES bounce rate up.
const DECLINED_PAYMENT_STATUSES = ['unauthorized', 'voided', 'refused']
const isDeclinedPayment = status => DECLINED_PAYMENT_STATUSES.includes(status)
const shouldSkipDeclined = (subresource, status) => subresource === 'payments_history' &&
  isDeclinedPayment(status) &&
  !settings.sendDeclinedPaymentEmails()

let processQueue = []
const orderStatus = [
  'pending',
  'under_analysis',
  'authorized',
  'unauthorized',
  'partially_paid',
  'paid',
  'in_dispute',
  'partially_refunded',
  'refunded',
  'canceled',
  'voided',
  'invoice_issued',
  'in_production',
  'in_separation',
  'ready_for_shipping',
  'partially_shipped',
  'shipped',
  'partially_delivered',
  'delivered',
  'returned_for_exchange',
  'received_for_exchange',
  'returned'
]

const unsubscribeUri = 'https://ses.ecomplus.biz/aws/unsubscribe-mail/'

module.exports = ({ appSdk, configObj }) => {
  return (trigger, storeId) => {
    const resourceId = trigger.resource_id || null
    const insertedId = trigger.inserted_id || null
    const orderId = resourceId || insertedId

    const { body, subresource } = trigger

    if (shouldSkipDeclined(subresource, body.status)) {
      logger.log(`>> Skip e-mail: declined payment status=${body.status} store_id=${storeId} order_id=${orderId}`)
      return
    }

    if (
      processQueue.indexOf(orderId) !== -1 ||
      body.customer_notified === true ||
      orderStatus.indexOf(body.status) === -1
    ) {
      return
    }

    let isRetry = false
    // set once the e-mail has actually been sent, so a retry only re-attempts
    // the "customer_notified" flag and never sends the same e-mail twice
    let notifiedRecordId = null
    // status being notified, updated once the latest valid record is known
    let currentStatus = body.status
    // first e-mail of the order to a buyer address not yet proven, the only kind under the per-store cap
    let isFirstContact = true
    const scheduleRetry = err => {
      if (err.type === 'IgnoreTrigger' || err.type === 'SkipSend') {
        // nothing to send (already logged): no retry and the status stays not notified
        return
      }

      let canRetry
      if (err.isSesError) {
        // SES send failed: only throttling and network errors are retried (once),
        // never a paused account or a rejected message
        canRetry = !isRetry && err.sesRetryable
        logger.error(sesErrors.format(err, { storeId, orderId, status: currentStatus, retry: canRetry }))
      } else {
        // Store API or template error, nothing was sent: retry once unless the API answered 4xx
        canRetry = !isRetry && (!err.response || !(err.response.status >= 400 && err.response.status < 500))
        if (!canRetry) {
          errorHandling(err)
          logger.log(`>> Notification failed for #${storeId} ${orderId}`)
        }
      }

      if (canRetry) {
        // wait 30s to 3min and retry
        setTimeout(() => {
          if (processQueue.indexOf(orderId) === -1) {
            isRetry = true
            queueAndSend()
          }
        }, Math.random() * (180000 - 30000) + 30000)
      }
    }
    const queueAndSend = () => {
      processQueue.push(orderId)
      if (storeId === 1011) {
        logger.log(JSON.stringify(processQueue))
      }
      setTimeout(async () => {
        try {
          if (notifiedRecordId) {
            // e-mail already sent on a previous attempt, only the notified flag failed to save
            const url = `orders/${orderId}/${subresource}/${notifiedRecordId}.json`
            await appSdk.apiRequest(storeId, url, 'PATCH', { customer_notified: true })
              .catch(scheduleRetry)
            return
          }

          let lastValidRecord
          await Promise
            .all([
              fetchStore(appSdk, storeId),
              fetchOrder(appSdk, storeId, orderId)
            ])

            .then(([store, order]) => {
              return fetchCustomer(appSdk, storeId, order.buyers[0]._id)
                .then(customer => ({ customer, order, store }))
            })

            .then(async ({ customer, order, store }) => {
              const lang = (configObj.lang && configObj.lang === 'Inglês') ? 'en_us' : 'pt_br'
              let html = null
              let { status } = body

              let isCustomerNotified, lastNotifiedStatus
              if (Array.isArray(order[subresource])) {
                const sortedRecords = order[subresource]
                  .sort((a, b) => a.date_time > b.date_time ? -1 : 1)
                lastValidRecord = sortedRecords.find(({ status }) => orderStatus.includes(status))
                if (lastValidRecord) {
                  status = lastValidRecord.status
                  currentStatus = status
                }

                isCustomerNotified = Boolean(order[subresource]
                  .find(entry => entry._id === trigger.inserted_id && entry.customer_notified))
                if (!isCustomerNotified) {
                  const lastNotification = sortedRecords.find(entry => entry.customer_notified)
                  if (lastNotification) {
                    lastNotifiedStatus = lastNotification.status
                  }
                }
              }

              // Only the first payment e-mail of an order counts towards the per-store cap.
              // Later payment updates (e.g. a batch of boletos paid) go to an address that already got
              // an e-mail, and fulfillment updates (e.g. an ERP issuing invoices) are only triggered by
              // the merchant: dropping them over the cap would lose e-mails of real orders.
              isFirstContact = subresource === 'payments_history' && !lastNotifiedStatus

              if (shouldSkipDeclined(subresource, status)) {
                // the trigger status may be valid while the latest payment record is a declined one
                logger.log(`>> Skip e-mail: declined payment status=${status} store_id=${storeId} order_id=${orderId}`)
                const err = new Error('IgnoreTrigger')
                err.type = 'IgnoreTrigger'
                throw err
              }

              const triggerStatus = toCamelCase(status)
              let subject = emailTriggers[triggerStatus].subject[lang] + ' #' + order.number
              store.unsubscribe = unsubscribeUri
              let customMessage
              if (configObj[status] && configObj[status].custom_message) {
                customMessage = configObj[status].custom_message
              }

              if (!isCustomerNotified && lastNotifiedStatus !== status) {
                if (subresource === 'payments_history') {
                  if (!order.financial_status) {
                    order.financial_status = {
                      current: status
                    }
                  }

                  if (
                    !lastNotifiedStatus &&
                    order.status !== 'cancelled' &&
                    !isDeclinedPayment(status) &&
                    status !== 'in_dispute' &&
                    status !== 'refunded'
                  ) {
                    subject = emailTriggers['newOrder'].subject[lang] + ' #' + order.number
                    if (configObj.new_order && configObj.new_order.custom_message) {
                      customMessage = configObj.new_order.custom_message
                    } else {
                      customMessage = undefined
                    }

                    html = await transactionalMails.new_order(store, customer, order, lang, customMessage)
                  } else if (isDeclinedPayment(status)) {
                    // only reached with SES_SEND_UNAUTHORIZED=true (declined statuses are skipped above);
                    // the delayed send is not implemented, so this restores the previous immediate e-mail
                    html = await transactionalMails[triggerStatus](store, customer, order, lang, customMessage)
                  } else if (
                    status !== 'under_analysis' ||
                    Date.now() - new Date(order.created_at).getTime() > 180000
                  ) {
                    html = await transactionalMails[triggerStatus](store, customer, order, lang, customMessage)
                  }
                } else {
                  // fullfilment
                  if (!order.fulfillment_status) {
                    order.fulfillment_status = {
                      current: status
                    }
                  }

                  html = await transactionalMails[triggerStatus](store, customer, order, lang, customMessage)
                }
              }

              if (html === null) {
                const err = new Error('IgnoreTrigger')
                err.type = 'IgnoreTrigger'
                throw err
              }
              return { html, customer, store, subject }
            })

            // send email
            .then(async ({ html, customer, store, subject }) => {
              const from = configObj.lojista_mail
              const to = customer.main_email
              const cc = from
              const storeName = store.name
              if (storeId === 1011) {
                logger.log('Before send')
              }

              const options = {
                html,
                from,
                to,
                cc,
                storeName,
                subject
              }

              // check if is not disabled
              const { status } = body
              if (configObj.hasOwnProperty(status)) {
                if (configObj[status].disable_customer) {
                  delete options.to
                }

                if (configObj[status].disable_merchant) {
                  delete options.cc
                }
              }

              const info = await emailSender(options, {
                storeId,
                orderId,
                status: currentStatus,
                rateLimited: isFirstContact
              })
              if (storeId === 1011) {
                console.log('After send')
              }
              return ({ info, options })
            })

            .then(({ info, options }) => {
              const statusRecordId = lastValidRecord ? lastValidRecord._id : insertedId
              notifiedRecordId = statusRecordId
              const url = `orders/${orderId}/${subresource}/${statusRecordId}.json`
              const method = 'PATCH'
              const data = {
                customer_notified: true
              }
              const { to, cc } = (info && info.recipients) || options
              logger.log(`>> Email (${to},${cc}): #${storeId} ${statusRecordId}`)
              return appSdk.apiRequest(storeId, url, method, data)
            })

            .catch(scheduleRetry)
        } finally {
          processQueue.splice(processQueue.indexOf(orderId), 1)
        }
      }, Math.random() * (5000 - 1000) + 1000)
    }
    queueAndSend()
  }
}

const toCamelCase = string => {
  return string.replace(/^([A-Z])|[\s-_](\w)/g, function (match, p1, p2, offset) {
    if (p2) return p2.toUpperCase()
    return p1.toLowerCase()
  })
}
