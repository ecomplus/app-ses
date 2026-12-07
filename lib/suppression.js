'use strict'

// SES bounce/complaint feedback (from the SNS topic) and the lookup run before every send.

const db = require('./database')

const normalizeEmail = value => {
  const text = String(value || '')
  const match = text.match(/<([^>]+)>/)
  return (match ? match[1] : text).trim().toLowerCase()
}

const headerValue = (mail, name) => {
  const header = ((mail && mail.headers) || [])
    .find(header => header && String(header.name).toLowerCase() === name.toLowerCase())
  return header ? header.value : null
}

// one row per recipient, for Bounce and Complaint notifications (identity notifications
// use notificationType, configuration set events use eventType)
const parseFeedback = message => {
  const type = message && (message.notificationType || message.eventType)
  const mail = (message && message.mail) || {}
  const storeId = parseInt(headerValue(mail, 'X-Ecom-Store-Id'), 10) || null
  const orderId = headerValue(mail, 'X-Ecom-Order-Id')

  if (type === 'Bounce' && message.bounce) {
    const { bounceType, bounceSubType, bouncedRecipients } = message.bounce
    return (bouncedRecipients || []).map(({ emailAddress }) => ({
      problemType: 'Bounce',
      email: normalizeEmail(emailAddress),
      feedbackType: bounceType || null,
      feedbackSubtype: bounceSubType || null,
      storeId,
      orderId
    }))
  }

  if (type === 'Complaint' && message.complaint) {
    const { complaintFeedbackType, complaintSubType, complainedRecipients } = message.complaint
    return (complainedRecipients || []).map(({ emailAddress }) => ({
      problemType: 'Complaint',
      email: normalizeEmail(emailAddress),
      feedbackType: complaintFeedbackType || null,
      feedbackSubtype: complaintSubType || null,
      storeId,
      orderId
    }))
  }

  return []
}

const saveFeedback = async message => {
  const rows = parseFeedback(message).filter(({ email }) => email)
  const createdAt = new Date().toISOString()
  for (const { problemType, email, feedbackType, feedbackSubtype, storeId, orderId } of rows) {
    await db.run(`INSERT INTO amazon_notifications
      (problem_type, email_address, feedback_type, feedback_subtype, store_id, order_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [problemType, email, feedbackType, feedbackSubtype, storeId, orderId, createdAt])
  }
  return rows
}

// Hard bounces and complaints block the address. Rows saved before bounce types were
// recorded (feedback_type NULL) are treated as hard bounces.
const findSuppression = async email => {
  const row = await db.get(`SELECT problem_type FROM amazon_notifications
    WHERE email_address = ? COLLATE NOCASE
      AND (problem_type = 'Complaint' OR (problem_type = 'Bounce' AND (feedback_type IS NULL OR feedback_type = 'Permanent')))
    LIMIT 1`, [normalizeEmail(email)])
  if (!row) {
    return null
  }
  return row.problem_type === 'Complaint' ? 'complaint' : 'hard_bounce'
}

module.exports = { parseFeedback, saveFeedback, findSuppression, normalizeEmail }
