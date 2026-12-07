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
  abandonedCartEnabled: () => isTrue(process.env.SES_ABANDONED_CART_ENABLED)
}
