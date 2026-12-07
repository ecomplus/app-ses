'use strict'

// Every template returns a tiny HTML naming the template, e.g. "<p>tpl:new_order</p>"

const rendered = []

module.exports = new Proxy({}, {
  get (target, name) {
    if (name === '__rendered') return rendered
    if (typeof name !== 'string') return undefined
    return async () => {
      rendered.push(name)
      return `<p>tpl:${name}</p>`
    }
  }
})
