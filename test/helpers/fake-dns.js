'use strict'

// Fake of the core "dns" module. Only promises.Resolver#resolveMx is faked;
// by default every domain has an MX, tests override per domain.

// required by test/setup.js before Module._load is patched, so this is the real module
const realDns = require('dns')

const table = new Map()
const calls = []

const dnsError = code => {
  const err = new Error(`queryMx ${code}`)
  err.code = code
  return err
}

class Resolver {
  constructor (options) {
    this.options = options
  }

  async resolveMx (domain) {
    calls.push(domain)
    const entry = table.has(domain) ? table.get(domain) : [{ exchange: `mx.${domain}`, priority: 10 }]
    if (entry instanceof Error) throw entry
    return entry
  }
}

module.exports = Object.assign({}, realDns, {
  promises: Object.assign({}, realDns.promises, { Resolver }),
  __mx: {
    set (domain, value) {
      table.set(domain, value)
    },
    error: dnsError,
    calls
  },
  reset () {
    table.clear()
    calls.length = 0
  }
})
