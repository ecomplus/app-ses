'use strict'
const logger = require('console-files')
const settings = require('./settings')
const db = require('./database')

module.exports = ({ appSdk }) => {
  return trigger => {
    if (!settings.abandonedCartEnabled()) {
      // abandoned cart e-mails suspended: don't queue carts that would be e-mailed later
      return Promise.resolve()
    }

    let storeId = trigger.store_id
    let cartId = trigger.inserted_id
    let url = `carts/${cartId}.json`

    return appSdk
      .apiRequest(storeId, url)
      .then(resp => resp.response.data)
      .then(async data => {
        const { _id, available, completed } = data
        if (available && completed === false) {
          const sql = 'INSERT OR IGNORE INTO ecomplus_cart_watch (cart_id, store_id, created_at, customers_ids) VALUES (?, ?, ?, ?)'
          const values = [data._id, storeId, new Date().toISOString(), JSON.stringify(data.customers || [])]
          const { changes } = await db.run(sql, values)
          if (changes) {
            logger.log(`--> Cart saved / #${_id} / #${storeId}`)
          }
        } else {
          await db.run('DELETE FROM ecomplus_cart_watch WHERE cart_id = ?', [_id])
          logger.log(`> cart ${_id} deleted / status: completed`)
          if (completed === true && data.customers) {
            for (const customerId of data.customers) {
              await db.run('DELETE FROM ecomplus_cart_watch WHERE customers_ids = ?', [JSON.stringify([customerId])])
              logger.log(`> all carts of customer ${customerId} deleted`)
            }
          }
        }
      })
      .catch(err => {
        logger.error(`Error save cart ${cartId}/ #${storeId} => `, err)
      })
  }
}
