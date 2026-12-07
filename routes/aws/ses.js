'use strict'

// Amazon SNS HTTPS endpoint for SES feedback (topic ses-feedback-uswest2).
// Confirms the subscription and stores Bounce/Complaint recipients in amazon_notifications.

const logger = require('console-files')
const snsStatus = require('./../../lib/sns-status')
const snsTopics = require('./../../lib/sns-topics')
const snsVerify = require('./../../lib/sns-verify')
const suppression = require('./../../lib/suppression')

module.exports = ({
  verify = snsVerify.verify,
  confirmSubscription = url => snsVerify.httpsGetText(url),
  saveFeedback = suppression.saveFeedback,
  resolveTopics = snsTopics.resolve
} = {}) => {
  // read the allowed topic at startup, so the first SNS message finds it ready
  resolveTopics()
    .then(({ source }) => logger.log(`>> SNS feedback topic ready (from ${source === 'env' ? 'SES_SNS_TOPIC_ARN' : 'the AWS account'})`))
    .catch(err => logger.error('>> SNS feedback topic unknown: SES_SNS_TOPIC_ARN is not set and the AWS account could not be read', err))

  return async (req, res) => {
    let json
    try {
      json = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
    } catch (err) {
      json = null
    }
    if (!json || typeof json !== 'object' || !json.Type) {
      snsStatus.record(null, 'invalid_body')
      return res.status(400).send('Invalid SNS message')
    }

    const type = json.Type
    // every outcome is logged in full and recorded as a fixed code for /aws-sns/status
    const refuse = (reason, detail) => {
      logger.error(`>> SNS message refused: ${detail}`)
      snsStatus.record(type, reason)
      return res.status(403).end()
    }
    // non-2xx makes SNS deliver the message again later
    const fail = (reason, detail, err) => {
      logger.error(`>> SNS ${detail}`, err)
      snsStatus.record(type, reason)
      return res.status(500).end()
    }

    let allowedTopics
    try {
      allowedTopics = (await resolveTopics()).arns
    } catch (err) {
      return refuse('topic_unavailable', 'SES_SNS_TOPIC_ARN is not configured and the AWS account ' +
        `could not be read (${err.message})`)
    }
    if (!allowedTopics.includes(json.TopicArn)) {
      return refuse('unexpected_topic', `unexpected topic ${json.TopicArn}`)
    }
    if (type === 'SubscriptionConfirmation' && !snsVerify.isSnsUrl(json.SubscribeURL)) {
      return refuse('untrusted_subscribe_url', `untrusted SubscribeURL ${json.SubscribeURL}`)
    }

    try {
      await verify(json)
    } catch (err) {
      return refuse(err.reason || 'invalid_signature', err.message)
    }

    switch (type) {
      case 'SubscriptionConfirmation':
        try {
          await confirmSubscription(json.SubscribeURL)
        } catch (err) {
          return fail('confirm_failed', 'subscription confirmation failed (GET SubscribeURL)', err)
        }
        logger.log(`>> SNS subscription confirmed for ${json.TopicArn}`)
        snsStatus.record(type, 'confirmed')
        break

      case 'UnsubscribeConfirmation':
        logger.log(`>> SNS subscription removed for ${json.TopicArn}`)
        snsStatus.record(type, 'unsubscribe_confirmed')
        break

      case 'Notification': {
        let message
        try {
          message = JSON.parse(json.Message)
        } catch (err) {
          // not an SES notification (e.g. a manual test publish), nothing to store
          logger.log(`>> SNS notification ignored, Message is not JSON (${json.MessageId})`)
          snsStatus.record(type, 'ignored_not_json')
          break
        }
        let rows
        try {
          rows = await saveFeedback(message)
        } catch (err) {
          return fail('store_failed', 'message processing error', err)
        }
        rows.forEach(({ problemType, email, feedbackType, feedbackSubtype, storeId, orderId }) => {
          logger.log(`>> SES feedback saved: ${problemType} ${feedbackType || ''}/${feedbackSubtype || ''} ` +
            `email=${email} store_id=${storeId} order_id=${orderId}`)
        })
        snsStatus.record(type, 'stored', rows.length)
        break
      }

      default:
        snsStatus.record(type, 'ignored_type')
    }

    return res.status(200).end()
  }
}
