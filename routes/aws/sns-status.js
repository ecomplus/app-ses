'use strict'

// GET /aws-sns/status: whether the SES feedback topic is known, and the latest outcomes of
// the SNS messages posted to /aws-sns. Public, so it only shows fixed codes and timestamps
// (see lib/sns-status.js): no ARN, account ID, token nor e-mail address.

const snsStatus = require('./../../lib/sns-status')
const snsTopics = require('./../../lib/sns-topics')

module.exports = ({ resolveTopics = snsTopics.resolve } = {}) => {
  return async (req, res) => {
    let topic
    try {
      const { source } = await resolveTopics()
      topic = { ready: true, source }
    } catch (err) {
      topic = { ready: false, source: 'sts', error: 'account_unavailable' }
    }
    res.set('Cache-Control', 'no-store')
    res.json(Object.assign({ topic }, snsStatus.snapshot()))
  }
}
