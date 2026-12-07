'use strict'

// Loaded by mocha before any test file (see .mocharc.json).
// Replaces external dependencies so no test can reach AWS, DNS or real stores:
// - aws-sdk: fake SES client that records SendRawEmail params
// - console-files: in-memory logger, so tests can assert on log lines
// - @ecomplus/transactional-mails: stub templates
// - dns: fake MX resolver driven by a table

const fs = require('fs')
const os = require('os')
const path = require('path')
const Module = require('module')

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-ses-test-'))
process.env.ECOM_AUTH_DB = path.join(tmpDir, 'test.sqlite')

const fakeAws = require('./helpers/fake-aws')
const fakeLogger = require('./helpers/fake-logger')
const fakeMails = require('./helpers/fake-transactional-mails')
const fakeDns = require('./helpers/fake-dns')

const mocks = {
  'aws-sdk': fakeAws,
  'console-files': fakeLogger,
  '@ecomplus/transactional-mails': fakeMails,
  dns: fakeDns
}

const originalLoad = Module._load
Module._load = function (request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(mocks, request)) {
    return mocks[request]
  }
  return originalLoad.apply(this, arguments)
}

// keep runtime switches at their defaults unless a test sets them
const ENV_KEYS = Object.keys(process.env).filter(key => key.startsWith('SES_'))
ENV_KEYS.forEach(key => delete process.env[key])

exports.mochaHooks = {
  async beforeEach () {
    fakeAws.__ses.reset()
    fakeAws.__sts.reset()
    fakeLogger.reset()
    fakeDns.reset()
    // state kept by the app between sends
    require('../lib/recipient-validation').clearMxCache()
    require('../lib/store-rate-limit').reset()
    require('../lib/sns-topics').reset()
    require('../lib/sns-status').reset()
    await require('../lib/database').run('DELETE FROM amazon_notifications')
  },
  afterEach () {
    Object.keys(process.env)
      .filter(key => key.startsWith('SES_'))
      .forEach(key => delete process.env[key])
  }
}
