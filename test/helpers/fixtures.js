'use strict'

// Fake appSdk + order/customer/store fixtures for notification tests

const realSetTimeout = setTimeout

const sleep = ms => new Promise(resolve => realSetTimeout(resolve, ms))

const waitFor = async (predicate, timeout = 2000) => {
  const start = Date.now()
  while (!predicate()) {
    if (Date.now() - start > timeout) {
      throw new Error('waitFor: condition not met in time')
    }
    await sleep(5)
  }
}

// run timers (notification delay, retry backoff) immediately
const fastTimers = () => {
  global.setTimeout = (fn, ms, ...args) => realSetTimeout(fn, 0, ...args)
  return () => {
    global.setTimeout = realSetTimeout
  }
}

const createAppSdk = ({ order, customer, store, failures = {} } = {}) => {
  const calls = []
  const apiRequest = async (storeId, url, method = 'GET', data) => {
    calls.push({ storeId, url, method, data })
    const key = `${method} ${url.replace(/^\//, '')}`
    if (failures[key] && failures[key].length) {
      throw failures[key].shift()
    }
    if (method === 'PATCH') {
      return { response: { status: 204, data: null } }
    }
    if (/^orders\/[^/]+\.json$/.test(url.replace(/^\//, ''))) {
      return { response: { data: JSON.parse(JSON.stringify(order)) } }
    }
    if (/^customers\//.test(url.replace(/^\//, ''))) {
      return { response: { data: customer } }
    }
    if (/stores\/me\.json$/.test(url)) {
      return { response: { data: store } }
    }
    const err = new Error(`Unexpected request ${key}`)
    err.response = { status: 404, data: {} }
    throw err
  }
  return { apiRequest, calls }
}

const paymentRecord = (id, status, minutesAgo = 1, extra = {}) => Object.assign({
  _id: id,
  status,
  date_time: new Date(Date.now() - minutesAgo * 60000).toISOString(),
  flags: ['checkout']
}, extra)

const buildOrder = (payments = [], fulfillments = []) => ({
  _id: 'order0000000000000000001',
  number: 1234,
  status: 'open',
  created_at: new Date(Date.now() - 60 * 60000).toISOString(),
  buyers: [{ _id: 'customer000000000000001' }],
  payments_history: payments,
  fulfillments
})

const customer = { _id: 'customer000000000000001', main_email: 'buyer@gmail.com' }
const store = { name: 'Loja Teste' }
const configObj = { lojista_mail: 'lojista@lojateste.com.br' }

const trigger = (subresource, record, storeId = 2020) => ({
  _id: `trigger-${record._id}`,
  store_id: storeId,
  resource: 'orders',
  resource_id: 'order0000000000000000001',
  subresource,
  inserted_id: record._id,
  action: 'create',
  body: { status: record.status, date_time: record.date_time }
})

module.exports = {
  sleep,
  waitFor,
  fastTimers,
  createAppSdk,
  paymentRecord,
  buildOrder,
  customer,
  store,
  configObj,
  trigger
}
