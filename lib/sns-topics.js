'use strict'

// SNS topics allowed to post SES feedback to /aws-sns.
// SES_SNS_TOPIC_ARN wins when set. Otherwise the default topic name is used in the app's own
// AWS account, read from STS with the credentials the app already sends e-mails with, so the
// account ID never has to be configured nor committed. Topics of other accounts stay refused:
// anyone can create a topic with the same name in their own account.

const aws = require('aws-sdk')
const settings = require('./settings')

const REGION = 'us-west-2'
const DEFAULT_TOPIC_NAME = 'ses-feedback-uswest2'
// after a failed STS call, wait before trying again (the status page is public)
const FAILURE_BACKOFF_MS = 30 * 1000

let pending = null
let failure = null

// sts:GetCallerIdentity needs no IAM permission, any valid credentials can call it
const readAccountTopic = () => new aws.STS({ region: REGION }).getCallerIdentity({}).promise()
  .then(({ Account }) => {
    if (!/^\d{12}$/.test(String(Account))) {
      throw new Error(`unexpected AWS account id ${Account}`)
    }
    return `arn:aws:sns:${REGION}:${Account}:${DEFAULT_TOPIC_NAME}`
  })

// resolves { arns, source: 'env' | 'sts' }, rejects when no topic is set and the account is unknown
const resolve = (now = Date.now()) => {
  const fromEnv = settings.snsTopicArns()
  if (fromEnv.length) {
    return Promise.resolve({ arns: fromEnv, source: 'env' })
  }
  if (failure && now - failure.at < FAILURE_BACKOFF_MS) {
    return Promise.reject(failure.err)
  }
  if (!pending) {
    pending = readAccountTopic()
      .then(arn => {
        failure = null
        return { arns: [arn], source: 'sts' }
      })
      .catch(err => {
        pending = null
        failure = { at: now, err }
        throw err
      })
  }
  return pending
}

module.exports = {
  REGION,
  DEFAULT_TOPIC_NAME,
  FAILURE_BACKOFF_MS,
  resolve,
  reset: () => {
    pending = null
    failure = null
  }
}
