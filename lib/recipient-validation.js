'use strict'

// Basic recipient checks before sending: syntax, placeholder/marketplace addresses, MX.
// Extra protection only: an invented mailbox on a real provider (e.g. x7k2@gmail.com)
// passes all of them.

const dns = require('dns')
const settings = require('./settings')

// pragmatic syntax: dot-atom local part, hostname labels, alphabetic (or punycode) TLD
const EMAIL_RE = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/

const BLOCKED_DOMAIN_PATTERNS = [
  // reserved for documentation and tests (RFC 2606 / RFC 6761)
  /(^|\.)example\.(com|net|org)$/,
  /\.(example|test|invalid|localhost|local)$/,
  // marketplace relay or anonymized buyer addresses, they bounce for unregistered senders
  /(^|\.)mercado(livre|libre)\.com(\.[a-z]{2})?$/,
  /(^|\.)marketplace\.amazon\.[a-z.]+$/,
  // placeholder domains typed when the buyer has no e-mail
  /(^|\.)(teste?|exemplo|dominio)\.com(\.br)?$/
]

const PLACEHOLDER_LOCAL_PARTS = [
  /^n(a|ã)o[._-]?(informado|tem|possui|cadastrado|consta)\d*$/,
  /^sem[._-]?e?[._-]?mail\d*$/,
  /^no[._-]?e?[._-]?mail\d*$/,
  /^(null|undefined|none|nenhum|teste?|test)$/
]

const normalize = value => {
  const text = String(value || '')
  const match = text.match(/<([^>]+)>/)
  return (match ? match[1] : text).trim().toLowerCase()
}

const isBlockedDomain = domain => {
  if (BLOCKED_DOMAIN_PATTERNS.some(pattern => pattern.test(domain))) {
    return true
  }
  return settings.extraBlockedDomains().some(blocked => domain === blocked || domain.endsWith(`.${blocked}`))
}

// synchronous checks, returns a skip reason or null
const checkSyntaxAndLists = email => {
  const address = normalize(email)
  if (address.length > 254 || !EMAIL_RE.test(address)) {
    return 'invalid_syntax'
  }
  const at = address.lastIndexOf('@')
  const localPart = address.slice(0, at)
  const domain = address.slice(at + 1)
  if (localPart.length > 64) {
    return 'invalid_syntax'
  }
  if (isBlockedDomain(domain)) {
    return 'blocked_domain'
  }
  if (PLACEHOLDER_LOCAL_PARTS.some(pattern => pattern.test(localPart))) {
    return 'placeholder_address'
  }
  return null
}

const MX_TTL_FOUND_MS = 6 * 60 * 60 * 1000
const MX_TTL_MISSING_MS = 60 * 60 * 1000
const MX_TTL_DNS_ERROR_MS = 5 * 60 * 1000
const MX_CACHE_MAX = 10000
const mxCache = new Map()

let resolver = null
const getResolver = () => {
  if (!resolver) {
    resolver = new dns.promises.Resolver({ timeout: 3000, tries: 2 })
  }
  return resolver
}

// RFC 5321 section 5.1: a domain without MX records takes e-mail at its A/AAAA address
// ("implicit MX"), and SES delivers there too
const hasAddressRecord = async domain => {
  let failed = false
  for (const method of ['resolve4', 'resolve6']) {
    try {
      if ((await getResolver()[method](domain)).length) {
        return true
      }
    } catch (err) {
      if (err.code !== 'ENODATA' && err.code !== 'ENOTFOUND') {
        failed = true
      }
    }
  }
  return failed ? null : false
}

// true: takes e-mail, false: domain does not take e-mail, null: DNS failed (unknown)
const lookupMx = async domain => {
  try {
    const records = await getResolver().resolveMx(domain)
    // RFC 7505 "null MX" (exchange ".") means the domain accepts no e-mail
    return records.some(({ exchange }) => exchange && exchange !== '.')
  } catch (err) {
    if (err.code === 'ENOTFOUND') {
      // NXDOMAIN: the domain does not exist
      return false
    }
    if (err.code === 'ENODATA') {
      // the domain exists but has no MX records
      return hasAddressRecord(domain)
    }
    return null
  }
}

const hasMx = domain => {
  const cached = mxCache.get(domain)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result
  }
  if (mxCache.size >= MX_CACHE_MAX) {
    // drop the oldest entry
    mxCache.delete(mxCache.keys().next().value)
  }
  const result = lookupMx(domain).then(found => {
    const ttl = found === true ? MX_TTL_FOUND_MS : found === false ? MX_TTL_MISSING_MS : MX_TTL_DNS_ERROR_MS
    mxCache.set(domain, { result: Promise.resolve(found), expiresAt: Date.now() + ttl })
    return found
  })
  // concurrent sends to the same domain share one lookup
  mxCache.set(domain, { result, expiresAt: Date.now() + MX_TTL_DNS_ERROR_MS })
  return result
}

// MX check, returns 'no_mx' or null (DNS failures never block a send)
const checkMx = async email => {
  if (!settings.mxCheckEnabled()) {
    return null
  }
  const address = normalize(email)
  const domain = address.slice(address.lastIndexOf('@') + 1)
  return (await hasMx(domain)) === false ? 'no_mx' : null
}

module.exports = {
  normalize,
  checkSyntaxAndLists,
  checkMx,
  clearMxCache: () => mxCache.clear()
}
