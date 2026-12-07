'use strict'

// Fake of the core "dns" module. Only promises.Resolver#resolveMx, #resolve4 and #resolve6
// are faked: by default every domain has an MX and no A/AAAA record, tests override per domain.

// required by test/setup.js before Module._load is patched, so this is the real module
const realDns = require('dns')

const tables = {
  mx: new Map(),
  a: new Map(),
  aaaa: new Map()
}
const calls = []
const addressCalls = []

const dnsError = code => {
  const err = new Error(`query ${code}`)
  err.code = code
  return err
}

const lookup = (type, domain, fallback) => {
  const entry = tables[type].has(domain) ? tables[type].get(domain) : fallback()
  if (entry instanceof Error) throw entry
  return entry
}

class Resolver {
  constructor (options) {
    this.options = options
  }

  async resolveMx (domain) {
    calls.push(domain)
    return lookup('mx', domain, () => [{ exchange: `mx.${domain}`, priority: 10 }])
  }

  async resolve4 (domain) {
    addressCalls.push(`A ${domain}`)
    return lookup('a', domain, () => dnsError('ENODATA'))
  }

  async resolve6 (domain) {
    addressCalls.push(`AAAA ${domain}`)
    return lookup('aaaa', domain, () => dnsError('ENODATA'))
  }
}

const setter = type => ({
  set (domain, value) {
    tables[type].set(domain, value)
  }
})

module.exports = Object.assign({}, realDns, {
  promises: Object.assign({}, realDns.promises, { Resolver }),
  __mx: Object.assign(setter('mx'), {
    error: dnsError,
    calls
  }),
  __a: setter('a'),
  __aaaa: setter('aaaa'),
  __addressCalls: addressCalls,
  reset () {
    Object.values(tables).forEach(table => table.clear())
    calls.length = 0
    addressCalls.length = 0
  }
})
