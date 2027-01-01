// UAT ฝั่ง admin (หลังร้าน)
const path = require('node:path')
const { assert, until, sees, notSees, toast, noToast, at, count, equal, button, card, fits } = require('./assert')

const cases = []
const add = (group, id, title, pre, run) => cases.push({ group, id, title, pre, run })
const SALES = 'Admin: แดชบอร์ดและคำสั่งซื้อ'
const CATALOG = 'Admin: สินค้าและหมวดหมู่'
const PROMO = 'Admin: คูปองและแบนเนอร์'
const USERS = 'Admin: ผู้ใช้งานและหน้าจอ'

const PHOTO = path.join(__dirname, '..', '..', '..', 'client', 'src', 'assets', 'logo.png')
const code = (id) => `#ORD-${String(id).padStart(5, '0')}`
const row = (page, text) => page.locator('tbody tr').filter({ hasText: text })
const dialog = (page) => page.getByRole('alertdialog')
const baht = (n) => `฿${Math.round(n).toLocaleString('en-US')}`

add(SALES, 'A01', 'เข้าสู่ระบบ admin และดูแดชบอร์ด', 'มีคำสั่งซื้อในระบบ', async (e, step) => {
    const u = await e.newUser()
    await e.order(u, await e.product({ price: 700 }), 2)
    const p = await e.open('/login')
    await step('เข้าสู่ระบบด้วยบัญชี admin', 'ไปหน้าแดชบอร์ดทันที', async () => {
        await p.locator('#email').fill(e.ADMIN.email)
        await p.locator('#password').fill(e.ADMIN.password)
        await button(p, 'เข้าสู่ระบบ').click()
        await at(p, '/admin')
    })
    await step('ดูยอดขายและจำนวนคำสั่งซื้อ 7 วัน', 'ตรงกับฐานข้อมูล (ไม่นับที่ยกเลิก)', async () => {
        const [db] = await e.db("SELECT SUM(IF(orderStatus <> 'Cancelled', cartTotal, 0)) AS total, COUNT(*) AS n, SUM(orderStatus = 'Not Process') AS pending FROM `order`")
        await sees(p, baht(db.total), { exact: true })
        await sees(p, `รอดำเนินการ ${db.pending} รายการ`)
        await sees(p, String(db.n), { exact: true })
    })
    await step('สลับช่วงเวลา 30 วัน และ 12 เดือน', 'หัวข้อและกราฟเปลี่ยนตาม', async () => {
        await button(p, '30 วัน').click()
        await sees(p, 'ยอดขาย 30 วัน')
        await button(p, '12 เดือน').click()
        await sees(p, 'ยอดขายรายเดือน')
    })
})
add(SALES, 'A02', 'ค้นหาและกรองคำสั่งซื้อ', 'มีคำสั่งซื้อของลูกค้า 2 คน', async (e, step) => {
    const [u1, u2] = [await e.newUser(), await e.newUser()]
    const product = await e.product()
    const [o1, o2] = [await e.order(u1, product), await e.order(u2, product)]
    await e.admin.put('/api/admin/order-status', { orderId: o2.id, orderStatus: 'Processing' })
    const p = await e.open('/admin/orders', { as: e.admin })
    const search = p.getByPlaceholder(/ค้นหาอีเมล/)
    await step('ค้นหาด้วยเลขคำสั่งซื้อ', 'เจอรายการเดียว พร้อมที่อยู่และสินค้า', async () => {
        await search.fill(code(o1.id))
        await count(p.locator('tbody tr'), 1, 'คำสั่งซื้อ')
        await sees(p, u1.email)
        await sees(p, '99 ถนนทดสอบ')
    })
    await step('ค้นหาด้วยอีเมล แล้วกรองสถานะ', 'เจอเมื่อสถานะตรง และขึ้นไม่พบเมื่อไม่ตรง', async () => {
        await search.fill(u2.email)
        await count(p.locator('tbody tr'), 1, 'คำสั่งซื้อ')
        await p.getByRole('button', { name: /^กำลังดำเนินการ/ }).click()
        await count(p.locator('tbody tr'), 1, 'คำสั่งซื้อ')
        await p.getByRole('button', { name: /^สำเร็จ/ }).click()
        await sees(p, 'ไม่พบคำสั่งซื้อที่ตรงกับตัวกรอง')
    })
})
add(SALES, 'A03', 'เปลี่ยนสถานะคำสั่งซื้อ', 'มีคำสั่งซื้อ "รอดำเนินการ"', async (e, step) => {
    const u = await e.newUser()
    const order = await e.order(u, await e.product())
    const p = await e.open('/admin/orders', { as: e.admin })
    await step('เปลี่ยนเป็น "กำลังดำเนินการ" แล้ว "สำเร็จ"', 'แจ้งสำเร็จ ป้ายสถานะเปลี่ยน', async () => {
        await row(p, code(order.id)).getByLabel('เปลี่ยนสถานะ').selectOption('Processing')
        await toast(p, 'กำลังดำเนินการ')
        await row(p, code(order.id)).getByLabel('เปลี่ยนสถานะ').selectOption('Completed')
        await toast(p, 'เป็น "สำเร็จ"')
        await row(p, code(order.id)).locator('span', { hasText: /^สำเร็จ$/ }).first().waitFor()
    })
    await step('ตรวจฝั่งลูกค้า', 'ได้แจ้งเตือน 2 รายการ', async () => assert.equal((await u.get('/api/user/notifications')).data.unread, 2))
})
add(SALES, 'A04', 'ยกเลิกคำสั่งซื้อและคืนเงิน', 'คำสั่งซื้อ 3 ชิ้น จากสต็อก 10', async (e, step) => {
    const product = await e.product({ quantity: 10 })
    const order = await e.order(await e.newUser(), product, 3)
    const p = await e.open('/admin/orders', { as: e.admin })
    const select = row(p, code(order.id)).getByLabel('เปลี่ยนสถานะ')
    await step('เลือก "ยกเลิก" แล้วปิดกล่องยืนยัน', 'ไม่มีอะไรเปลี่ยน', async () => {
        await select.selectOption('Cancelled')
        await dialog(p).waitFor()
        await button(p, 'เก็บคำสั่งซื้อไว้').click()
        await count(dialog(p), 0, 'กล่องยืนยัน')
        assert.equal(await select.inputValue(), 'Not Process')
        assert.equal(e.stripe.refundsFor(order.stripePayment).length, 0)
    })
    await step('เลือก "ยกเลิก" แล้วยืนยัน', 'แจ้งคืนเงินแล้ว และเปลี่ยนสถานะต่อไม่ได้', async () => {
        await select.selectOption('Cancelled')
        await button(p, 'ยืนยันยกเลิก').click()
        await toast(p, 'และคืนเงินแล้ว')
        await row(p, code(order.id)).getByText('คืนเงินแล้ว').waitFor()
        await count(select, 0, 'ตัวเลือกสถานะ')
    })
    await step('ตรวจสต็อกและ Stripe', 'สต็อกกลับเป็น 10 คืนเงิน 1 ครั้ง', async () => {
        assert.equal((await e.read(product.id)).quantity, 10)
        assert.equal(e.stripe.refundsFor(order.stripePayment).length, 1)
    })
})
add(SALES, 'A05', 'ยกเลิกแต่ Stripe คืนเงินไม่สำเร็จ', 'Stripe ตอบว่าคืนเงินไม่ได้', async (e, step) => {
    const product = await e.product({ quantity: 10 })
    const order = await e.order(await e.newUser(), product)
    e.stripe.intents.get(order.stripePayment).latest_charge = null
    const p = await e.open('/admin/orders', { as: e.admin })
    p.expects5xx = true // ตั้งใจให้ server ตอบ 502
    await step('ยืนยันยกเลิก', 'แจ้งว่าคืนเงินไม่สำเร็จ คำสั่งซื้อและสต็อกคงเดิม', async () => {
        await row(p, code(order.id)).getByLabel('เปลี่ยนสถานะ').selectOption('Cancelled')
        await button(p, 'ยืนยันยกเลิก').click()
        await toast(p, 'คืนเงินไม่สำเร็จ')
        assert.equal((await e.db('SELECT orderStatus FROM `order` WHERE id = ?', [order.id]))[0].orderStatus, 'Not Process')
        assert.equal((await e.read(product.id)).quantity, 9)
    })
})

add(CATALOG, 'A10', 'เพิ่มสินค้าพร้อมรูป', 'มีหมวดหมู่ "ทั่วไป"', async (e, step) => {
    await e.category('ทั่วไป')
    const title = e.uniq('สินค้าใหม่จากฟอร์ม ')
    const p = await e.open('/admin/product', { as: e.admin })
    await step('เปิดฟอร์ม แล้วกดเพิ่มทั้งที่ยังว่าง', 'ไม่บันทึก และชี้ช่องที่ต้องกรอก', async () => {
        await button(p, 'เพิ่มสินค้า').click()
        await p.locator('form').getByRole('button', { name: 'เพิ่มสินค้า' }).click()
        assert.ok(await p.locator('#title').evaluate((el) => !el.validity.valid))
    })
    await step('กรอกราคาติดลบ และจำนวนเป็นทศนิยม', 'ไม่ยอมให้บันทึก', async () => {
        await p.locator('#title').fill(title)
        await p.locator('#description').fill('รายละเอียด')
        await p.locator('#price').fill('-5')
        await p.locator('#quantity').fill('1.5')
        assert.deepEqual(await p.evaluate(() => ['price', 'quantity'].map((id) => document.getElementById(id).validity.valid)), [false, false])
    })
    await step('แก้เป็นค่าถูกต้องและอัปโหลดรูป', 'เห็นรูปตัวอย่าง และแจ้งอัปโหลดเรียบร้อย', async () => {
        await p.locator('#price').fill('2590')
        await p.locator('#quantity').fill('15')
        await p.locator('#categoryId').selectOption({ label: 'ทั่วไป' })
        await p.locator('form input[type=file]').setInputFiles(PHOTO)
        await toast(p, 'อัปโหลดรูปภาพเรียบร้อย')
        await count(p.locator('form img'), 1, 'รูปตัวอย่าง')
    })
    await step('กดเพิ่มสินค้า', 'แจ้งสำเร็จ และสินค้าอยู่ในตาราง', async () => {
        await p.locator('form').getByRole('button', { name: 'เพิ่มสินค้า' }).click()
        await toast(p, 'เพิ่มสินค้าเรียบร้อย')
        await row(p, title).waitFor()
    })
    await step('เปิดหน้าร้าน', 'ลูกค้าเห็นสินค้าพร้อมราคา ฿2,590', async () => {
        const q = await e.open(`/shop?q=${encodeURIComponent(title)}`)
        await card(q, title).getByText('฿2,590').waitFor()
        await card(q, title).locator('.pc-item img').waitFor()
    })
})
add(CATALOG, 'A11', 'อัปโหลดรูปไม่สำเร็จ', 'เปิดฟอร์มเพิ่มสินค้าอยู่', async (e, step) => {
    const p = await e.open('/admin/product', { as: e.admin })
    await button(p, 'เพิ่มสินค้า').click()
    await step('เลือกไฟล์ที่ไม่ใช่รูป', 'แจ้งว่าไม่ใช่รูปภาพ ไม่อัปโหลด', async () => {
        await p.locator('form input[type=file]').setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('x') })
        await toast(p, 'note.txt ไม่ใช่รูปภาพ')
    })
    await step('ระบบรูปขัดข้องระหว่างอัปโหลด', 'แจ้งไม่สำเร็จ และไม่ขึ้นข้อความว่าเรียบร้อย', async () => {
        await p.route('**/api/images', (r) => r.abort())
        await p.locator('form input[type=file]').setInputFiles(PHOTO)
        await toast(p, 'อัปโหลด logo.png ไม่สำเร็จ')
        await p.waitForTimeout(300)
        await noToast(p, 'อัปโหลดรูปภาพเรียบร้อย')
    })
})
add(CATALOG, 'A12', 'แก้ไขสินค้า', 'สินค้า 1,000 บาท เหลือ 20', async (e, step) => {
    const product = await e.product()
    const p = await e.open('/admin/product', { as: e.admin })
    await step('กดแก้ไข เปลี่ยนราคาและสต็อก แล้วบันทึก', 'กลับหน้ารายการและเห็นค่าใหม่', async () => {
        await row(p, product.title).getByLabel('แก้ไข').click()
        await equal(() => p.locator('#price').inputValue(), '1000', 'ราคาเดิม')
        await p.locator('#price').fill('1750')
        await p.locator('#quantity').fill('4')
        await button(p, 'บันทึกการแก้ไข').click()
        await at(p, '/admin/product')
        await row(p, product.title).getByText('฿1,750').waitFor()
    })
    await step('ดูหน้าร้าน', 'ราคาใหม่ และมีป้าย "เหลือ 4 ชิ้น"', async () => {
        const q = await e.open(`/shop?q=${encodeURIComponent(product.title)}`)
        await card(q, product.title).getByText('เหลือ 4 ชิ้น').waitFor()
        await card(q, product.title).getByText('฿1,750').waitFor()
    })
})
add(CATALOG, 'A18', 'มีคนซื้อระหว่างที่เปิดฟอร์มแก้ไขค้างไว้', 'สินค้าเหลือ 20 ชิ้น admin เปิดฟอร์มแก้ไขอยู่', async (e, step) => {
    const product = await e.product({ quantity: 20 })
    const edit = async () => {
        const p = await e.open(`/admin/product/${product.id}`, { as: e.admin })
        await p.locator('#quantity').waitFor()
        return p
    }
    await step('ลูกค้าซื้อไป 3 ชิ้น แล้ว admin แก้เฉพาะราคาและบันทึก', 'ราคาเปลี่ยน สต็อกเป็น 17 ไม่กลับไปเป็น 20', async () => {
        const p = await edit()
        await e.order(await e.newUser(), product, 3)
        await p.locator('#price').fill('1100')
        await button(p, 'บันทึกการแก้ไข').click()
        await at(p, '/admin/product')
        const now = await e.read(product.id)
        assert.deepEqual([now.price, now.quantity], [1100, 17])
    })
    await step('ลูกค้าซื้ออีก 2 ชิ้น ระหว่างที่ admin แก้จำนวนเป็น 30', 'เตือนว่าสต็อกเปลี่ยนจาก 17 เป็น 15 ยังไม่บันทึก และค่าที่กรอกไม่หาย', async () => {
        const p = await edit()
        await e.order(await e.newUser(), product, 2)
        await p.locator('#quantity').fill('30')
        await button(p, 'บันทึกการแก้ไข').click()
        await toast(p, 'สต็อกเปลี่ยนจาก 17 เป็น 15')
        assert.equal((await e.read(product.id)).quantity, 15)
        assert.equal(await p.locator('#quantity').inputValue(), '30')
        await button(p, 'บันทึกการแก้ไข').click()
        await at(p, '/admin/product')
        assert.equal((await e.read(product.id)).quantity, 30)
    })
})
add(CATALOG, 'A13', 'ลบรูปแล้วเปลี่ยนใจ', 'สินค้ามี 2 รูป', async (e, step) => {
    const product = await e.product({ images: 2 })
    const ids = (await e.db('SELECT public_id FROM image WHERE productId = ? ORDER BY id', [product.id])).map((i) => i.public_id)
    const p = await e.open(`/admin/product/${product.id}`, { as: e.admin })
    const remove = async () => {
        await count(p.locator('form img'), 2, 'รูป')
        await p.getByLabel('ลบรูป').first().click({ force: true })
        await count(p.locator('form img'), 1, 'รูป')
    }
    await step('กดลบรูปแรก แล้วกดยกเลิก', 'รูปไม่ถูกลบจากระบบจริง สินค้ายังมี 2 รูปที่เปิดได้', async () => {
        await remove()
        await button(p, 'ยกเลิก').click()
        await at(p, '/admin/product')
        assert.equal((await e.db('SELECT id FROM image WHERE productId = ?', [product.id])).length, 2)
        assert.ok(!e.cloud.destroyed.includes(ids[0]), 'ไฟล์รูปถูกลบจาก Cloudinary ทั้งที่กดยกเลิก')
    })
    await step('ลบรูปแรกแล้วบันทึก', 'สินค้าเหลือ 1 รูป และไฟล์เก่าถูกลบจาก Cloudinary', async () => {
        await p.goto(`${e.web}/admin/product/${product.id}`)
        await remove()
        await button(p, 'บันทึกการแก้ไข').click()
        await at(p, '/admin/product')
        assert.equal((await e.db('SELECT id FROM image WHERE productId = ?', [product.id])).length, 1)
        await until(async () => e.cloud.destroyed.includes(ids[0]), Boolean, 'ไฟล์เก่าต้องถูกลบ')
    })
})
add(CATALOG, 'A14', 'ลบสินค้า', 'สินค้า ก. ยังไม่เคยขาย และ ข. มีในคำสั่งซื้อแล้ว', async (e, step) => {
    const [a, b] = [await e.product(), await e.product()]
    await e.order(await e.newUser(), b)
    const p = await e.open('/admin/product', { as: e.admin })
    await step('กดลบ ก. แล้วกดยกเลิก', 'สินค้ายังอยู่', async () => {
        await row(p, a.title).getByLabel('ลบ').click()
        await button(dialog(p), 'ยกเลิก').click()
        await count(dialog(p), 0, 'กล่องยืนยัน')
        assert.ok(await e.read(a.id))
    })
    await step('กดลบ ก. แล้วยืนยัน', 'สินค้าหายไปจากตารางและหน้าร้าน', async () => {
        await row(p, a.title).getByLabel('ลบ').click()
        await button(dialog(p), 'ลบ').click()
        await toast(p, 'ลบสินค้าเรียบร้อย')
        await count(row(p, a.title), 0, 'แถว ก.')
    })
    await step('ลบ ข. ที่เคยขายแล้ว', 'ลบไม่ได้ และบอกเหตุผลว่ามีอยู่ในคำสั่งซื้อ', async () => {
        await row(p, b.title).getByLabel('ลบ').click()
        await button(dialog(p), 'ลบ').click()
        await toast(p, 'มีอยู่ในคำสั่งซื้อแล้ว')
        assert.ok(await e.read(b.id))
    })
})
add(CATALOG, 'A15', 'สินค้าใกล้หมด', 'สินค้าเหลือ 2 ชิ้น เกณฑ์เตือน 5', async (e, step) => {
    const low = await e.product({ quantity: 2 })
    const plenty = await e.product({ quantity: 50 })
    const p = await e.open('/admin/product', { as: e.admin })
    await step('กดกระดิ่ง แล้วกด "ดูทั้งหมด"', 'ตารางกรองเฉพาะสินค้าใกล้หมด', async () => {
        await p.getByRole('button', { name: /^การแจ้งเตือน \d+ รายการ$/ }).click()
        await sees(p, 'สินค้าใกล้หมด (')
        await button(p, 'ดูทั้งหมด').click()
        await at(p, '/admin/product?stock=low')
        await p.keyboard.press('Escape')
        await row(p, low.title).waitFor()
        await count(row(p, plenty.title), 0, 'สินค้าที่มีของพอ')
    })
    await step('ค้นหาชื่อสินค้าในตาราง', 'เหลือเฉพาะที่ตรง', async () => {
        await p.getByPlaceholder(/ค้นหาชื่อ/).fill(low.title)
        await count(p.locator('tbody tr'), 1, 'สินค้า')
    })
})
add(CATALOG, 'A16', 'จัดการหมวดหมู่', 'เข้าหน้าหมวดหมู่', async (e, step) => {
    const name = e.uniq('หมวดทดสอบ')
    const p = await e.open('/admin/category', { as: e.admin })
    await step('กดเพิ่มโดยไม่กรอกชื่อ', 'เตือนให้กรอกชื่อ', async () => {
        await button(p, 'เพิ่ม').click()
        await toast(p, 'กรุณากรอกชื่อหมวดหมู่')
    })
    await step('เพิ่มหมวดหมู่ใหม่', 'อยู่ในรายการ และลูกค้าเห็นในหน้าร้านค้า', async () => {
        await p.getByPlaceholder('ชื่อหมวดหมู่ใหม่').fill(name)
        await button(p, 'เพิ่ม').click()
        await toast(p, `เพิ่มหมวดหมู่ ${name}`)
        const q = await e.open('/shop')
        await button(q, name).waitFor()
    })
    await step('ลบหมวดหมู่', 'ถามยืนยันก่อน แล้วหายไปจากรายการ', async () => {
        await p.locator('li', { hasText: name }).getByRole('button').click()
        await dialog(p).getByText(`ลบหมวดหมู่ "${name}"?`).waitFor()
        await button(dialog(p), 'ลบ').click()
        await toast(p, `ลบ ${name}`)
        await count(p.locator('li', { hasText: name }), 0, name)
    })
})
add(CATALOG, 'A17', 'ร้านมีสินค้ามากกว่า 100 รายการ', 'เพิ่มสินค้าจนเกิน 100 รายการ', async (e, step) => {
    const oldest = await e.product({ title: 'สินค้าเก่าที่สุดในร้าน' })
    await e.db('UPDATE product SET createdAt = "2020-01-01" WHERE id = ?', [oldest.id])
    await e.db('INSERT INTO product (title, description, price, quantity, createdAt, updatedAt) VALUES ?', [Array.from({ length: 110 }, (_, i) => [`สินค้าจำนวนมาก ${i}`, 'd', 100, 50, new Date(), new Date()])])
    const total = (await e.db('SELECT COUNT(*) AS n FROM product'))[0].n
    await step('admin เปิดหน้าสินค้า', `จำนวนรวมถูกต้อง และเจอสินค้าเก่าที่สุด`, async () => {
        const p = await e.open('/admin/product', { as: e.admin })
        await sees(p, `ทั้งหมด ${total} รายการ`)
        await row(p, oldest.title).waitFor()
    })
    await step('ลูกค้าเปิดหน้าร้านค้าโดยไม่กรอง', 'เห็นจำนวนสินค้าครบ', async () => {
        const p = await e.open('/shop')
        await sees(p, `${total} รายการ`, { exact: true })
    })
    await e.db('DELETE FROM product WHERE title LIKE "สินค้าจำนวนมาก %"')
})

add(PROMO, 'A20', 'สร้างและจัดการคูปอง', 'เข้าหน้าคูปองส่วนลด', async (e, step) => {
    const name = e.uniq('UATNEW')
    const p = await e.open('/admin/coupons', { as: e.admin })
    const ticket = p.locator('.surface').filter({ has: p.getByTitle('คัดลอกโค้ด').filter({ hasText: name }) })
    const fill = async () => {
        await button(p, 'สร้างคูปอง').click()
        await p.locator('#c-code').fill(name.toLowerCase())
        await p.locator('#c-value').fill('15')
    }
    await step('กรอกส่วนลด 150%', 'ไม่ยอมให้บันทึก', async () => {
        await fill()
        await p.locator('#c-value').fill('150')
        assert.ok(await p.locator('#c-value').evaluate((el) => !el.validity.valid))
    })
    await step('ตั้ง 15% หมดอายุใน 7 วัน แล้วสร้าง', 'คูปองขึ้นเป็น "ใช้งานได้" และโค้ดเป็นตัวพิมพ์ใหญ่', async () => {
        await p.locator('#c-value').fill('15')
        await p.locator('#c-end').click()
        await button(p, '+7 วัน').click()
        await button(p, 'เสร็จ').click()
        await p.locator('form').getByRole('button', { name: 'สร้างคูปอง' }).click()
        await toast(p, `สร้างคูปอง ${name} แล้ว`)
        await ticket.getByText('ใช้งานได้').waitFor()
        const [c] = await e.db('SELECT * FROM coupon WHERE code = ?', [name])
        const days = (c.expiresAt - Date.now()) / 86400000
        assert.ok(days > 6 && days < 8.1, `หมดอายุใน ${days} วัน`)
    })
    await step('สร้างโค้ดซ้ำ', 'แจ้งว่าโค้ดซ้ำ', async () => {
        await fill()
        await p.locator('form').getByRole('button', { name: 'สร้างคูปอง' }).click()
        await p.locator('.Toastify__toast--error').first().waitFor()
        await p.locator('form').getByRole('button', { name: 'ยกเลิก' }).click()
        assert.equal((await e.db('SELECT id FROM coupon WHERE code = ?', [name])).length, 1)
    })
    await step('แก้เป็น 20%', 'ตั๋วแสดง 20%', async () => {
        await ticket.getByTitle('แก้ไข').click()
        await p.locator('#c-value').fill('20')
        await button(p, 'บันทึก').click()
        await ticket.getByText('20%', { exact: true }).waitFor()
    })
    await step('ปิดใช้งาน', 'ลูกค้าไม่เห็นในหน้าเก็บคูปอง', async () => {
        await ticket.getByTitle('ปิดใช้งาน').click()
        await ticket.getByText('ปิดใช้งาน', { exact: true }).waitFor()
        const q = await e.open('/coupons')
        await sees(q, 'เก็บคูปองส่วนลด')
        await q.waitForLoadState('networkidle')
        await notSees(q, name)
    })
    await step('ลบคูปอง', 'ถามยืนยันก่อน แล้วหายไป', async () => {
        await ticket.getByTitle('ลบ').click()
        await button(dialog(p), 'ลบ').click()
        await toast(p, 'ลบคูปองแล้ว')
        await count(ticket, 0, 'คูปอง')
    })
})
add(PROMO, 'A21', 'แบนเนอร์หน้าแรก', 'เข้าหน้าแบนเนอร์', async (e, step) => {
    const product = await e.product({ price: 4321 })
    const title = e.uniq('แบนเนอร์ทดสอบ ')
    const p = await e.open('/admin/banners', { as: e.admin })
    const tile = p.locator('.surface').filter({ hasText: title })
    await step('กดเพิ่มโดยไม่มีรูป', 'เตือนให้อัปโหลดรูป', async () => {
        await button(p, 'เพิ่มแบนเนอร์').click()
        await p.locator('#b-title').fill(title)
        await p.locator('form').getByRole('button', { name: 'เพิ่มแบนเนอร์' }).click()
        await toast(p, 'กรุณาอัปโหลดรูปแบนเนอร์')
    })
    await step('อัปโหลดรูป เลือกสินค้า แล้วบันทึก', 'แบนเนอร์ขึ้นสถานะ "แสดงอยู่"', async () => {
        await p.getByLabel('เลือกรูปแบนเนอร์').setInputFiles(PHOTO)
        await p.locator('#b-product').selectOption(String(product.id))
        await p.getByText('เปลี่ยนรูป').waitFor()
        await p.locator('form').getByRole('button', { name: 'เพิ่มแบนเนอร์' }).click()
        await tile.getByText('แสดงอยู่').waitFor()
    })
    await step('เปิดหน้าแรก แล้วกดดูสินค้า', 'เห็นแบนเนอร์ และไปหน้าสินค้าที่เลือก', async () => {
        const q = await e.open('/')
        await q.getByRole('heading', { name: title }).waitFor()
        await q.getByRole('link', { name: 'ดูสินค้านี้' }).click()
        await at(q, `/product/${product.id}`)
    })
    await step('ซ่อนแบนเนอร์', 'หน้าแรกไม่แสดงแล้ว', async () => {
        await tile.getByTitle('ซ่อน').click()
        await toast(p, 'ซ่อนจากหน้าแรกแล้ว')
        const q = await e.open('/')
        await q.locator('.bt-main h1').waitFor()
        await notSees(q, title)
    })
    await step('ลบแบนเนอร์', 'ถามยืนยันก่อน แล้วรูปถูกลบจาก Cloudinary ด้วย', async () => {
        const before = e.cloud.destroyed.length
        await tile.getByTitle('ลบ').click()
        await button(dialog(p), 'ลบ').click()
        await toast(p, 'ลบแบนเนอร์แล้ว')
        await until(async () => e.cloud.destroyed.length, (n) => n > before, 'รูปต้องถูกลบ')
    })
})

add(USERS, 'A30', 'จัดการผู้ใช้งาน', 'มีลูกค้า 1 คน', async (e, step) => {
    const u = await e.newUser()
    const p = await e.open('/admin/manage', { as: e.admin })
    await step('ดูแถวของตัวเอง', 'เปลี่ยนสิทธิ์หรือระงับตัวเองไม่ได้', async () => {
        await row(p, e.ADMIN.email).waitFor()
        assert.ok(await row(p, e.ADMIN.email).getByRole('button').isDisabled())
        assert.ok(await row(p, e.ADMIN.email).getByRole('combobox').isDisabled())
    })
    await step('ค้นหาอีเมลแล้วกดระงับบัญชี', 'สถานะเป็น "ระงับ" และลูกค้าเข้าสู่ระบบไม่ได้', async () => {
        await p.getByPlaceholder('ค้นหาอีเมล...').fill(u.email)
        await count(p.locator('tbody tr'), 1, 'ผู้ใช้')
        await button(row(p, u.email), 'ระงับบัญชี').click()
        await button(row(p, u.email), 'เปิดใช้งาน').waitFor()
        assert.equal((await u.post('/api/login', { email: u.email, password: e.PASSWORD })).status, 403)
    })
    await step('เปิดใช้งานคืน แล้วตั้งเป็น admin', 'ผู้ใช้เข้าหลังร้านได้', async () => {
        await button(row(p, u.email), 'เปิดใช้งาน').click()
        await button(row(p, u.email), 'ระงับบัญชี').waitFor()
        await row(p, u.email).getByRole('combobox').selectOption('admin')
        await toast(p, 'อัปเดตสิทธิ์เรียบร้อย')
        await u.login(u.email, e.PASSWORD)
        assert.equal((await u.get('/api/admin/orders')).status, 200)
        await row(p, u.email).getByRole('combobox').selectOption('user')
    })
    await step('บันทึกไม่สำเร็จเพราะเน็ตหลุด', 'แจ้งข้อผิดพลาด ไม่เงียบหาย', async () => {
        await p.route('**/api/change-status', (r) => r.abort())
        await button(row(p, u.email), 'ระงับบัญชี').click()
        await p.locator('.Toastify__toast--error').first().waitFor()
    })
})
add(USERS, 'A31', 'ใช้หลังร้านบนมือถือ (จอกว้าง 375)', 'เข้าสู่ระบบ admin', async (e, step) => {
    const product = await e.product()
    await e.order(await e.newUser(), product)
    const p = await e.open('/admin', { as: e.admin, mobile: true })
    await step('เปิดทุกหน้าหลังร้าน', 'ไม่มีหน้าไหนล้นจอแนวนอน', async () => {
        for (const url of ['/admin', '/admin/orders', '/admin/coupons', '/admin/product', `/admin/product/${product.id}`, '/admin/category', '/admin/banners', '/admin/manage']) {
            await p.goto(e.web + url, { waitUntil: 'networkidle' })
            await fits(p, url)
        }
    })
    await step('กดปุ่มเมนูแล้วเลือกคำสั่งซื้อ', 'เมนูเปิด กดแล้วไปหน้านั้นและเมนูปิดเอง', async () => {
        await button(p, 'เปิดเมนู').click()
        await p.locator('aside').getByRole('link', { name: /คำสั่งซื้อ/ }).click()
        await at(p, '/admin/orders')
        await until(() => p.locator('aside').evaluate((el) => el.getBoundingClientRect().right), (x) => x <= 1, 'เมนูต้องปิด')
    })
})
add(USERS, 'A32', 'ออกจากระบบ admin', 'เข้าสู่ระบบ admin', async (e, step) => {
    const other = { ...e.admin, user: e.admin.user, cookie: e.admin.cookie }
    const p = await e.open('/admin', { as: other })
    await step('กดออกจากระบบ แล้วเปิดหลังร้านอีกครั้ง', 'ต้องเข้าสู่ระบบใหม่', async () => {
        await button(p, 'ออกจากระบบ').click()
        await at(p, '/login')
        await p.goto(`${e.web}/admin`)
        await at(p, '/login')
    })
})

module.exports = cases
