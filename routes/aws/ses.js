'use strict'

// Amazon SNS HTTPS endpoint for SES feedback (topic ses-feedback-uswest2).
// Confirms the subscription and stores Bounce/Complaint recipients in amazon_notifications.

const logger = require('console-files')
const settings = require('./../../lib/settings')
const snsVerify = require('./../../lib/sns-verify')
const suppression = require('./../../lib/suppression')

module.exports = ({
  verify = snsVerify.verify,
  confirmSubscription = url => snsVerify.httpsGetText(url),
  saveFeedback = suppression.saveFeedback
} = {}) => {
  return async (req, res) => {
    let json
    try {
      json = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
    } catch (err) {
      json = null
    }
    if (!json || typeof json !== 'object' || !json.Type) {
      return res.status(400).send('Invalid SNS message')
    }

    const allowedTopics = settings.snsTopicArns()
    if (!allowedTopics.length) {
      logger.error('>> SNS message refused: SES_SNS_TOPIC_ARN is not configured')
      return res.status(403).end()
    }
    if (!allowedTopics.includes(json.TopicArn)) {
      logger.error(`>> SNS message refused: unexpected topic ${json.TopicArn}`)
      return res.status(403).end()
    }
    if (json.Type === 'SubscriptionConfirmation' && !snsVerify.isSnsUrl(json.SubscribeURL)) {
      logger.error(`>> SNS message refused: untrusted SubscribeURL ${json.SubscribeURL}`)
      return res.status(403).end()
    }

    try {
      await verify(json)
    } catch (err) {
      logger.error(`>> SNS message refused: ${err.message}`)
      return res.status(403).end()
    }

    try {
      switch (json.Type) {
        case 'SubscriptionConfirmation':
          await confirmSubscription(json.SubscribeURL)
          logger.log(`>> SNS subscription confirmed for ${json.TopicArn}`)
          break

        case 'UnsubscribeConfirmation':
          logger.log(`>> SNS subscription removed for ${json.TopicArn}`)
          break

        case 'Notification': {
          let message
          try {
            message = JSON.parse(json.Message)
          } catch (err) {
            // not an SES notification (e.g. a manual test publish), nothing to store
            logger.log(`>> SNS notification ignored, Message is not JSON (${json.MessageId})`)
            break
          }
          const rows = await saveFeedback(message)
          rows.forEach(({ problemType, email, feedbackType, feedbackSubtype, storeId, orderId }) => {
            logger.log(`>> SES feedback saved: ${problemType} ${feedbackType || ''}/${feedbackSubtype || ''} ` +
              `email=${email} store_id=${storeId} order_id=${orderId}`)
          })
          break
        }
      }
    } catch (err) {
      // non-2xx makes SNS deliver the message again later
      logger.error('>> SNS message processing error', err)
      return res.status(500).end()
    }

    return res.status(200).end()
  }
}
