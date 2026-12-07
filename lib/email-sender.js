'use strict'
const nodemailer = require('nodemailer')
const aws = require('aws-sdk')
const sesErrors = require('./ses-errors')
const sendGuard = require('./send-guard')
const storeRateLimit = require('./store-rate-limit')

const sendMail = options => new Promise((resolve, reject) => {
  aws.config.update({
    region: 'us-west-2'
  })

  const transporter = nodemailer.createTransport({
    SES: new aws.SES({
      apiVersion: '2010-12-01'
    })
  })

  transporter.sendMail(options, (err, info) => {
    if (err) {
      // tag with the SES error code and whether a retry makes sense
      return reject(sesErrors.annotate(err))
    }
    resolve(info)
  })
})

// SES message tags only accept ASCII letters, numbers, "_" and "-" (up to 256 chars)
const tagValue = value => String(value === undefined || value === null ? '' : value)
  .replace(/[^A-Za-z0-9_-]/g, '_')
  .slice(0, 256)

// Identify the store (and order or cart) of every message:
// headers come back in SNS bounce/complaint notifications ("include original headers"),
// tags show up in configuration set events (CloudWatch, event destinations)
const identification = ({ storeId, orderId, cartId, status }) => {
  const headers = {}
  if (storeId) headers['X-Ecom-Store-Id'] = String(storeId)
  if (orderId) headers['X-Ecom-Order-Id'] = String(orderId)
  if (cartId) headers['X-Ecom-Cart-Id'] = String(cartId)

  const Tags = [
    { Name: 'store_id', Value: tagValue(storeId) },
    { Name: 'order_status', Value: tagValue(status) }
  ].filter(({ Value }) => Value)

  return { headers, ses: Tags.length ? { Tags } : undefined }
}

// context: { storeId, orderId | cartId, status } used for logs and message identification,
// plus rateLimited: false for e-mails that skip the per-store cap (see below)
module.exports = async ({ html, from, to, cc, storeName, subject }, context = {}) => {
  // drop invalid or suppressed recipients (customer and merchant alike)
  const recipients = await sendGuard.filterRecipients({ to, cc }, context)
  if (!recipients.to && !recipients.cc) {
    throw sendGuard.skipError('no_valid_recipient', context)
  }

  // Per-store cap, counted per message (failed sends count too). It applies unless the caller
  // passes rateLimited: false, which order notifications do for updates after the first e-mail
  // (that address already got one, and a hard bounce there is suppressed by the SNS feedback).
  if (context.rateLimited !== false) {
    const { allowed, limit } = storeRateLimit.tryConsume(context.storeId)
    if (!allowed) {
      throw sendGuard.skipError('store_rate_limit', context, `limit=${limit}/10min`)
    }
  }

  const { headers, ses } = identification(context)
  const options = {
    cc: recipients.cc,
    to: recipients.to,
    subject,
    html,
    replyTo: from,
    headers: Object.assign({
      'Reply-To': from,
      'Loja': storeName
    }, headers),
    from: {
      name: storeName,
      address: 'noreply@e-com.club'
    }
  }
  if (ses) {
    // nodemailer merges this object into the SendRawEmail params
    options.ses = ses
  }

  const info = await sendMail(options)
  // addresses actually used, after the checks above
  info.recipients = recipients
  return info
}
