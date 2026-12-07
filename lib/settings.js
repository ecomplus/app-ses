'use strict'

// Runtime switches read from environment variables on every call,
// so a restarted process (and the tests) always see the current value.

const isTrue = value => /^(1|true|yes|on)$/i.test(String(value || '').trim())

module.exports = {
  // E-mails for declined payments (unauthorized, voided, refused) are off by default:
  // card testing attacks made every declined card e-mail a fake buyer address right away.
  // Turning this on restores the previous immediate e-mail (a delayed send is not implemented).
  sendDeclinedPaymentEmails: () => isTrue(process.env.SES_SEND_UNAUTHORIZED),

  // Abandoned cart e-mails are suspended by default (no carts saved, no e-mails sent).
  // Read once when the daemon starts, so changing it needs a restart.
  abandonedCartEnabled: () => isTrue(process.env.SES_ABANDONED_CART_ENABLED),

  // Full ARN(s) of the SNS topic(s) allowed to post SES feedback to /aws-sns (comma-separated).
  // Optional: when empty, ses-feedback-uswest2 in the app's own AWS account is used (lib/sns-topics.js).
  snsTopicArns: () => String(process.env.SES_SNS_TOPIC_ARN || '')
    .split(',')
    .map(arn => arn.trim())
    .filter(Boolean),

  // MX lookup before sending is on by default, SES_MX_CHECK=false turns it off
  mxCheckEnabled: () => !/^(0|false|no|off)$/i.test(String(process.env.SES_MX_CHECK || '').trim()),

  // maximum e-mails per store in any 10-minute window (default 60)
  storeMaxEmailsPer10Min: () => {
    const limit = parseInt(process.env.SES_STORE_MAX_EMAILS_PER_10MIN, 10)
    return limit > 0 ? limit : 60
  },

  // extra domains (and their subdomains) that never receive e-mails, comma-separated
  extraBlockedDomains: () => String(process.env.SES_BLOCKED_DOMAINS || '')
    .split(',')
    .map(domain => domain.trim().toLowerCase())
    .filter(Boolean)
}
