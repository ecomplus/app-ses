'use strict'

const logger = require('console-files')
const transactionalMails = require('@ecomplus/transactional-mails')
const triggerActions = require('./trigger-actions')
const emailSender = require('./email-sender')
const sesErrors = require('./ses-errors')
const getConfig = require('./store-api/get-config')
const settings = require('./settings')
const db = require('./database')

const CYCLE_INTERVAL_MS = 2 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

// oldest pending cart of each store: at most one abandoned cart e-mail per store per cycle
const getCarts = () => db.all(`SELECT * FROM ecomplus_cart_watch WHERE id IN (
    SELECT MIN(id) FROM ecomplus_cart_watch WHERE send = 0 GROUP BY store_id
  ) LIMIT 1600`)

const deleteOldCarts = async () => {
  const endDate = new Date()
  endDate.setMonth(endDate.getMonth() - 2) // Subtract 2 months
  await db.run('DELETE FROM ecomplus_cart_watch WHERE DATE(created_at) <= DATE(?)', [endDate.toISOString()])
  logger.log('> Deleted old carts in SQL')
}

// Flags the row as sent BEFORE sending. A single conditional UPDATE runs as its own
// SQLite transaction, so only one cycle (or process) can win the claim, and the cart is
// never e-mailed again even if the send or the cleanup afterwards fails.
const claimCart = async rowId => {
  const { changes } = await db.run('UPDATE ecomplus_cart_watch SET send = 1 WHERE id = ? AND send = 0', [rowId])
  return changes === 1
}

const deleteCart = (storeId, cartId) => {
  return db.run('DELETE FROM ecomplus_cart_watch WHERE store_id = ? AND cart_id = ?', [storeId, cartId])
}

// resolves only after every e-mail of the cart was actually sent (or rejects on the first failure)
const sendMail = async (cart, appSdk, storeId, configObj, lang) => {
  const store = (await appSdk.apiRequest(storeId, '/stores/me.json', 'GET')).response.data
  const customers = Array.isArray(cart.customers) ? cart.customers : []
  let sent = 0

  for (const customerId of customers) {
    const customer = (await appSdk.apiRequest(storeId, `customers/${customerId}.json`)).response.data
    const html = await transactionalMails.abandonedCart(store, customer, cart, lang)
    const from = configObj.lojista_mail
    const options = {
      html,
      from,
      to: customer.main_email,
      cc: from,
      storeName: store.name,
      subject: triggerActions.abandonedCart.subject[lang]
    }
    if (configObj.abandoned_cart) {
      if (configObj.abandoned_cart.disable_customer) {
        delete options.to
      }
      if (configObj.abandoned_cart.disable_merchant) {
        delete options.cc
      }
    }

    try {
      await emailSender(options, { storeId, cartId: cart._id, status: 'abandoned_cart' })
    } catch (err) {
      if (err.type === 'SkipSend') {
        // no valid recipient for this customer (already logged), go on with the next one
        continue
      }
      throw err
    }
    sent++
    logger.log(`--> E-mail sent / cart abandoned / #${cart._id} / #${storeId}`)
  }
  return sent
}

const processCart = async (appSdk, row) => {
  const storeId = row.store_id
  const cartId = row.cart_id

  let configObj
  try {
    configObj = await getConfig({ appSdk, storeId }, true)
  } catch (err) {
    if (err.appWithoutAuth) {
      await db.run('DELETE FROM ecomplus_cart_watch WHERE store_id = ?', [storeId])
      logger.log(`> Store Carts #${storeId} deleted, without auth`)
      return
    }
    throw err
  }
  const lang = (configObj.lang && configObj.lang === 'Inglês') ? 'en_us' : 'pt_br'

  const sendAt = new Date(row.created_at).getTime() + (configObj.is_abandoned_after_days || 1) * DAY_MS
  if (Date.now() < sendAt) {
    return
  }

  let cart
  try {
    cart = (await appSdk.apiRequest(storeId, `carts/${cartId}.json`)).response.data
  } catch (err) {
    if (err.response && err.response.status === 404) {
      await deleteCart(storeId, cartId)
      logger.log(`> Deleted cart: ${cartId} #${storeId}, not found in API`)
      return
    }
    throw err
  }

  if (cart.available !== true || cart.completed !== false) {
    // completed or unavailable carts are never e-mailed, drop them so they don't block the store queue
    await deleteCart(storeId, cartId)
    logger.log(`> Cart ${cartId} deleted / completed: ${cart.completed}, available: ${cart.available} / #${storeId}`)
    return
  }

  if (!(await claimCart(row.id))) {
    // another cycle or process already took this cart
    return
  }

  try {
    await sendMail(cart, appSdk, storeId, configObj, lang)
  } catch (err) {
    if (!err.isSesError) {
      throw err
    }
    // the row stays flagged as sent: abandoned cart e-mails are never retried
    logger.error(sesErrors.format(err, { storeId, cartId, status: 'abandoned_cart', retry: false }))
    return
  }

  // cleanup only, the row is already flagged as sent: also drop other pending carts of the same customer
  try {
    await deleteCart(storeId, cartId)
    for (const customerId of (cart.customers || [])) {
      await db.run('DELETE FROM ecomplus_cart_watch WHERE customers_ids = ?', [JSON.stringify([customerId])])
    }
    logger.log(`--> cart ${cartId} deleted / notification Ok /${storeId}`)
  } catch (err) {
    logger.error(`> Error deleting cart ${cartId} #${storeId} (already flagged as sent) =>`, err)
  }
}

let isRunning = false

const runCycle = async appSdk => {
  if (!settings.abandonedCartEnabled() || isRunning) {
    // disabled, or the previous cycle is still running: never process the same carts twice
    return
  }
  isRunning = true
  try {
    try {
      await deleteOldCarts()
    } catch (err) {
      logger.error('> Error deleting old abandoned carts =>', err)
    }

    const carts = await getCarts()
    logger.log(`>> Carts: ${carts.length} `)
    await Promise.all(carts.map(row => {
      return processCart(appSdk, row).catch(err => {
        logger.error(`>Error cart #${row.cart_id} (${row.created_at}), store #${row.store_id} => `, err)
      })
    }))
  } finally {
    isRunning = false
  }
}

module.exports = appSdk => {
  if (!settings.abandonedCartEnabled()) {
    logger.log('--> Carts abandoned: disabled (set SES_ABANDONED_CART_ENABLED=true to enable)')
    return
  }
  logger.log('--> Carts abandoned')

  // next cycle starts 2 minutes after the previous one fully finished
  const start = () => runCycle(appSdk)
    .catch(err => logger.error('> Error getting cart =>', err))
    .finally(() => setTimeout(start, CYCLE_INTERVAL_MS))

  start()
}

Object.assign(module.exports, { runCycle, processCart, claimCart, sendMail })
