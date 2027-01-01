/* Where the website asks for a product page. See _lib/shop.js. */
'use strict';
const shop = require('./_lib/shop.js').makeShop();
module.exports = (req, res) => shop(req, res);
