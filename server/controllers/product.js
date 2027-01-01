const cloudinary = require('../config/cloudinary')
const { query, one, transaction, withCategoryAndImages } = require('../config/db')
const { notifyRestock } = require('./notification')
const { MAX_INT, toId, isText } = require('../config/validate')

// คอลัมน์ที่อนุญาตให้เรียงลำดับ (กัน SQL injection จากชื่อคอลัมน์)
const SORTABLE = ['id', 'title', 'price', 'sold', 'quantity', 'createdAt', 'updatedAt']

const toInt = (v, fallback) => {
    const n = parseInt(v, 10)
    return Number.isNaN(n) ? fallback : n
}

// จำนวนรายการที่ขอได้ต่อครั้ง: 1-1000
const toLimit = (v, fallback) => Math.min(1000, Math.max(1, toInt(v, fallback)))

const isEmpty = (v) => v === '' || v == null
const isQuantity = (v) => Number.isInteger(v) && v >= 0 && v <= MAX_INT
const isImage = (img) => isText(img?.public_id, 191) && isText(img.url, 191) && isText(img.secure_url, 191)

// ตรวจและแปลงข้อมูลสินค้าจากฟอร์ม -> { values, images } หรือ { error }
function parseProduct(body) {
    const price = isEmpty(body.price) ? NaN : Number(body.price)
    const quantity = isEmpty(body.quantity) ? NaN : Number(body.quantity)
    const categoryId = isEmpty(body.categoryId) ? null : toId(body.categoryId)
    // เกณฑ์แจ้งเตือนสินค้าใกล้หมด (ไม่ส่งมา = 5, 0 = ไม่แจ้ง)
    const threshold = isEmpty(body.lowStockThreshold) ? 5 : Number(body.lowStockThreshold)
    const images = body.images ?? []

    if (!isText(body.title, 255)) return { error: 'กรุณากรอกชื่อสินค้า (ไม่เกิน 255 ตัวอักษร)' }
    if (!isEmpty(body.description) && typeof body.description !== 'string') return { error: 'รายละเอียดสินค้าไม่ถูกต้อง' }
    if (!Number.isFinite(price) || price < 0) return { error: 'ราคาสินค้าไม่ถูกต้อง' }
    if (!isQuantity(quantity)) return { error: 'จำนวนสินค้าต้องเป็นจำนวนเต็มตั้งแต่ 0' }
    if (!isEmpty(body.categoryId) && !categoryId) return { error: 'หมวดหมู่ไม่ถูกต้อง' }
    if (!isQuantity(threshold)) return { error: 'เกณฑ์แจ้งเตือนสินค้าใกล้หมดไม่ถูกต้อง' }
    if (!Array.isArray(images) || !images.every(isImage)) return { error: 'ข้อมูลรูปสินค้าไม่ถูกต้อง' }

    return { values: [body.title.trim(), body.description || '', price, quantity, categoryId, threshold], images }
}

// ฐานข้อมูลไม่รับข้อมูล -> แจ้ง 400 พร้อมบอกว่าช่องไหน (แทน 500 เฉย ๆ)
const saveError = (res, error) => {
    if (error.code === 'ER_DATA_TOO_LONG') {
        return res.status(400).json({ message: 'รายละเอียดสินค้ายาวเกินไป' })
    }
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
        return res.status(400).json({ message: 'ไม่พบหมวดหมู่ที่เลือก' })
    }
    console.error(error)
    res.status(500).json({ message: 'Server Error' })
}

async function insertImages(productId, images, conn) {
    if (!images.length) return
    await query(
        'INSERT INTO image (asset_id, public_id, url, secure_url, productId, createdAt, updatedAt) VALUES ?',
        [images.map((img) => [img.asset_id || '', img.public_id, img.url, img.secure_url, productId, new Date(), new Date()])],
        conn
    )
}

exports.create = async (req, res) => {
    try {
        const { values, images, error } = parseProduct(req.body)
        if (error) return res.status(400).json({ message: error })
        const product = await transaction(async (conn) => {
            const result = await query(
                `INSERT INTO product (title, description, price, quantity, categoryId, lowStockThreshold, createdAt, updatedAt)
                 VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
                values,
                conn
            )
            await insertImages(result.insertId, images, conn)
            return one('SELECT * FROM product WHERE id = ?', [result.insertId], conn)
        })
        res.send(product)
    } catch (error) {
        saveError(res, error)
    }
}

exports.list = async (req, res) => {
    try {
        const count = toLimit(req.params.count, 20)
        const products = await query('SELECT * FROM product ORDER BY createdAt DESC LIMIT ?', [count])
        res.send(await withCategoryAndImages(products))
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}

exports.read = async (req, res) => {
    try {
        const product = await one('SELECT * FROM product WHERE id = ?', [Number(req.params.id)])
        if (!product) {
            return res.status(404).json({ message: 'Product not found' })
        }
        const [full] = await withCategoryAndImages([product])
        res.send(full)
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}

exports.update = async (req, res) => {
    try {
        const id = Number(req.params.id)
        const { values, images, error } = parseProduct(req.body)
        if (error) return res.status(400).json({ message: error })
        // จำนวนที่ฟอร์มโหลดมาตอนเปิด (ไม่ส่งมา = เขียนทับตามที่ส่ง)
        const before = isEmpty(req.body.quantityBefore) ? null : Number(req.body.quantityBefore)
        if (before !== null && !isQuantity(before)) return res.status(400).json({ message: 'จำนวนสินค้าเดิมไม่ถูกต้อง' })
        const product = await transaction(async (conn) => {
            // ล็อกแถวไว้: ไม่ให้มีคำสั่งซื้อตัดสต็อกแทรกระหว่างตรวจกับบันทึก
            const now = await one('SELECT quantity FROM product WHERE id = ? FOR UPDATE', [id], conn)
            if (now && before !== null && now.quantity !== before) {
                // ไม่ได้แก้ช่องจำนวน -> ใช้สต็อกปัจจุบัน, แก้ไว้ -> ให้ admin ตรวจก่อน
                if (values[3] !== before) return { conflict: now.quantity }
                values[3] = now.quantity
            }
            const result = await query(
                `UPDATE product SET title = ?, description = ?, price = ?, quantity = ?, categoryId = ?, lowStockThreshold = ?, updatedAt = UTC_TIMESTAMP(3)
                 WHERE id = ?`,
                [...values, id],
                conn
            )
            if (result.affectedRows === 0) return null
            // แทนที่รูปทั้งหมดด้วยชุดใหม่
            await query('DELETE FROM image WHERE productId = ?', [id], conn)
            await insertImages(id, images, conn)
            const updated = await one('SELECT * FROM product WHERE id = ?', [id], conn)
            // เติมสต็อกแล้ว -> แจ้งลูกค้าที่กด "แจ้งเตือนเมื่อมีของ" ไว้
            await notifyRestock(updated, conn)
            return updated
        })
        if (!product) {
            return res.status(404).json({ message: 'Product not found' })
        }
        if (product.conflict !== undefined) {
            return res.status(409).json({
                message: `สต็อกเปลี่ยนจาก ${before} เป็น ${product.conflict} ระหว่างที่แก้ไข ตรวจจำนวนแล้วกดบันทึกอีกครั้ง`,
                quantity: product.conflict,
            })
        }
        res.send(product)
    } catch (error) {
        saveError(res, error)
    }
}

exports.remove = async (req, res) => {
    try {
        const id = Number(req.params.id)
        const product = await one('SELECT id FROM product WHERE id = ?', [id])
        if (!product) {
            return res.status(404).json({ message: 'Product not found' })
        }
        // สินค้าที่อยู่ในตะกร้าของลูกค้า ลบไม่ได้ (foreign key) — แจ้งให้ชัดเจน
        const inCart = await one('SELECT COUNT(*) AS n FROM productoncart WHERE productId = ?', [id])
        if (inCart.n > 0) {
            return res.status(400).json({ message: 'สินค้านี้อยู่ในตะกร้าของลูกค้า ยังลบไม่ได้' })
        }
        // สินค้าที่เคยถูกสั่งซื้อแล้ว ลบไม่ได้ เพื่อเก็บประวัติคำสั่งซื้อไว้
        const inOrder = await one('SELECT COUNT(*) AS n FROM productonorder WHERE productId = ?', [id])
        if (inOrder.n > 0) {
            return res.status(400).json({ message: 'สินค้านี้มีอยู่ในคำสั่งซื้อแล้ว ลบไม่ได้' })
        }

        // ลบรูปบน Cloudinary ก่อน แล้วค่อยลบสินค้า (รูปในตาราง image ถูกลบตามอัตโนมัติ)
        const images = await query('SELECT public_id FROM image WHERE productId = ?', [id])
        await Promise.all(images.map((image) => cloudinary.uploader.destroy(image.public_id)))
        await query('DELETE FROM product WHERE id = ?', [id])
        res.send('Delete Success !!')
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}

exports.listby = async (req, res) => {
    try {
        const { sort, order, limit } = req.body
        const column = SORTABLE.includes(sort) ? sort : 'createdAt'
        const direction = String(order).toLowerCase() === 'asc' ? 'ASC' : 'DESC'
        const products = await query(`SELECT * FROM product ORDER BY \`${column}\` ${direction} LIMIT ?`, [toLimit(limit, 12)])
        res.send(await withCategoryAndImages(products))
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}

// ค้นหา + หมวดหมู่ + ช่วงราคา ใช้พร้อมกันได้
exports.searchFilters = async (req, res) => {
    try {
        const { query: text, category, price } = req.body
        const where = []
        const params = []

        if (text) {
            where.push('title LIKE ?')
            params.push(`%${String(text).replace(/[\\%_]/g, '\\$&')}%`)
        }
        if (Array.isArray(category) && category.length > 0) {
            const ids = category.map(toId)
            if (ids.includes(null)) return res.status(400).json({ message: 'หมวดหมู่ไม่ถูกต้อง' })
            where.push('categoryId IN (?)')
            params.push(ids)
        }
        if (Array.isArray(price) && price.length === 2) {
            const range = price.map(Number)
            if (!range.every(Number.isFinite)) return res.status(400).json({ message: 'ช่วงราคาไม่ถูกต้อง' })
            where.push('price BETWEEN ? AND ?')
            params.push(...range)
        }

        const sql = `SELECT * FROM product ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY createdAt DESC`
        const products = await query(sql, params)
        res.send(await withCategoryAndImages(products))
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}

// ---------- รูปภาพ (Cloudinary) ----------

exports.createImages = async (req, res) => {
    try {
        // รับเฉพาะรูปแบบ data URL: ถ้าปล่อยข้อความอื่น SDK จะมองเป็น path แล้วอ่านไฟล์ในเครื่อง server ขึ้นไปแทน
        const { image } = req.body
        if (typeof image !== 'string' || !/^data:image\/(jpeg|png|webp|gif|avif);base64,/.test(image)) {
            return res.status(400).json({ message: 'กรุณาเลือกไฟล์รูปภาพ' })
        }
        const result = await cloudinary.uploader.upload(image, {
            public_id: `${Date.now()}`,
            resource_type: 'image',
            folder: 'Ecom',
        })
        res.send(result)
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: 'Server Error' })
    }
}

exports.removeImage = async (req, res) => {
    try {
        const { public_id } = req.body
        if (!isText(public_id, 191)) {
            return res.status(400).json({ message: 'public_id is required' })
        }
        const result = await cloudinary.uploader.destroy(public_id)
        // 'not found' = รูปถูกลบไปแล้ว ถือว่าสำเร็จ
        if (result.result !== 'ok' && result.result !== 'not found') {
            return res.status(400).json({ message: 'Remove Image Failed' })
        }
        res.send('Remove Image Success!!!')
    } catch (err) {
        console.error(err)
        res.status(500).json({ message: 'Server Error' })
    }
}
