'use strict'
const nodemailer = require('nodemailer')
const aws = require('aws-sdk')
const sesErrors = require('./ses-errors')
const sendGuard = require('./send-guard')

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

// context: { storeId, orderId | cartId, status } used for logs (and message identification)
module.exports = async ({ html, from, to, cc, storeName, subject }, context = {}) => {
  // drop suppressed recipients (hard bounce or complaint), customer and merchant alike
  const recipients = await sendGuard.filterRecipients({ to, cc }, context)
  if (!recipients.to && !recipients.cc) {
    throw sendGuard.skipError('no_valid_recipient', context)
  }

  const options = {
    cc: recipients.cc,
    to: recipients.to,
    subject,
    html,
    replyTo: from,
    headers: {
      'Reply-To': from,
      'Loja': storeName
    },
    from: {
      name: storeName,
      address: 'noreply@e-com.club'
    }
  }

  const info = await sendMail(options)
  // addresses actually used, after the checks above
  info.recipients = recipients
  return info
}
