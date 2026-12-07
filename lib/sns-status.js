'use strict'

// Recent outcomes of the SNS messages posted to /aws-sns, shown at /aws-sns/status so the
// subscription can be checked without server logs (in memory, per process).
// Only fixed codes are kept: no topic ARN, token, URL, message body nor e-mail address.

const MAX_ENTRIES = 20
const TYPES = ['SubscriptionConfirmation', 'Notification', 'UnsubscribeConfirmation']

const recent = []
let lastConfirmation = null

// type comes from the request body, so anything unknown is recorded as "other"
const record = (type, result, count) => {
  const entry = {
    at: new Date().toISOString(),
    type: TYPES.includes(type) ? type : 'other',
    result
  }
  if (typeof count === 'number') {
    entry.count = count
  }
  recent.unshift(entry)
  if (recent.length > MAX_ENTRIES) {
    recent.length = MAX_ENTRIES
  }
  // kept apart, so other traffic never pushes it out of the page
  if (entry.type === 'SubscriptionConfirmation') {
    lastConfirmation = entry
  }
  return entry
}

module.exports = {
  MAX_ENTRIES,
  record,
  snapshot: () => ({ last_confirmation: lastConfirmation, recent: recent.slice() }),
  reset: () => {
    recent.length = 0
    lastConfirmation = null
  }
}
