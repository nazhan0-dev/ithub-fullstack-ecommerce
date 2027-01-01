const { query, one } = require('../config/db')
const { isText } = require('../config/validate')

exports.create = async (req, res) => {
    try {
        const { name } = req.body
        if (!isText(name, 191)) {
            return res.status(400).json({ message: 'กรุณากรอกชื่อหมวดหมู่ (ไม่เกิน 191 ตัวอักษร)' })
        }
        const result = await query(
            'INSERT INTO category (name, createdAt, updatedAt) VALUES (?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))',
            [name.trim()]
        )
        const category = await one('SELECT * FROM category WHERE id = ?', [result.insertId])
        res.send(category)
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}

exports.list = async (req, res) => {
    try {
        const category = await query('SELECT * FROM category ORDER BY id')
        res.send(category)
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}

exports.remove = async (req, res) => {
    try {
        const id = Number(req.params.id)
        const category = await one('SELECT * FROM category WHERE id = ?', [id])
        if (!category) {
            return res.status(404).json({ message: 'Category not found' })
        }
        // สินค้าในหมวดนี้จะถูกตั้ง categoryId = NULL อัตโนมัติ (ON DELETE SET NULL)
        await query('DELETE FROM category WHERE id = ?', [id])
        res.send(category)
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}
