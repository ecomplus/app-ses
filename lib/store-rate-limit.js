'use strict'

// At most N e-mails per store in any 10-minute window (sliding window, in memory,
// per process). Caps the damage of an attack on a single store.

const settings = require('./settings')

const WINDOW_MS = 10 * 60 * 1000
const MAX_TRACKED_STORES = 5000
const sentAt = new Map()

const prune = now => {
  for (const [key, timestamps] of sentAt) {
    if (!timestamps.length || now - timestamps[timestamps.length - 1] >= WINDOW_MS) {
      sentAt.delete(key)
    }
  }
}

// registers one e-mail for the store when allowed
const tryConsume = (storeId, now = Date.now()) => {
  const key = String(storeId || 'unknown')
  const limit = settings.storeMaxEmailsPer10Min()
  const recent = (sentAt.get(key) || []).filter(timestamp => now - timestamp < WINDOW_MS)
  if (recent.length >= limit) {
    sentAt.set(key, recent)
    return { allowed: false, count: recent.length, limit }
  }
  recent.push(now)
  sentAt.set(key, recent)
  if (sentAt.size > MAX_TRACKED_STORES) {
    prune(now)
  }
  return { allowed: true, count: recent.length, limit }
}

module.exports = {
  WINDOW_MS,
  tryConsume,
  reset: () => sentAt.clear()
}
