// UAT ฝั่งลูกค้า
const { assert, sees, notSees, toast, at, count, equal, button, card, fits } = require('./assert')

const cases = []
const add = (group, id, title, pre, run) => cases.push({ group, id, title, pre, run })
const AUTH = 'ลูกค้า: สมาชิก'
const SHOP = 'ลูกค้า: ค้นหาและดูสินค้า'
const CART = 'ลูกค้า: ตะกร้า'
const PAY = 'ลูกค้า: ชำระเงิน'
const ORDER = 'ลูกค้า: คำสั่งซื้อและแจ้งเตือน'
const MORE = 'ลูกค้า: รายการโปรด คูปอง และมือถือ'

const login = async (page, email, password) => {
    await page.getByRole('heading', { name: 'ยินดีต้อนรับกลับมา' }).waitFor() // สลับมาจากหน้าสมัคร: รอแอนิเมชันจบ
    await page.locator('#email').fill(email)
    await page.locator('#password').fill(password)
    await button(page, 'เข้าสู่ระบบ').click()
}
// ตะกร้า -> ที่อยู่ -> หน้าจ่ายเงิน
const toPayment = async (page) => {
    await button(page, 'ดำเนินการสั่งซื้อ').click()
    await at(page, '/checkout')
    await page.getByPlaceholder(/บ้านเลขที่/).fill('12 ถนนสุขุมวิท กรุงเทพฯ 10110')
    await button(page, 'บันทึกที่อยู่').click()
    await sees(page, 'บันทึกแล้ว')
    await button(page, 'ไปหน้าชำระเงิน').click()
    await at(page, '/user/payment')
    await page.getByLabel('เลขบัตร').waitFor()
}
const pay = async (page, number = '4242424242424242') => {
    await page.getByLabel('เลขบัตร').fill(number)
    await button(page, 'ชำระเงิน').click()
}
const inCart = (product, n = 1) => ({ ...product, images: [], count: n })

// ---------- สมาชิก ----------
add(AUTH, 'C01', 'สมัครสมาชิกด้วยข้อมูลผิด', 'ยังไม่ได้เข้าสู่ระบบ', async (e, step) => {
    const p = await e.open('/register')
    await step('กรอกอีเมล "abc" แล้วกดสมัคร', 'ไม่ส่งข้อมูล และบอกว่าอีเมลผิดรูปแบบ', async () => {
        await p.locator('#email').fill('abc')
        await button(p, 'สมัครสมาชิก').click()
        assert.ok(await p.locator('#email').evaluate((el) => !el.validity.valid))
        await at(p, '/register')
    })
    await step('กรอกรหัสผ่าน 5 ตัว', 'ขึ้น "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร"', async () => {
        await p.locator('#email').fill('new@ithub.test')
        await p.locator('#password').fill('12345')
        await p.locator('#confirmPassword').fill('12345')
        await button(p, 'สมัครสมาชิก').click()
        await sees(p, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร')
    })
    await step('ยืนยันรหัสผ่านไม่ตรงกัน', 'ขึ้น "รหัสผ่านไม่ตรงกัน"', async () => {
        await p.locator('#password').fill(e.PASSWORD)
        await p.locator('#confirmPassword').fill('อื่น ๆ 12345')
        await button(p, 'สมัครสมาชิก').click()
        await sees(p, 'รหัสผ่านไม่ตรงกัน')
    })
    await step('ดูเช็กลิสต์ใต้ช่องรหัสผ่าน', 'รหัสที่ยาวและเดายากผ่านทั้ง 2 ข้อ', () => count(p.getByText('ผ่านแล้ว', { exact: true }), 2, 'ข้อที่ผ่าน'))
    await step('ตรวจฐานข้อมูล', 'ไม่มีบัญชีใหม่ถูกสร้าง', async () => assert.equal((await e.db("SELECT id FROM user WHERE email = 'new@ithub.test'")).length, 0))
})
add(AUTH, 'C02', 'สมัครสมาชิกแล้วเข้าสู่ระบบ', 'อีเมลยังไม่เคยใช้', async (e, step) => {
    const p = await e.open('/register')
    const email = `${e.uniq('signup')}@ithub.test`
    const fill = async () => {
        await p.locator('#email').fill(email)
        await p.locator('#password').fill(e.PASSWORD)
        await p.locator('#confirmPassword').fill(e.PASSWORD)
        await button(p, 'สมัครสมาชิก').click()
    }
    await step('กรอกข้อมูลถูกต้องแล้วกดสมัคร', 'แจ้งสำเร็จและไปหน้าเข้าสู่ระบบ', async () => {
        await fill()
        await toast(p, 'สมัครสมาชิกสำเร็จ')
        await at(p, '/login')
    })
    await step('เข้าสู่ระบบด้วยบัญชีใหม่', 'ไปหน้าแรก และเห็นเมนู "คำสั่งซื้อ"', async () => {
        await login(p, email, e.PASSWORD)
        await at(p, '/')
        await sees(p, 'คำสั่งซื้อ', { exact: true })
    })
    await step('สมัครซ้ำด้วยอีเมลเดิม', 'แจ้งว่าอีเมลถูกใช้แล้ว ไม่สร้างบัญชีซ้ำ', async () => {
        await p.goto(`${e.web}/register`)
        await fill()
        await p.locator('.Toastify__toast--error').first().waitFor()
        await at(p, '/register')
        assert.equal((await e.db('SELECT id FROM user WHERE email = ?', [email])).length, 1)
    })
})
add(AUTH, 'C03', 'เข้าสู่ระบบด้วยรหัสผ่านผิด', 'มีบัญชีอยู่แล้ว', async (e, step) => {
    const u = await e.newUser()
    const p = await e.open('/login')
    await step('กรอกรหัสผ่านผิด', 'แจ้ง "อีเมลหรือรหัสผ่านไม่ถูกต้อง" และอยู่หน้าเดิม', async () => {
        await login(p, u.email, 'wrong-password')
        await toast(p, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง')
        await at(p, '/login')
    })
    await step('กดปุ่มดูรหัสผ่าน', 'เห็นรหัสที่พิมพ์ กดอีกครั้งซ่อนกลับ', async () => {
        await button(p, 'ดูรหัสผ่าน').click()
        assert.equal(await p.locator('#password').getAttribute('type'), 'text')
        await button(p, 'ซ่อนรหัสผ่าน').click()
        assert.equal(await p.locator('#password').getAttribute('type'), 'password')
    })
    await step('กรอกรหัสที่ถูก', 'เข้าสู่ระบบได้', async () => {
        await login(p, u.email, e.PASSWORD)
        await at(p, '/')
    })
})
add(AUTH, 'C04', 'เปิดหน้าที่ต้องเข้าสู่ระบบก่อน', 'ยังไม่ได้เข้าสู่ระบบ', async (e, step) => {
    const u = await e.newUser()
    const p = await e.open('/user/history')
    await step('เปิดหน้าประวัติการสั่งซื้อ', 'ถูกพาไปหน้าเข้าสู่ระบบ', () => at(p, '/login'))
    await step('เข้าสู่ระบบ', 'กลับมาหน้าประวัติการสั่งซื้อที่ตั้งใจเปิด', async () => {
        await login(p, u.email, e.PASSWORD)
        await at(p, '/user/history')
        await sees(p, 'ยังไม่มีคำสั่งซื้อ')
    })
})
add(AUTH, 'C05', 'ลูกค้าเปิดหน้าหลังร้าน', 'เข้าสู่ระบบเป็นลูกค้า', async (e, step) => {
    const p = await e.open('/admin/orders', { as: await e.newUser() })
    await step('เปิด /admin/orders', 'ขึ้น "ไม่มีสิทธิ์เข้าถึงหน้านี้" ไม่เห็นข้อมูลร้าน', async () => {
        await sees(p, 'ไม่มีสิทธิ์เข้าถึงหน้านี้')
        await notSees(p, 'จัดการและติดตามสถานะคำสั่งซื้อทั้งหมด')
    })
    await step('รอ 3 วินาที', 'กลับหน้าแรกเอง', () => at(p, '/'))
})
add(AUTH, 'C06', 'ออกจากระบบ', 'เข้าสู่ระบบแล้ว และมีของในตะกร้า', async (e, step) => {
    const product = await e.product()
    const p = await e.open('/', { as: await e.newUser(), carts: [inCart(product)] })
    await step('เปิดเมนูโปรไฟล์แล้วกดออกจากระบบ', 'กลับหน้าแรก เห็นปุ่มเข้าสู่ระบบ และตะกร้าว่าง', async () => {
        await p.locator('header button').last().click()
        await p.getByRole('menuitem', { name: 'ออกจากระบบ' }).click()
        await sees(p, 'เข้าสู่ระบบ', { exact: true })
        await p.goto(`${e.web}/cart`)
        await sees(p, 'ตะกร้าของคุณยังว่างอยู่')
    })
    await step('เปิดหน้าประวัติการสั่งซื้อ', 'ต้องเข้าสู่ระบบใหม่', async () => {
        await p.goto(`${e.web}/user/history`)
        await at(p, '/login')
    })
})
add(AUTH, 'C07', 'บัญชีถูกระงับระหว่างใช้งาน', 'เข้าสู่ระบบค้างไว้', async (e, step) => {
    const u = await e.newUser()
    const p = await e.open('/', { as: u })
    await step('admin ระงับบัญชี แล้วลูกค้าเปิดหน้าประวัติ', 'ใช้งานต่อไม่ได้', async () => {
        await e.admin.post('/api/change-status', { id: u.user.id, enabled: false })
        await p.goto(`${e.web}/user/history`)
        await notSees(p, 'ประวัติการสั่งซื้อ')
    })
    await step('เข้าสู่ระบบใหม่', 'แจ้งว่าบัญชีถูกระงับ', async () => {
        const q = await e.open('/login')
        await login(q, u.email, e.PASSWORD)
        await toast(q, 'ถูกระงับ')
    })
})

// ---------- ดูสินค้า ----------
add(SHOP, 'C10', 'เปิดหน้าแรก', 'มีสินค้าในร้าน', async (e, step) => {
    await e.product({ category: 'เมาส์' })
    const p = await e.open('/')
    await step('เปิดหน้าแรก', 'เห็นกล่องแนะนำ หมวดหมู่ สินค้ายอดนิยม และสินค้าใหม่', async () => {
        for (const t of ['จัดส่งฟรี', 'เลือกตามหมวดหมู่', 'สินค้ายอดนิยม', 'สินค้าใหม่']) await sees(p, t)
    })
    await step('กดหมวดหมู่ "เมาส์"', 'ไปหน้าร้านค้าที่กรองหมวดนั้นไว้', async () => {
        await p.locator('.bt-cat', { hasText: 'เมาส์' }).click()
        await at(p, /^\/shop\?category=\d+$/)
    })
    await step('เปิดหน้าเกี่ยวกับเรา และหน้าที่ไม่มีอยู่', 'เปิดได้ และหน้าที่ไม่มีขึ้น 404 พร้อมลิงก์กลับ', async () => {
        await p.goto(`${e.web}/about`)
        await sees(p, 'เกี่ยวกับ IT Hub')
        await p.goto(`${e.web}/no-such-page`)
        await sees(p, 'ไม่พบหน้าที่คุณต้องการ')
        await p.getByRole('link', { name: 'กลับหน้าแรก' }).click()
        await at(p, '/')
    })
})
add(SHOP, 'C11', 'ค้นหาสินค้า', 'มีสินค้าชื่อ "คีย์บอร์ดไร้สาย UAT"', async (e, step) => {
    const a = await e.product({ title: 'คีย์บอร์ดไร้สาย UAT' })
    const b = await e.product()
    const p = await e.open('/')
    const search = async (text) => {
        await p.getByPlaceholder('ค้นหาสินค้า...').first().fill(text)
        await p.keyboard.press('Enter')
    }
    await step('ค้นหา "ไร้สาย UAT"', 'เจอเฉพาะสินค้าที่ตรง', async () => {
        await search('ไร้สาย UAT')
        await sees(p, 'ผลการค้นหา “ไร้สาย UAT”')
        await count(p.locator('.pc'), 1, 'สินค้า')
        await count(card(p, a.title), 1, a.title)
    })
    await step('ค้นหาคำที่ไม่มี และเครื่องหมาย %', 'ขึ้น "ไม่พบสินค้าที่ตรงกับตัวกรอง" ไม่ใช่สินค้าทั้งร้าน', async () => {
        await search('ไม่มีสินค้านี้แน่นอน')
        await sees(p, 'ไม่พบสินค้าที่ตรงกับตัวกรอง')
        await search('%')
        await sees(p, 'ผลการค้นหา “%”')
        await sees(p, 'ไม่พบสินค้าที่ตรงกับตัวกรอง')
    })
    await step('กดล้างตัวกรองทั้งหมด', 'เห็นสินค้าทั้งหมดอีกครั้ง', async () => {
        await button(p, 'ล้างตัวกรองทั้งหมด').click()
        await card(p, b.title).waitFor()
    })
})
add(SHOP, 'C12', 'กรองตามหมวดหมู่', 'มีสินค้าอย่างน้อย 2 หมวด', async (e, step) => {
    const a = await e.product({ category: 'หมวด-ก' })
    const b = await e.product({ category: 'หมวด-ข' })
    const p = await e.open('/shop')
    await step('กดหมวด-ก', 'เห็นเฉพาะสินค้าในหมวด-ก', async () => {
        await button(p, 'หมวด-ก').click()
        await card(p, a.title).waitFor()
        await count(card(p, b.title), 0, b.title)
    })
    await step('กดหมวด-ข เพิ่ม', 'เห็นสินค้าทั้งสองหมวด', async () => {
        await button(p, 'หมวด-ข').click()
        await card(p, b.title).waitFor()
        await card(p, a.title).waitFor()
    })
    await step('เปิดลิงก์เดิมในหน้าต่างใหม่', 'ตัวกรองติดมากับลิงก์', async () => {
        const q = await e.open(new URL(p.url()).pathname + new URL(p.url()).search)
        await count(q.locator('.pc'), 2, 'สินค้า')
    })
})
add(SHOP, 'C13', 'กรองตามช่วงราคา', 'มีสินค้าราคา 500, 60,000 และ 150,000 บาท', async (e, step) => {
    const cat = await e.category('หมวดราคา')
    const cheap = await e.product({ price: 500, category: 'หมวดราคา' })
    const mid = await e.product({ price: 60000, category: 'หมวดราคา' })
    const top = await e.product({ price: 150000, category: 'หมวดราคา' })
    const p = await e.open(`/shop?category=${cat}`)
    await step('เลื่อนราคาสูงสุดลงหนึ่งขั้น (99,500)', 'สินค้า 150,000 หายไป อีกสองชิ้นยังอยู่', async () => {
        await count(p.locator('.pc'), 3, 'สินค้า')
        await p.getByRole('slider').last().focus()
        await p.keyboard.press('ArrowLeft')
        await count(p.locator('.pc'), 2, 'สินค้า')
        await count(card(p, top.title), 0, top.title)
    })
    await step('ตั้งราคาต่ำสุด 50,000 และปล่อยราคาสูงสุดไว้สุดแถบ', 'เห็นทั้ง 60,000 และ 150,000 (สุดแถบ = ไม่จำกัด)', async () => {
        await p.goto(`${e.web}/shop?category=${cat}&min=50000`)
        await card(p, mid.title).waitFor()
        await count(card(p, cheap.title), 0, cheap.title)
        await count(card(p, top.title), 1, 'สินค้า 150,000')
    })
})
add(SHOP, 'C14', 'ดูรายละเอียดสินค้าและเลือกจำนวน', 'สินค้าเหลือ 3 ชิ้น มี 2 รูป', async (e, step) => {
    const product = await e.product({ quantity: 3, images: 2, price: 1290 })
    const p = await e.open('/shop')
    await step('กดการ์ดสินค้า', 'เห็นชื่อ ราคา จำนวนคงเหลือ และรูป', async () => {
        await card(p, product.title).getByRole('link').click()
        await at(p, `/product/${product.id}`)
        await sees(p, 'คงเหลือ 3 ชิ้น')
        await p.locator('.pd-item img').first().waitFor()
    })
    await step('กดเพิ่มจำนวนเกินสต็อก', 'หยุดที่ 3 และเตือนว่าเหลือเพียง 3 ชิ้น', async () => {
        for (let i = 0; i < 3; i++) await button(p, 'เพิ่มจำนวน').click()
        await toast(p, 'สินค้านี้เหลือเพียง 3 ชิ้น')
        await sees(p, 'ซื้อเลย ฿3,870')
    })
    await step('กดซื้อเลย', 'ไปหน้าตะกร้าที่มีสินค้า 3 ชิ้น', async () => {
        await button(p, 'ซื้อเลย ฿3,870').click()
        await at(p, '/cart')
        await sees(p, 'ยอดรวมสินค้า (3 ชิ้น)')
    })
    await step('เปิดสินค้าที่ไม่มีอยู่', 'ขึ้น "ไม่พบสินค้านี้"', async () => {
        await p.goto(`${e.web}/product/999999`)
        await sees(p, 'ไม่พบสินค้านี้')
    })
})
add(SHOP, 'C15', 'ชื่อสินค้ามีโค้ด HTML', 'สินค้าชื่อ <img src=x onerror=...>', async (e, step) => {
    const product = await e.product({ title: '<img src=x onerror="window.hacked=1"> UAT' })
    const p = await e.open(`/product/${product.id}`)
    await step('เปิดหน้าสินค้า', 'แสดงเป็นข้อความธรรมดา โค้ดไม่ทำงาน', async () => {
        await p.getByRole('heading', { name: product.title }).waitFor()
        assert.equal(await p.evaluate(() => window.hacked), undefined)
    })
    await e.admin.del(`/api/product/${product.id}`)
})
add(SHOP, 'C16', 'ราคามีเศษสตางค์', 'สินค้าราคา 99.50 บาท', async (e, step) => {
    const product = await e.product({ price: 99.5 })
    const p = await e.open(`/product/${product.id}`)
    await step('ดูราคาที่หน้าสินค้า', 'แสดง ฿99.50 ตรงกับยอดที่จะถูกตัดจริง ไม่ปัดเป็น ฿100', () => sees(p, '฿99.50', { exact: true }))
    await step('ใส่ตะกร้า', 'ยอดรวมในตะกร้าเป็น ฿99.50', async () => {
        await p.locator('.pd-buy').click()
        await at(p, '/cart')
        await sees(p, '฿99.50', { exact: true })
    })
})

// ---------- ตะกร้า ----------
add(CART, 'C20', 'เพิ่มสินค้าจากการ์ด', 'สินค้าเหลือ 2 ชิ้น', async (e, step) => {
    const product = await e.product({ quantity: 2 })
    const p = await e.open('/shop')
    const plus = card(p, product.title).locator('.pc-add')
    await step('กดปุ่มถุงบนการ์ด 2 ครั้ง', 'แจ้งเพิ่มแล้ว และตัวเลขบนเมนูตะกร้าเป็น 2', async () => {
        await plus.click()
        await toast(p, 'เพิ่มลงตะกร้าแล้ว')
        await plus.click()
        await equal(async () => (await p.locator('header a[href="/cart"]').innerText()).replace(/\D/g, ''), '2', 'ตัวเลขตะกร้า')
    })
    await step('กดครั้งที่ 3', 'เตือนว่าเหลือเพียง 2 ชิ้น จำนวนไม่เพิ่ม', async () => {
        await plus.click()
        await toast(p, 'สินค้านี้เหลือเพียง 2 ชิ้น')
        assert.equal((await p.locator('header a[href="/cart"]').innerText()).replace(/\D/g, ''), '2')
    })
    await step('สินค้าหมดสต็อก', 'ปุ่มกดไม่ได้ และมีป้าย "สินค้าหมด"', async () => {
        const out = await e.product({ quantity: 0 })
        await p.goto(`${e.web}/shop`)
        await card(p, out.title).getByText('สินค้าหมด').waitFor()
        assert.ok(await card(p, out.title).locator('.pc-add').isDisabled())
    })
})
add(CART, 'C21', 'แก้จำนวนและลบสินค้าในตะกร้า', 'มีสินค้า 100 บาท (เหลือ 3) ในตะกร้า 1 ชิ้น', async (e, step) => {
    const product = await e.product({ price: 100, quantity: 3 })
    const p = await e.open('/cart', { carts: [inCart(product)] })
    await step('กดเพิ่ม 2 ครั้ง', 'ยอดรวมเป็น ฿300', async () => {
        assert.ok(await button(p, 'ลดจำนวน').isDisabled(), 'จำนวน 1 ต้องลดไม่ได้')
        await button(p, 'เพิ่มจำนวน').click()
        await button(p, 'เพิ่มจำนวน').click()
        await sees(p, '฿300', { exact: true })
    })
    await step('กดเพิ่มอีกครั้ง', 'เตือนว่าเหลือเพียง 3 ชิ้น', async () => {
        await button(p, 'เพิ่มจำนวน').click()
        await toast(p, 'สินค้านี้เหลือเพียง 3 ชิ้น')
    })
    await step('รีเฟรชหน้า', 'ของในตะกร้ายังอยู่ครบ', async () => {
        await p.reload()
        await sees(p, 'ยอดรวมสินค้า (3 ชิ้น)')
    })
    await step('กดลบสินค้า', 'ขึ้นหน้าตะกร้าว่าง', async () => {
        await button(p, 'ลบสินค้า').click()
        await sees(p, 'ตะกร้าของคุณยังว่างอยู่')
    })
})
add(CART, 'C22', 'ใส่ตะกร้าก่อนเข้าสู่ระบบ', 'ยังไม่ได้เข้าสู่ระบบ มีของในตะกร้า', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product()
    const p = await e.open('/cart', { carts: [inCart(product)] })
    await step('กด "เข้าสู่ระบบเพื่อสั่งซื้อ" แล้วเข้าสู่ระบบ', 'กลับมาหน้าตะกร้าและของยังอยู่', async () => {
        await p.getByRole('link', { name: 'เข้าสู่ระบบเพื่อสั่งซื้อ' }).click()
        await login(p, u.email, e.PASSWORD)
        await at(p, '/cart')
        await sees(p, product.title)
        await button(p, 'ดำเนินการสั่งซื้อ').waitFor()
    })
    await step('ทำซ้ำโดยยังไม่มีบัญชี: สมัครสมาชิกก่อนแล้วเข้าสู่ระบบ', 'ยังกลับมาหน้าตะกร้าได้เหมือนกัน', async () => {
        const q = await e.open('/cart', { carts: [inCart(product)] })
        const email = `${e.uniq('fresh')}@ithub.test`
        await q.getByRole('link', { name: 'เข้าสู่ระบบเพื่อสั่งซื้อ' }).click()
        await q.locator('main').getByRole('link', { name: 'สมัครสมาชิก' }).click()
        await q.getByRole('heading', { name: 'สมัครสมาชิก' }).waitFor()
        await q.locator('#email').fill(email)
        await q.locator('#password').fill(e.PASSWORD)
        await q.locator('#confirmPassword').fill(e.PASSWORD)
        await q.locator('form').getByRole('button', { name: 'สมัครสมาชิก' }).click()
        await login(q, email, e.PASSWORD)
        await at(q, '/cart')
        await sees(q, product.title)
    })
})
add(CART, 'C23', 'ร้านเปลี่ยนราคาหลังลูกค้าใส่ตะกร้า', 'สินค้า 1,000 บาทอยู่ในตะกร้า แล้ว admin เปลี่ยนเป็น 1,200', async (e, step) => {
    const product = await e.product({ price: 1000 })
    await e.db('UPDATE product SET price = 1200 WHERE id = ?', [product.id])
    const p = await e.open('/cart', { as: await e.newUser(), carts: [inCart(product)] })
    await step('เปิดหน้าตะกร้า', 'เห็นราคาใหม่ ฿1,200 ตั้งแต่ในตะกร้า พร้อมแจ้งว่าราคาเปลี่ยน', async () => {
        await sees(p, '฿1,200', { exact: true })
        await toast(p, 'ราคา')
    })
    await step('ไปหน้าชำระเงิน', 'ยอดตรงกับในตะกร้า', async () => {
        await button(p, 'ดำเนินการสั่งซื้อ').click()
        await at(p, '/checkout')
        await sees(p, '฿1,200', { exact: true })
    })
})
add(CART, 'C24', 'สต็อกลดหรือสินค้าถูกลบหลังใส่ตะกร้า', 'ตะกร้ามีสินค้า ก. 5 ชิ้น และ ข. 1 ชิ้น', async (e, step) => {
    const a = await e.product({ quantity: 10 })
    const b = await e.product()
    await e.db('UPDATE product SET quantity = 2 WHERE id = ?', [a.id])
    await e.admin.del(`/api/product/${b.id}`)
    const p = await e.open('/cart', { as: await e.newUser(), carts: [inCart(a, 5), inCart(b)] })
    await step('เปิดตะกร้าหลัง ก. เหลือ 2 และ ข. ถูกลบ', 'ก. ลดเหลือ 2 ชิ้น ข. ถูกนำออก พร้อมแจ้งเหตุผล', async () => {
        await sees(p, 'ยอดรวมสินค้า (2 ชิ้น)')
        await count(p.locator('main').getByText(b.title, { exact: true }), 0, 'สินค้าที่ถูกลบ')
        await p.locator('.Toastify__toast').first().waitFor()
    })
    await step('กดดำเนินการสั่งซื้อ', 'ไปต่อได้ ไม่ติดข้อผิดพลาด', async () => {
        await button(p, 'ดำเนินการสั่งซื้อ').click()
        await at(p, '/checkout')
    })
})

// ---------- ชำระเงิน ----------
add(PAY, 'C30', 'กรอกที่อยู่จัดส่ง', 'มีของในตะกร้า ยังไม่เคยบันทึกที่อยู่', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product()
    const p = await e.open('/cart', { as: u, carts: [inCart(product)] })
    const box = p.getByPlaceholder(/บ้านเลขที่/)
    await step('ไม่กรอกที่อยู่ แล้วกดไปหน้าชำระเงิน', 'เตือนให้บันทึกที่อยู่ก่อน ไม่ไปต่อ', async () => {
        await button(p, 'ดำเนินการสั่งซื้อ').click()
        await at(p, '/checkout')
        await button(p, 'ไปหน้าชำระเงิน').click()
        await toast(p, 'กรุณาบันทึกที่อยู่จัดส่งก่อน')
        await at(p, '/checkout')
    })
    await step('กดบันทึกทั้งที่ว่าง', 'เตือน "กรุณากรอกที่อยู่จัดส่ง"', async () => {
        await box.fill('   ')
        await button(p, 'บันทึกที่อยู่').click()
        await toast(p, 'กรุณากรอกที่อยู่จัดส่ง')
    })
    await step('วางที่อยู่ยาว 250 ตัวอักษร', 'ช่องรับไม่เกิน 191 ตัว บันทึกได้ ไม่ขึ้นข้อผิดพลาดที่ไม่รู้สาเหตุ', async () => {
        await box.click()
        await p.evaluate(() => navigator.clipboard.writeText('ก'.repeat(250)))
        await box.press('Control+A')
        await box.press('Control+V')
        await button(p, 'บันทึกที่อยู่').click()
        await sees(p, 'บันทึกแล้ว')
        assert.equal((await e.db('SELECT CHAR_LENGTH(address) AS n FROM user WHERE id = ?', [u.user.id]))[0].n, 191)
    })
    await step('กลับมาสั่งซื้อครั้งต่อไป', 'ที่อยู่เดิมกรอกไว้ให้แล้ว ไม่ต้องพิมพ์ใหม่', async () => {
        await u.post('/api/user/address', { address: '55 ถนนพระราม 9' })
        await p.goto(`${e.web}/checkout`)
        await equal(() => box.inputValue(), '55 ถนนพระราม 9', 'ที่อยู่')
        await button(p, 'ไปหน้าชำระเงิน').click()
        await at(p, '/user/payment')
    })
})
add(PAY, 'C31', 'สั่งซื้อและจ่ายเงินสำเร็จ', 'สินค้า 1,500 บาท เหลือ 10 ชิ้น ในตะกร้า 2 ชิ้น', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product({ price: 1500, quantity: 10 })
    const p = await e.open('/cart', { as: u, carts: [inCart(product, 2)] })
    await step('ไปจนถึงหน้าชำระเงิน', 'ยอดที่ต้องชำระเป็น ฿3,000', async () => {
        await toPayment(p)
        await sees(p, '฿3,000', { exact: true })
    })
    await step('จ่ายด้วยบัตรที่ใช้ได้', 'แจ้งสำเร็จ และไปหน้าประวัติที่มีคำสั่งซื้อใหม่', async () => {
        await pay(p)
        await toast(p, 'ชำระเงินสำเร็จ')
        await at(p, '/user/history')
        await sees(p, product.title)
        await sees(p, '฿3,000', { exact: true })
    })
    await step('ตรวจสต็อก ยอดขาย และยอดที่ตัดเงิน', 'เหลือ 8 ขายแล้ว 2 ตัดเงิน 3,000 บาท', async () => {
        const row = await e.read(product.id)
        assert.deepEqual([row.quantity, row.sold], [8, 2])
        const [order] = await e.db('SELECT * FROM `order` WHERE orderedById = ?', [u.user.id])
        assert.equal(order.amount, 300000)
    })
    await step('เปิดตะกร้าอีกครั้ง', 'ตะกร้าว่าง', async () => {
        await p.goto(`${e.web}/cart`)
        await sees(p, 'ตะกร้าของคุณยังว่างอยู่')
    })
})
add(PAY, 'C32', 'บัตรถูกปฏิเสธแล้วลองใหม่', 'มีของในตะกร้า', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product({ quantity: 5 })
    const p = await e.open('/cart', { as: u, carts: [inCart(product)] })
    await toPayment(p)
    await step('จ่ายด้วยบัตรที่ถูกปฏิเสธ', 'บอกว่าบัตรถูกปฏิเสธ ไม่มีคำสั่งซื้อ สต็อกไม่ลด', async () => {
        await pay(p, '4000000000000002')
        await p.getByRole('alert').filter({ hasText: 'บัตรของคุณถูกปฏิเสธ' }).first().waitFor()
        assert.equal((await e.db('SELECT id FROM `order` WHERE orderedById = ?', [u.user.id])).length, 0)
        assert.equal((await e.read(product.id)).quantity, 5)
    })
    await step('เปลี่ยนบัตรแล้วจ่ายใหม่', 'สำเร็จ ได้คำสั่งซื้อเดียว', async () => {
        await pay(p)
        await at(p, '/user/history')
        assert.equal((await e.db('SELECT id FROM `order` WHERE orderedById = ?', [u.user.id])).length, 1)
    })
})
add(PAY, 'C33', 'อินเทอร์เน็ตหลุดหลังตัดเงิน', 'อยู่หน้าชำระเงิน', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product({ quantity: 5 })
    const p = await e.open('/cart', { as: u, carts: [inCart(product)] })
    await toPayment(p)
    await step('จ่ายเงินสำเร็จ แต่บันทึกคำสั่งซื้อไม่ได้เพราะเน็ตหลุด', 'บอกว่าจ่ายแล้วและให้กดบันทึกอีกครั้ง ไม่ชวนให้จ่ายซ้ำ', async () => {
        await p.route('**/api/user/order', (r) => r.abort(), { times: 1 })
        await pay(p)
        await p.getByRole('alert').filter({ hasText: 'ชำระเงินแล้ว' }).first().waitFor()
    })
    await step('เน็ตกลับมา กดบันทึกคำสั่งซื้ออีกครั้ง', 'ได้คำสั่งซื้อ 1 รายการ ไม่ถูกตัดเงินซ้ำ', async () => {
        await button(p, 'บันทึกคำสั่งซื้ออีกครั้ง').click()
        await at(p, '/user/history')
        assert.equal((await e.db('SELECT id FROM `order` WHERE orderedById = ?', [u.user.id])).length, 1)
        assert.equal([...e.stripe.intents.values()].filter((i) => i.metadata.userId === String(u.user.id) && i.status === 'succeeded').length, 1)
    })
})
add(PAY, 'C34', 'สินค้าหมดระหว่างจ่ายเงิน', 'เหลือ 1 ชิ้น ลูกค้าอยู่หน้าชำระเงิน', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product({ quantity: 1 })
    const p = await e.open('/cart', { as: u, carts: [inCart(product)] })
    await toPayment(p)
    await step('มีคนซื้อชิ้นสุดท้ายไปก่อน แล้วลูกค้ากดจ่าย', 'แจ้งว่าหมดและคืนเงินให้แล้ว', async () => {
        await e.db('UPDATE product SET quantity = 0 WHERE id = ?', [product.id])
        await pay(p)
        await toast(p, 'ระบบได้คืนเงินให้แล้ว')
    })
    await step('ดูหน้าที่ถูกพาไป', 'กลับมาหน้าตะกร้า และสินค้าที่หมดถูกนำออก', async () => {
        await at(p, '/cart')
        await sees(p, 'ตะกร้าของคุณยังว่างอยู่')
    })
    await step('ตรวจการคืนเงิน', 'คืนเงิน 1 ครั้ง ไม่มีคำสั่งซื้อ', async () => {
        const pi = [...e.stripe.intents.values()].find((i) => i.metadata.userId === String(u.user.id) && i.status === 'succeeded')
        assert.equal(e.stripe.refundsFor(pi.id).length, 1)
        assert.equal((await e.db('SELECT id FROM `order` WHERE orderedById = ?', [u.user.id])).length, 0)
    })
})
add(PAY, 'C35', 'ใส่โค้ดส่วนลด', 'โค้ดลด 10% ขั้นต่ำ 1,000 ลดสูงสุด 150 และสินค้า 2,000 บาท', async (e, step) => {
    const u = await e.newUser()
    const code = e.uniq('UATTEN')
    await e.admin.post('/api/admin/coupons', { code, type: 'percent', value: 10, minOrder: 1000, maxDiscount: 150, perUserLimit: 1, isPublic: false })
    const product = await e.product({ price: 2000 })
    const p = await e.open('/cart', { as: u, carts: [inCart(product)] })
    const use = async (text) => {
        await p.getByLabel('โค้ดส่วนลด', { exact: true }).fill(text)
        await button(p, 'ใช้โค้ด').click()
    }
    await step('ใส่โค้ดที่ไม่มีอยู่', 'บอกว่าไม่พบโค้ด', async () => {
        await button(p, 'ดำเนินการสั่งซื้อ').click()
        await use('NOPE99')
        await sees(p, 'ไม่พบโค้ดส่วนลดนี้')
    })
    await step('ใส่โค้ดจริงด้วยตัวพิมพ์เล็ก', 'ลด ฿150 (ติดเพดาน) ยอดสุทธิ ฿1,850', async () => {
        await use(code.toLowerCase())
        await sees(p, '−฿150')
        await sees(p, '฿1,850', { exact: true })
    })
    await step('ถอดโค้ด แล้วใส่ใหม่', 'ยอดกลับเป็น ฿2,000 แล้วลดอีกครั้ง', async () => {
        await button(p, 'ถอดโค้ดส่วนลด').click()
        await notSees(p, '−฿150')
        await use(code)
        await sees(p, '−฿150')
    })
    await step('จ่ายเงิน', 'ตัดเงิน 1,850 และประวัติแสดงโค้ดที่ใช้', async () => {
        await p.getByPlaceholder(/บ้านเลขที่/).fill('1 ถนนทดสอบ')
        await button(p, 'บันทึกที่อยู่').click()
        await sees(p, 'บันทึกแล้ว')
        await button(p, 'ไปหน้าชำระเงิน').click()
        await sees(p, '฿1,850', { exact: true })
        await pay(p)
        await at(p, '/user/history')
        await sees(p, code)
        assert.equal((await e.db('SELECT amount FROM `order` WHERE orderedById = ?', [u.user.id]))[0].amount, 185000)
    })
    await step('ใช้โค้ดเดิมซ้ำกับคำสั่งซื้อใหม่', 'บอกว่าใช้ครบจำนวนแล้ว', async () => {
        await u.post('/api/user/cart', { cart: [{ id: product.id, count: 1 }] })
        await p.goto(`${e.web}/checkout`)
        await use(code)
        await sees(p, 'คุณใช้โค้ดนี้ครบจำนวนแล้ว')
    })
})
add(PAY, 'C36', 'ยอดต่ำกว่าขั้นต่ำที่ชำระได้', 'สินค้าราคา 5 บาทในตะกร้า (Stripe รับขั้นต่ำ 10 บาท)', async (e, step) => {
    const product = await e.product({ price: 5 })
    const p = await e.open('/cart', { as: await e.newUser(), carts: [inCart(product)] })
    await step('ไปถึงหน้าชำระเงิน', 'บอกชัดว่ายอดขั้นต่ำคือ ฿10 ไม่ใช่ข้อผิดพลาดกว้าง ๆ', async () => {
        await button(p, 'ดำเนินการสั่งซื้อ').click()
        await p.getByPlaceholder(/บ้านเลขที่/).fill('1 ถนนทดสอบ')
        await button(p, 'บันทึกที่อยู่').click()
        await sees(p, 'บันทึกแล้ว')
        await button(p, 'ไปหน้าชำระเงิน').click()
        await sees(p, 'ขั้นต่ำ ฿10')
    })
})
add(PAY, 'C37', 'เปิดหน้าชำระเงินโดยไม่มีของ', 'ตะกร้าว่าง', async (e, step) => {
    const p = await e.open('/user/payment', { as: await e.newUser() })
    await step('พิมพ์ที่อยู่หน้าชำระเงินตรง ๆ', 'บอกว่ายังไม่มีสินค้าในตะกร้า ไม่แสดงฟอร์มบัตร', async () => {
        await sees(p, 'ยังไม่มีสินค้าในตะกร้า')
        assert.equal(await p.getByLabel('เลขบัตร').count(), 0)
    })
})

// ---------- คำสั่งซื้อ ----------
add(ORDER, 'C40', 'ดูประวัติและยกเลิกคำสั่งซื้อ', 'มีคำสั่งซื้อ "รอดำเนินการ" 1 รายการ', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product({ quantity: 10 })
    const order = await e.order(u, product, 2)
    const p = await e.open('/user/history', { as: u })
    await step('กดยกเลิก แล้วเลือก "เก็บคำสั่งซื้อไว้"', 'กล่องปิด คำสั่งซื้อไม่ถูกยกเลิก', async () => {
        await button(p, 'ยกเลิกคำสั่งซื้อ').click()
        await sees(p, 'ยอดที่จะคืน')
        await button(p, 'เก็บคำสั่งซื้อไว้').click()
        await count(p.getByRole('alertdialog'), 0, 'กล่องยืนยัน')
        assert.equal((await e.db('SELECT orderStatus FROM `order` WHERE id = ?', [order.id]))[0].orderStatus, 'Not Process')
    })
    await step('กดยกเลิก แล้วยืนยัน', 'ขึ้น "คืนเงินเต็มจำนวนแล้ว" และไม่มีปุ่มยกเลิกอีก', async () => {
        await button(p, 'ยกเลิกคำสั่งซื้อ').click()
        await button(p, 'ยืนยันยกเลิก').click()
        await sees(p, 'คืนเงินเต็มจำนวนแล้ว')
        await count(p.getByRole('button', { name: 'ยกเลิกคำสั่งซื้อ' }), 0, 'ปุ่มยกเลิก')
    })
    await step('ตรวจสต็อกและการคืนเงิน', 'สต็อกกลับเป็น 10 คืนเงิน 1 ครั้ง', async () => {
        assert.equal((await e.read(product.id)).quantity, 10)
        assert.equal(e.stripe.refundsFor(order.stripePayment).length, 1)
    })
    await step('กดแท็บ "ยกเลิก" และ "สำเร็จ"', 'แสดงเฉพาะสถานะที่เลือก', async () => {
        await p.getByRole('button', { name: /^ยกเลิก\s*1$/ }).click()
        await sees(p, product.title)
        await p.getByRole('button', { name: /^สำเร็จ\s*0$/ }).click()
        await sees(p, 'ไม่มีคำสั่งซื้อในสถานะนี้')
    })
})
add(ORDER, 'C41', 'ร้านเริ่มจัดส่งแล้วลูกค้ายกเลิกไม่ได้', 'มีคำสั่งซื้อ 1 รายการ เปิดหน้าประวัติค้างไว้', async (e, step) => {
    const u = await e.newUser()
    const order = await e.order(u, await e.product())
    const p = await e.open('/user/history', { as: u })
    await button(p, 'ยกเลิกคำสั่งซื้อ').waitFor()
    await step('ร้านเปลี่ยนเป็นกำลังดำเนินการ แล้วลูกค้ากดยกเลิกจากหน้าเดิม', 'แจ้งว่ายกเลิกไม่ได้ ไม่มีการคืนเงิน', async () => {
        await e.admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Processing' })
        await button(p, 'ยกเลิกคำสั่งซื้อ').click()
        await button(p, 'ยืนยันยกเลิก').click()
        await toast(p, 'ยกเลิกได้เฉพาะคำสั่งซื้อที่ยังรอดำเนินการ')
        assert.equal(e.stripe.refundsFor(order.stripePayment).length, 0)
    })
    await step('รีเฟรชหน้า', 'สถานะเป็น "กำลังดำเนินการ" และไม่มีปุ่มยกเลิก', async () => {
        await p.reload()
        await sees(p, 'กำลังดำเนินการ')
        await count(p.getByRole('button', { name: 'ยกเลิกคำสั่งซื้อ' }), 0, 'ปุ่มยกเลิก')
    })
})
add(ORDER, 'C43', 'เปลี่ยนที่อยู่หลังสั่งซื้อ', 'มีคำสั่งซื้อที่ส่งไป "99 ถนนทดสอบ"', async (e, step) => {
    const u = await e.newUser()
    const order = await e.order(u, await e.product())
    await u.post('/api/user/address', { address: '7 บ้านใหม่ เชียงใหม่ 50000' })
    await step('ลูกค้าเปลี่ยนที่อยู่ แล้วเปิดประวัติการสั่งซื้อ', 'คำสั่งซื้อเดิมยังจัดส่งที่เดิม', async () => {
        const p = await e.open('/user/history', { as: u })
        await sees(p, 'จัดส่งที่ 99 ถนนทดสอบ')
        await notSees(p, 'บ้านใหม่')
    })
    await step('admin เปิดคำสั่งซื้อนั้น', 'เห็นที่อยู่ตอนสั่งซื้อ ไม่ใช่ที่อยู่ใหม่', async () => {
        const p = await e.open('/admin/orders', { as: e.admin })
        const row = p.locator('tbody tr').filter({ hasText: `#ORD-${String(order.id).padStart(5, '0')}` })
        await row.getByText('99 ถนนทดสอบ').waitFor()
    })
})
add(ORDER, 'C42', 'รับแจ้งเตือนเมื่อสถานะเปลี่ยน', 'ร้านเปลี่ยนสถานะคำสั่งซื้อเป็น "สำเร็จ"', async (e, step) => {
    const u = await e.newUser()
    const order = await e.order(u, await e.product())
    await e.admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Completed' })
    const p = await e.open('/', { as: u })
    await step('ดูกระดิ่ง', 'มีตัวเลข 1 และข้อความบอกสถานะใหม่', async () => {
        await button(p, 'การแจ้งเตือน 1 รายการที่ยังไม่อ่าน').click()
        await sees(p, 'เปลี่ยนเป็น "สำเร็จ"')
    })
    await step('กดที่ข้อความ', 'ไปหน้าประวัติ และตัวเลขหายไป', async () => {
        await p.getByRole('menuitem').first().click()
        await at(p, '/user/history')
        await button(p, 'การแจ้งเตือน 0 รายการที่ยังไม่อ่าน').waitFor()
    })
})

// ---------- อื่น ๆ ----------
add(MORE, 'C50', 'รายการโปรด', 'เข้าสู่ระบบแล้ว', async (e, step) => {
    const product = await e.product()
    const p = await e.open('/shop', { as: await e.newUser() })
    await step('กดหัวใจบนการ์ด', 'แจ้งเพิ่มแล้ว และสินค้าอยู่ในหน้ารายการโปรด', async () => {
        await button(card(p, product.title), 'เพิ่มในรายการโปรด').click()
        await toast(p, 'เพิ่มในรายการโปรดแล้ว')
        await p.goto(`${e.web}/user/wishlist`)
        await card(p, product.title).waitFor()
    })
    await step('กดหัวใจอีกครั้งในหน้ารายการโปรด', 'สินค้าหายไป และหน้าบอกว่ายังไม่มีรายการ', async () => {
        await button(card(p, product.title), 'นำออกจากรายการโปรด').click()
        await sees(p, 'ยังไม่มีรายการโปรด')
    })
})
add(MORE, 'C51', 'ผู้เยี่ยมชมกดสิ่งที่ต้องเข้าสู่ระบบ', 'ยังไม่ได้เข้าสู่ระบบ มีสินค้าหมดสต็อก', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product({ quantity: 0 })
    const p = await e.open(`/product/${product.id}`)
    await step('กด "แจ้งเตือนเมื่อสินค้ามีของ" แล้วเข้าสู่ระบบ', 'กลับมาหน้าสินค้าเดิม ไม่ใช่หน้าแรก', async () => {
        await button(p, 'แจ้งเตือนเมื่อสินค้ามีของ').click()
        await at(p, '/login')
        await login(p, u.email, e.PASSWORD)
        await at(p, `/product/${product.id}`)
    })
    await step('กดหัวใจและเก็บคูปองแบบยังไม่เข้าสู่ระบบ', 'หลังเข้าสู่ระบบกลับมาหน้าเดิมเช่นกัน', async () => {
        const q = await e.open('/shop?q=สินค้า')
        await button(q.locator('.pc').first(), 'เพิ่มในรายการโปรด').click()
        await at(q, '/login')
        await login(q, u.email, e.PASSWORD)
        await at(q, '/shop?q=สินค้า')
    })
})
add(MORE, 'C52', 'รอสินค้าที่หมด', 'สินค้าหมดสต็อก ลูกค้าเข้าสู่ระบบแล้ว', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product({ quantity: 0 })
    const p = await e.open(`/product/${product.id}`, { as: u })
    await step('กดแจ้งเตือนเมื่อมีของ', 'ปุ่มเปลี่ยนเป็น "รอแจ้งเตือนอยู่"', async () => {
        await button(p, 'แจ้งเตือนเมื่อสินค้ามีของ').click()
        await sees(p, 'รอแจ้งเตือนอยู่')
    })
    await step('ร้านเติมสต็อก แล้วลูกค้าเปิดเว็บ', 'กระดิ่งแจ้งว่าสินค้ากลับมามีของ กดแล้วไปหน้าสินค้า', async () => {
        await e.admin.put(`/api/product/${product.id}`, { ...product, quantity: 7, images: [] })
        await p.goto(e.web)
        await button(p, 'การแจ้งเตือน 1 รายการที่ยังไม่อ่าน').click()
        await p.getByRole('menuitem', { name: /กลับมามีของแล้ว/ }).click()
        await at(p, `/product/${product.id}`)
        await sees(p, 'คงเหลือ 7 ชิ้น')
    })
})
add(MORE, 'C53', 'เก็บคูปองแล้วนำไปใช้', 'มีคูปองสาธารณะ 2 ใบ: ลด 200 ไม่มีขั้นต่ำ และลด 500 ขั้นต่ำ 9,000', async (e, step) => {
    const u = await e.newUser()
    const [a, b] = [e.uniq('UATPUB'), e.uniq('UATBIG')]
    const ids = []
    for (const c of [{ code: a, value: 200 }, { code: b, value: 500, minOrder: 9000 }]) ids.push((await e.admin.post('/api/admin/coupons', { ...c, type: 'fixed', perUserLimit: 1 })).data.id)
    const product = await e.product({ price: 3000 })
    const p = await e.open('/coupons', { as: u, carts: [inCart(product)] })
    await step('กดเก็บทั้งหมด', 'ทุกใบขึ้นตรา "เก็บแล้ว"', async () => {
        await p.getByRole('button', { name: /เก็บทั้งหมด/ }).click()
        await count(p.getByText('เก็บแล้ว', { exact: true }), 2, 'ตราเก็บแล้ว')
    })
    await step('เปิดแท็บคูปองของฉัน', 'เห็นคูปองทั้ง 2 ใบ', async () => {
        await button(p, 'คูปองของฉัน').click()
        await sees(p, a)
        await sees(p, b)
    })
    await step('ไปหน้าชำระเงิน', 'คูปองที่ยอดไม่ถึงกดไม่ได้และบอกว่าขาดอีกเท่าไร', async () => {
        await p.goto(`${e.web}/cart`)
        await button(p, 'ดำเนินการสั่งซื้อ').click()
        await sees(p, 'ขาดอีก ฿6,000')
        assert.ok(await button(p, 'ใช้ไม่ได้').isDisabled())
    })
    await step('กดใช้คูปองลด 200', 'ยอดสุทธิเป็น ฿2,800', async () => {
        await button(p, 'ลด ฿200').click()
        await sees(p, '฿2,800', { exact: true })
    })
    for (const id of ids) await e.admin.del(`/api/admin/coupons/${id}`)
})
add(MORE, 'C54', 'ใช้งานบนมือถือ (จอกว้าง 375)', 'ลูกค้าเข้าสู่ระบบแล้ว มีของในตะกร้าและคำสั่งซื้อ', async (e, step) => {
    const u = await e.newUser()
    const product = await e.product({ title: 'โน้ตบุ๊กชื่อยาวมากสำหรับทดสอบการตัดบรรทัดบนจอมือถือขนาดเล็ก รุ่น 2027 Ultra' })
    await e.order(u, product)
    const p = await e.open('/', { as: u, mobile: true, carts: [inCart(product)] })
    await step('เปิดทุกหน้าหลัก', 'ไม่มีหน้าไหนล้นจอแนวนอน', async () => {
        for (const url of ['/', '/shop', `/product/${product.id}`, '/cart', '/coupons', '/about', '/user/history', '/user/wishlist', '/checkout', '/login', '/register']) {
            await p.goto(e.web + url, { waitUntil: 'networkidle' })
            await fits(p, url)
        }
    })
    await step('ใช้แถบเมนูด้านล่าง', 'กด "ตะกร้า" แล้วไปหน้าตะกร้า', async () => {
        await p.goto(e.web)
        await p.getByRole('navigation', { name: 'เมนูหลัก' }).getByRole('link', { name: /ตะกร้า/ }).click()
        await at(p, '/cart')
    })
    await step('เปิดตัวกรองในหน้าร้านค้า', 'แผงตัวกรองซ่อนอยู่หลังปุ่ม กดแล้วเห็น', async () => {
        await p.goto(`${e.web}/shop`)
        assert.ok(!(await p.getByText('ช่วงราคา').isVisible()))
        await button(p, 'ตัวกรอง').click()
        await sees(p, 'ช่วงราคา')
    })
})

module.exports = cases
