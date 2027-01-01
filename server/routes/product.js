const express = require('express')
const router = express.Router()
const { idParam } = require('../config/validate')
const { authCheck, adminCheck } = require('../middlewares/authCheck')
const {
    create, list, remove, listby, searchFilters, update, read, createImages, removeImage,
} = require('../controllers/product')

router.param('id', idParam)

router.post('/product', authCheck, adminCheck, create)
router.get('/products/:count', list)
router.get('/product/:id', read)
router.put('/product/:id', authCheck, adminCheck, update)
router.delete('/product/:id', authCheck, adminCheck, remove)
router.post('/productby', listby)
router.post('/search/filters', searchFilters)

// รูปสินค้า / แบนเนอร์ (Cloudinary)
router.post('/images', authCheck, adminCheck, createImages)
router.post('/removeimages', authCheck, adminCheck, removeImage)

module.exports = router
