const { query, one, transaction, withLineItems } = require('../config/db')
const { notifyOrderStatus } = require('./notification')
const { cancelAndRefund, isStripeError } = require('../services/order')
const { toId } = require('../config/validate')

const ORDER_STATUSES = ['Not Process', 'Processing', 'Completed', 'Cancelled']

// PUT /admin/order-status — เปลี่ยนเป็น Cancelled = คืนเงินและคืนสต็อกด้วย (คืนเงินไม่สำเร็จ = ไม่ยกเลิก)
exports.changeOrderStatus = async (req, res) => {
    try {
        const { orderStatus } = req.body
        const orderId = toId(req.body.orderId)
        if (!ORDER_STATUSES.includes(orderStatus)) {
            return res.status(400).json({ message: 'Invalid order status' })
        }
        const orderUpdate = await transaction(async (conn) => {
            const before = await one('SELECT * FROM `order` WHERE id = ? FOR UPDATE', [orderId], conn)
            if (!before) return null
            // ยกเลิกและคืนเงินแล้ว -> เปลี่ยนสถานะไม่ได้ (สต็อกถูกคืนไปแล้ว), สั่งยกเลิกซ้ำ = ตอบของเดิม
            if (before.status === 'refunded') return orderStatus === 'Cancelled' ? before : { refunded: true }
            if (orderStatus === 'Cancelled') {
                await notifyOrderStatus({ ...before, orderStatus }, conn)
                return cancelAndRefund(before, conn)
            }
            await query(
                'UPDATE `order` SET orderStatus = ?, updatedAt = UTC_TIMESTAMP(3) WHERE id = ?',
                [orderStatus, orderId],
                conn
            )
            const order = await one('SELECT * FROM `order` WHERE id = ?', [orderId], conn)
            // แจ้งลูกค้าเฉพาะเมื่อสถานะเปลี่ยนจริง
            if (before.orderStatus !== orderStatus) await notifyOrderStatus(order, conn)
            return order
        })
        if (!orderUpdate) {
            return res.status(404).json({ message: 'Order not found' })
        }
        if (orderUpdate.refunded) {
            return res.status(400).json({ message: 'คำสั่งซื้อนี้ยกเลิกและคืนเงินแล้ว เปลี่ยนสถานะไม่ได้' })
        }
        res.json(orderUpdate)
    } catch (error) {
        console.error(error)
        if (isStripeError(error)) {
            return res.status(502).json({ message: 'คืนเงินไม่สำเร็จ คำสั่งซื้อยังไม่ถูกยกเลิก กรุณาลองใหม่หรือตรวจสอบใน Stripe' })
        }
        res.status(500).json({ message: 'Server Error' })
    }
}

exports.getOrderAdmin = async (req, res) => {
    try {
        const orders = await query(
            `SELECT o.*, u.email AS _email, u.address AS _address
             FROM \`order\` o JOIN user u ON u.id = o.orderedById
             ORDER BY o.id`
        )
        const shaped = orders.map(({ _email, _address, ...o }) => ({
            ...o,
            orderedBy: { id: o.orderedById, email: _email, address: _address },
        }))
        res.json(await withLineItems(shaped, 'productonorder', 'orderId'))
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}
