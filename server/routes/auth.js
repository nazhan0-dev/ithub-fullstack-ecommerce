const express = require('express')
const router = express.Router()
const { authCheck, adminCheck } = require('../middlewares/authCheck')
const { register, login, logout, currentUser } = require('../controllers/auth')

router.post('/register', register)
router.post('/login', login)
router.post('/logout', logout)
router.post('/current-user', authCheck, currentUser)
router.post('/current-admin', authCheck, adminCheck, currentUser)

module.exports = router
