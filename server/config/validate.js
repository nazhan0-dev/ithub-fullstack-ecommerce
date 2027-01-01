// ตรวจค่าที่รับจากผู้ใช้ก่อนส่งเข้า SQL (ค่าที่ไม่ใช่ตัวเลขทำให้ MySQL ตอบ error แล้วกลายเป็น 500)
const MAX_INT = 2147483647 // ใหญ่สุดของคอลัมน์ INT

// id จาก body: เลขจำนวนเต็มบวก ไม่ใช่ -> null
const toId = (value) => {
    const id = Number(value)
    return Number.isInteger(id) && id > 0 && id <= MAX_INT ? id : null
}

// ใช้กับ router.param: /product/abc -> 404
const idParam = (req, res, next, value) =>
    toId(value) ? next() : res.status(404).json({ message: 'Not found' })

const isText = (value, max) => typeof value === 'string' && value.trim() !== '' && value.length <= max

module.exports = { MAX_INT, toId, idParam, isText }
