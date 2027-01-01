const express = require('express')
const router = express.Router()
const { idParam } = require('../config/validate')
const { authCheck, adminCheck } = require('../middlewares/authCheck')
const { create, list, remove } = require('../controllers/category')

router.param('id', idParam)

router.post('/category', authCheck, adminCheck, create)
router.get('/category', list)
router.delete('/category/:id', authCheck, adminCheck, remove)

module.exports = router
