'use strict'

const assert = require('assert')
const { __ses, __sts } = require('aws-sdk')
const snsTopics = require('../lib/sns-topics')

describe('SNS feedback topic', () => {
  it('defaults to ses-feedback-uswest2 in the account of the app credentials', async () => {
    __sts.setAccount('073998327173')
    assert.deepStrictEqual(await snsTopics.resolve(), {
      arns: ['arn:aws:sns:us-west-2:073998327173:ses-feedback-uswest2'],
      source: 'sts'
    })
  })

  it('reads the account once', async () => {
    await snsTopics.resolve()
    await Promise.all([snsTopics.resolve(), snsTopics.resolve()])
    assert.strictEqual(__sts.calls, 1)
  })

  it('uses SES_SNS_TOPIC_ARN without calling STS', async () => {
    process.env.SES_SNS_TOPIC_ARN = 'arn:aws:sns:us-west-2:111111111111:a, arn:aws:sns:us-west-2:111111111111:b'
    assert.deepStrictEqual(await snsTopics.resolve(), {
      arns: ['arn:aws:sns:us-west-2:111111111111:a', 'arn:aws:sns:us-west-2:111111111111:b'],
      source: 'env'
    })
    assert.strictEqual(__sts.calls, 0)
  })

  it('rejects an unexpected account id', async () => {
    __sts.setAccount('not-an-account')
    await assert.rejects(snsTopics.resolve(), /unexpected AWS account id/)
  })

  it('waits before trying STS again after a failure', async () => {
    const t0 = Date.now()
    __sts.failNext(__ses.awsError('NetworkingError'))
    await assert.rejects(snsTopics.resolve(t0), err => err.code === 'NetworkingError')
    await assert.rejects(snsTopics.resolve(t0 + 1000), err => err.code === 'NetworkingError')
    assert.strictEqual(__sts.calls, 1, 'no new STS call during the backoff')
    const after = await snsTopics.resolve(t0 + snsTopics.FAILURE_BACKOFF_MS)
    assert.strictEqual(after.source, 'sts')
    assert.strictEqual(__sts.calls, 2)
  })
})
