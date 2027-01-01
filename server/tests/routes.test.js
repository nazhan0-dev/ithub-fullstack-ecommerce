// API test รายเส้น: ทุก endpoint ใน routes/ ต้องถูกเรียกอย่างน้อย 1 ครั้ง (ตรวจให้ที่เทสต์สุดท้าย)
// ใช้ server + MySQL จริง, Stripe และ Cloudinary จำลอง — วิธีรันเหมือน api.test.js
const { describe, test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {
    startFakeStripe, startFakeCloudinary, resetDatabase, dbQuery, createAdmin, freePort, startServer, makeClient,
} = require('./helpers')

const DB = process.env.TEST_DATABASE_URL
const ORIGIN = 'http://localhost:5173'
const ADMIN = { email: 'admin@ithub.test', password: 'Admin@1234' }
const PASSWORD = 'Passw0rd!'
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

// อ่านรายการ endpoint จากไฟล์ routes โดยตรง -> เพิ่มเส้นใหม่แล้วลืมเขียนเทสต์หรือลืมกันสิทธิ์ เทสต์จะไม่ผ่าน
const ROUTES_DIR = path.join(__dirname, '..', 'routes')
const ROUTES = fs.readdirSync(ROUTES_DIR).flatMap((file) =>
    [...fs.readFileSync(path.join(ROUTES_DIR, file), 'utf8').matchAll(/^router\.(get|post|put|delete)\('([^']+)'\s*,([^\n]*)/gm)].map(
        ([, method, url, handlers]) => ({
            method: method.toUpperCase(),
            url: `/api${url}`,
            auth: handlers.includes('authCheck'),
            admin: handlers.includes('adminCheck'),
        })
    )
)
const PUBLIC = [
    'POST /api/register', 'POST /api/login', 'POST /api/logout', 'GET /api/category', 'GET /api/products/:count',
    'GET /api/product/:id', 'POST /api/productby', 'POST /api/search/filters', 'GET /api/coupons', 'GET /api/banners',
]
const keyOf = (r) => `${r.method} ${r.url}`
const pattern = (url) => new RegExp(`^${url.replace(/:\w+/g, '[^/]+')}$`)
const fill = (url) => url.replace(/:\w+/g, '1')

describe('IT Hub API รายเส้น', { skip: !DB && 'ตั้ง TEST_DATABASE_URL ก่อน (ดู README หัวข้อ "การทดสอบ")' }, () => {
    let stripe, cloud, server, base, admin, category
    const called = new Set()

    let ipSeq = 0
    const client = () => {
        const c = makeClient(base, { origin: ORIGIN, ip: `10.1.0.${++ipSeq}` })
        const call = c.call
        c.call = (method, url, options) => {
            const route = ROUTES.find((r) => r.method === method && pattern(r.url).test(url.split('?')[0]))
            if (route) called.add(keyOf(route))
            return call(method, url, options)
        }
        return c
    }
    let userSeq = 0
    async function newUser() {
        const c = client()
        c.email = `u${++userSeq}@ithub.test`
        assert.equal((await c.post('/api/register', { email: c.email, password: PASSWORD })).status, 200)
        await c.login(c.email, PASSWORD)
        c.id = (await dbQuery(DB, 'SELECT id FROM user WHERE email = ?', [c.email]))[0].id
        return c
    }
    const ok = async (request) => {
        const r = await request
        assert.equal(r.status, 200, JSON.stringify(r.data))
        return r.data
    }
    const fails = async (request, status) => {
        const r = await request
        assert.equal(r.status, status, JSON.stringify(r.data))
        assert.ok(r.data.message, 'ต้องมีข้อความบอกสาเหตุ')
        return r.data
    }
    const image = (id) => ({ asset_id: id, public_id: id, url: `http://images.test/${id}.jpg`, secure_url: `https://images.test/${id}.jpg` })
    let productSeq = 0
    const productBody = (extra = {}) => ({
        title: `สินค้า ${++productSeq}`, description: 'd', price: 100, quantity: 10, categoryId: category.id, images: [], ...extra,
    })
    const newProduct = (extra) => ok(admin.post('/api/product', productBody(extra)))
    const newCoupon = (code, extra = {}) =>
        ok(admin.post('/api/admin/coupons', { code, type: 'percent', value: 10, ...extra }))
    const fillCart = (c, product, count = 1) => ok(c.post('/api/user/cart', { cart: [{ id: product.id, count }] }))
    // ใส่ตะกร้า -> จ่ายเงิน -> ได้คำสั่งซื้อ
    async function buy(c, product, count = 1) {
        await fillCart(c, product, count)
        const { clientSecret } = await ok(c.post('/api/user/create-payment-intent', {}))
        const id = clientSecret.split('_secret')[0]
        stripe.succeed(id)
        return (await ok(c.post('/api/user/order', { paymentIntent: { id } }))).order
    }

    before(async () => {
        stripe = await startFakeStripe()
        cloud = await startFakeCloudinary()
        await resetDatabase(DB)
        await createAdmin(DB, ADMIN.email, ADMIN.password)
        const port = await freePort()
        server = await startServer({
            PORT: String(port), DATABASE_URL: DB, SECRET: 'test-secret-for-jwt-signing-only', CLIENT_URL: ORIGIN,
            STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_API_BASE: stripe.url, TRUST_PROXY: 'true', ...cloud.env,
        })
        base = `http://127.0.0.1:${port}`
        admin = client()
        await admin.login(ADMIN.email, ADMIN.password)
        category = await ok(admin.post('/api/category', { name: 'หมวดหลัก' }))
    })
    after(async () => {
        await server?.stop()
        await stripe?.close()
        await cloud?.close()
    })

    // ---------------------------------------------------------------------------
    describe('สิทธิ์ของทุกเส้น', () => {
        test('เส้นที่ไม่ต้อง login มีเฉพาะที่ตั้งใจเปิด', () => {
            assert.deepEqual(ROUTES.filter((r) => !r.auth).map(keyOf).sort(), [...PUBLIC].sort())
        })
        test('ไม่ login -> 401 ทุกเส้นที่ต้อง login', async () => {
            for (const r of ROUTES.filter((x) => x.auth)) {
                const res = await makeClient(base, { origin: ORIGIN }).call(r.method, fill(r.url), r.method === 'GET' ? {} : { body: {} })
                assert.equal(res.status, 401, keyOf(r))
            }
        })
        test('ลูกค้าทั่วไป -> 403 ทุกเส้นของ admin', async () => {
            const { cookie } = await newUser()
            const c = makeClient(base, { origin: ORIGIN })
            c.cookie = cookie
            for (const r of ROUTES.filter((x) => x.admin)) {
                const res = await c.call(r.method, fill(r.url), r.method === 'GET' ? {} : { body: {} })
                assert.equal(res.status, 403, keyOf(r))
            }
        })
        test('ไม่ส่ง body หรือส่ง body ว่าง -> ไม่มีเส้นไหนตอบ 500', async () => {
            const c = makeClient(base, { origin: ORIGIN })
            c.cookie = admin.cookie
            for (const r of ROUTES.filter((x) => x.method !== 'GET' && x.url !== '/api/logout')) {
                for (const options of [{}, { body: {} }]) {
                    const res = await c.call(r.method, r.url.replace(/:\w+/g, '999999'), options)
                    assert.ok(res.status < 500, `${keyOf(r)} -> ${res.status}`)
                }
            }
        })
        test('id ใน URL ไม่ใช่ตัวเลข -> 404', async () => {
            const c = makeClient(base, { origin: ORIGIN })
            c.cookie = admin.cookie
            for (const r of ROUTES.filter((x) => /:(id|productId)/.test(x.url))) {
                for (const bad of ['abc', '0', '-1', '1.5', '99999999999']) {
                    const res = await c.call(r.method, r.url.replace(/:\w+/g, bad), r.method === 'GET' ? {} : { body: {} })
                    assert.equal(res.status, 404, `${keyOf(r)} id=${bad}`)
                }
            }
        })
    })

    // ---------------------------------------------------------------------------
    describe('ผู้ใช้ปัจจุบัน', () => {
        test('current-user คืนข้อมูลตัวเองโดยไม่มีรหัสผ่าน และ logout แล้วใช้ต่อไม่ได้', async () => {
            const c = await newUser()
            const { user } = await ok(c.post('/api/current-user', {}))
            assert.equal(user.email, c.email)
            assert.equal(user.role, 'user')
            assert.equal('password' in user, false)
            await ok(c.post('/api/logout', {}))
            await fails(c.post('/api/current-user', {}), 401)
        })
        test('current-admin', async () => {
            assert.equal((await ok(admin.post('/api/current-admin', {}))).user.role, 'admin')
        })
    })

    describe('หมวดหมู่', () => {
        test('เพิ่ม / แสดง / ลบ (สินค้าในหมวดยังอยู่ แต่ไม่มีหมวด)', async () => {
            const cat = await ok(admin.post('/api/category', { name: '  จอภาพ  ' }))
            assert.equal(cat.name, 'จอภาพ')
            assert.ok((await ok(client().get('/api/category'))).some((c) => c.id === cat.id))
            const p = await newProduct({ categoryId: cat.id })
            await ok(admin.del(`/api/category/${cat.id}`))
            assert.equal((await ok(client().get(`/api/product/${p.id}`))).category, null)
            await fails(admin.del(`/api/category/${cat.id}`), 404)
        })
        test('ชื่อว่าง / ไม่ใช่ข้อความ / ยาวเกิน -> 400', async () => {
            for (const name of [undefined, '', '   ', 5, { a: 1 }, 'ก'.repeat(192)]) {
                await fails(admin.post('/api/category', { name }), 400)
            }
        })
    })

    describe('สินค้า', () => {
        test('เพิ่ม / อ่าน / แก้ไข (เปลี่ยนรูปทั้งชุด)', async () => {
            const p = await newProduct({ title: '  คีย์บอร์ด  ', price: '1290.5', quantity: '7', images: [image('k1'), image('k2')] })
            assert.equal(p.title, 'คีย์บอร์ด')
            const read = await ok(client().get(`/api/product/${p.id}`))
            assert.equal(read.price, 1290.5)
            assert.equal(read.quantity, 7)
            assert.equal(read.lowStockThreshold, 5)
            assert.equal(read.category.id, category.id)
            assert.deepEqual(read.images.map((i) => i.public_id), ['k1', 'k2'])

            await ok(admin.put(`/api/product/${p.id}`, { ...productBody({ title: 'คีย์บอร์ด 2', price: 990, categoryId: '' }), images: [image('k3')] }))
            const edited = await ok(client().get(`/api/product/${p.id}`))
            assert.equal(edited.title, 'คีย์บอร์ด 2')
            assert.equal(edited.category, null)
            assert.deepEqual(edited.images.map((i) => i.public_id), ['k3'])
        })
        test('มีคนซื้อระหว่างที่ admin เปิดฟอร์มค้างไว้ -> ไม่เขียนสต็อกทับ', async () => {
            const p = await newProduct({ quantity: 10 })
            await buy(await newUser(), p, 3)
            const save = (extra) => admin.put(`/api/product/${p.id}`, { ...productBody({ title: p.title, quantity: 10 }), quantityBefore: 10, ...extra })
            const stock = async () => (await ok(client().get(`/api/product/${p.id}`))).quantity

            await ok(save({ price: 555 })) // ไม่ได้แก้จำนวน -> บันทึกราคา สต็อกคงที่ขายไปแล้ว
            assert.equal(await stock(), 7)
            const conflict = await save({ quantity: 50, price: 777 }) // แก้จำนวนจากเลขเก่า -> ให้ตรวจก่อน
            assert.equal(conflict.status, 409)
            assert.equal(conflict.data.quantity, 7)
            const after = await ok(client().get(`/api/product/${p.id}`))
            assert.deepEqual([after.quantity, after.price], [7, 555])
            await ok(save({ quantity: 50, quantityBefore: 7 }))
            assert.equal(await stock(), 50)
            await fails(save({ quantityBefore: 'x' }), 400)
        })
        test('ข้อมูลไม่ถูกต้อง -> 400 ทั้งเพิ่มและแก้ไข', async () => {
            const p = await newProduct()
            const bad = [
                { title: '' }, { title: undefined }, { title: 'ก'.repeat(256) }, { price: '' }, { price: 'แพง' }, { price: -1 },
                { quantity: undefined }, { quantity: 1.5 }, { quantity: -1 }, { quantity: 3e9 }, { categoryId: 'x' }, { categoryId: 999999 },
                { lowStockThreshold: -1 }, { images: 'x' }, { images: [{}] }, { images: [null] }, { description: { a: 1 } },
                { description: 'x'.repeat(70000) },
            ]
            for (const extra of bad) {
                await fails(admin.post('/api/product', productBody(extra)), 400)
                await fails(admin.put(`/api/product/${p.id}`, productBody(extra)), 400)
            }
            await fails(admin.put('/api/product/999999', productBody()), 404)
            await fails(client().get('/api/product/999999'), 404)
        })
        test('รายการสินค้า: จำกัดจำนวน และค่าแปลก ๆ ไม่ทำให้พัง', async () => {
            await newProduct()
            await newProduct()
            assert.equal((await ok(client().get('/api/products/2'))).length, 2)
            for (const count of ['-5', '0', 'abc', '99999999']) {
                assert.ok((await ok(client().get(`/api/products/${count}`))).length >= 1, count)
            }
        })
        test('เรียงตามราคา และไม่รับชื่อคอลัมน์ที่ไม่อนุญาต', async () => {
            const up = await ok(client().post('/api/productby', { sort: 'price', order: 'asc', limit: 50 }))
            assert.deepEqual(up.map((p) => p.price), up.map((p) => p.price).sort((a, b) => a - b))
            await ok(client().post('/api/productby', { sort: 'price; DROP TABLE product', order: 'x', limit: -3 }))
            assert.equal((await ok(client().post('/api/productby', { sort: 'sold', limit: 1 }))).length, 1)
        })
        test('ค้นหา + หมวด + ช่วงราคา ใช้พร้อมกันได้', async () => {
            const cat = await ok(admin.post('/api/category', { name: 'ค้นหา' }))
            const cheap = await newProduct({ title: 'Zeta 50% A', price: 200, categoryId: cat.id })
            await newProduct({ title: 'Zeta B', price: 900, categoryId: cat.id })
            await newProduct({ title: 'Zeta C', price: 200 })
            const find = (body) => ok(client().post('/api/search/filters', body))
            assert.equal((await find({ query: 'zeta' })).length, 3)
            assert.deepEqual((await find({ query: 'zeta', category: [String(cat.id)], price: [0, 500] })).map((p) => p.id), [cheap.id])
            assert.equal((await find({ query: '50%' })).length, 1) // % ในคำค้นเป็นตัวอักษรธรรมดา
            assert.equal((await find({ query: "' OR 1=1 --" })).length, 0)
            await fails(client().post('/api/search/filters', { category: ['x'] }), 400)
            await fails(client().post('/api/search/filters', { price: ['a', 'b'] }), 400)
        })
        test('ลบ: ลบรูปบน Cloudinary ด้วย แต่ลบสินค้าที่อยู่ในตะกร้าหรือเคยขายแล้วไม่ได้', async () => {
            const p = await newProduct({ images: [image('del-me')] })
            await ok(admin.del(`/api/product/${p.id}`))
            assert.ok(cloud.destroyed.includes('del-me'))
            await fails(client().get(`/api/product/${p.id}`), 404)
            await fails(admin.del(`/api/product/${p.id}`), 404)

            const c = await newUser()
            const held = await newProduct()
            await fillCart(c, held)
            await fails(admin.del(`/api/product/${held.id}`), 400)
            await buy(c, held)
            await fails(admin.del(`/api/product/${held.id}`), 400)
        })
        test('อัปโหลดและลบรูป (Cloudinary จำลอง)', async () => {
            const up = await ok(admin.post('/api/images', { image: PNG }))
            assert.ok(up.public_id.startsWith('Ecom/'))
            assert.ok(cloud.uploaded.includes(up.public_id))
            await ok(admin.post('/api/removeimages', { public_id: up.public_id }))
            assert.ok(cloud.destroyed.includes(up.public_id))
            await ok(admin.post('/api/removeimages', { public_id: 'missing' })) // ถูกลบไปแล้ว = สำเร็จ
            await fails(admin.post('/api/removeimages', { public_id: 'broken' }), 400)
        })
        test('อัปโหลด: ไม่รับ path ไฟล์ในเครื่อง server, URL หรือไฟล์ที่ไม่ใช่รูป', async () => {
            const count = cloud.uploaded.length
            for (const bad of [undefined, '', 5, '.env', 'server.js', 'http://127.0.0.1/x.png', 'data:text/html;base64,PGI+', 'data:image/svg+xml;base64,PHN2Zz4=']) {
                await fails(admin.post('/api/images', { image: bad }), 400)
            }
            assert.equal(cloud.uploaded.length, count)
        })
    })

    // ---------------------------------------------------------------------------
    describe('จัดการผู้ใช้', () => {
        test('รายชื่อผู้ใช้ไม่มีรหัสผ่าน', async () => {
            const users = await ok(admin.get('/api/users'))
            assert.ok(users.length > 0)
            assert.equal(users.some((u) => 'password' in u), false)
        })
        test('ระงับบัญชี -> ใช้งานต่อไม่ได้ทันที, เปิดคืน -> ใช้ได้', async () => {
            const c = await newUser()
            await ok(admin.post('/api/change-status', { id: c.id, enabled: false }))
            await fails(c.get('/api/user/cart'), 403)
            await ok(admin.post('/api/change-status', { id: c.id, enabled: true }))
            await ok(c.get('/api/user/cart'))
        })
        test('เปลี่ยนเป็น admin แล้วเข้าหลังร้านได้ เปลี่ยนกลับแล้วเข้าไม่ได้', async () => {
            const c = await newUser()
            await ok(admin.post('/api/change-role', { id: c.id, role: 'admin' }))
            await ok(c.get('/api/users'))
            await ok(admin.post('/api/change-role', { id: c.id, role: 'user' }))
            await fails(c.get('/api/users'), 403)
        })
        test('ค่าผิด -> 400, ไม่มีผู้ใช้ -> 404', async () => {
            await fails(admin.post('/api/change-status', { id: 1, enabled: 'false' }), 400)
            await fails(admin.post('/api/change-status', { id: 999999, enabled: true }), 404)
            await fails(admin.post('/api/change-status', { id: 'x', enabled: true }), 404)
            await fails(admin.post('/api/change-role', { id: 1, role: 'owner' }), 400)
            await fails(admin.post('/api/change-role', { id: 999999, role: 'user' }), 404)
        })
    })

    describe('ตะกร้าและที่อยู่', () => {
        test('ใส่ / ดู / ล้างตะกร้า', async () => {
            const c = await newUser()
            const p = await newProduct({ price: 150 })
            assert.deepEqual(await ok(c.get('/api/user/cart')), { address: null, products: [], cartTotal: 0, discount: 0, total: 0, coupon: null })
            await fillCart(c, p, 2)
            const cart = await ok(c.get('/api/user/cart'))
            assert.equal(cart.cartTotal, 300)
            assert.equal(cart.products[0].product.id, p.id)
            await ok(c.del('/api/user/cart'))
            await fails(c.del('/api/user/cart'), 400)
        })
        test('รายการผิดรูปแบบ -> 400', async () => {
            const c = await newUser()
            for (const cart of [[null], [{}], [{ id: 'x', count: 1 }], [{ id: 1, count: 0 }], [{ id: 1, count: 1.5 }], 'x', []]) {
                await fails(c.post('/api/user/cart', { cart }), 400)
            }
        })
        test('ยอดต่ำกว่า ฿10 (ขั้นต่ำของ Stripe) -> 400 บอกเหตุผล ไม่ใช่ 500', async () => {
            const u = await newUser()
            await fillCart(u, await newProduct({ price: 5 }), 1)
            const r = await u.post('/api/user/create-payment-intent', {})
            assert.equal(r.status, 400)
            assert.match(r.data.message, /ขั้นต่ำ ฿10/)
        })

        test('บันทึกที่อยู่', async () => {
            const c = await newUser()
            await ok(c.post('/api/user/address', { address: ' 1 ถนนสุขุมวิท ' }))
            assert.equal((await dbQuery(DB, 'SELECT address FROM user WHERE id = ?', [c.id]))[0].address, '1 ถนนสุขุมวิท')
            assert.equal((await ok(c.get('/api/user/cart'))).address, '1 ถนนสุขุมวิท')
            for (const address of [undefined, '', '  ', 5, {}, 'ก'.repeat(192)]) {
                await fails(c.post('/api/user/address', { address }), 400)
            }
        })
    })

    describe('คำสั่งซื้อ', () => {
        test('เปลี่ยนที่อยู่หลังสั่งซื้อ -> คำสั่งซื้อเดิมยังส่งที่เดิม', async () => {
            const c = await newUser()
            await ok(c.post('/api/user/address', { address: 'บ้านเก่า' }))
            const order = await buy(c, await newProduct())
            await ok(c.post('/api/user/address', { address: 'บ้านใหม่' }))
            assert.equal((await ok(c.get('/api/user/order'))).orders[0].address, 'บ้านเก่า')
            assert.equal((await ok(admin.get('/api/admin/orders'))).find((o) => o.id === order.id).address, 'บ้านเก่า')
        })
        test('ลูกค้าเห็นเฉพาะของตัวเอง admin เห็นทั้งหมด', async () => {
            const [a, b] = [await newUser(), await newUser()]
            const p = await newProduct()
            const order = await buy(a, p, 2)
            const mine = (await ok(a.get('/api/user/order'))).orders
            assert.deepEqual(mine.map((o) => o.id), [order.id])
            assert.equal(mine[0].products[0].count, 2)
            assert.deepEqual((await ok(b.get('/api/user/order'))).orders, [])
            const seen = (await ok(admin.get('/api/admin/orders'))).find((o) => o.id === order.id)
            assert.equal(seen.orderedBy.email, a.email)
            assert.equal('password' in seen.orderedBy, false)
        })
        test('ยกเลิก: คืนเงินและสต็อก แล้ว admin เปลี่ยนสถานะต่อไม่ได้ / ของคนอื่น -> 404', async () => {
            const [a, b] = [await newUser(), await newUser()]
            const p = await newProduct({ quantity: 5 })
            const order = await buy(a, p, 2)
            await fails(b.post(`/api/user/order/${order.id}/cancel`, {}), 404)
            const done = await ok(a.post(`/api/user/order/${order.id}/cancel`, {}))
            assert.equal(done.order.status, 'refunded')
            assert.equal(stripe.refundsFor(order.stripePayment).length, 1)
            assert.equal((await ok(client().get(`/api/product/${p.id}`))).quantity, 5)
            await fails(a.post(`/api/user/order/${order.id}/cancel`, {}), 400)
            await fails(admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Completed' }), 400)
        })
        test('admin ยกเลิก: คืนเงินและสต็อกครั้งเดียว แจ้งลูกค้า แม้กดซ้ำหรือชนกับลูกค้ากดพร้อมกัน', async () => {
            const a = await newUser()
            const p = await newProduct({ quantity: 5 })
            const order = await buy(a, p, 2)
            const cancel = (o) => admin.put('/api/admin/order-status', { orderId: o.id, orderStatus: 'Cancelled' })
            await ok(admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Processing' }))
            const done = await ok(cancel(order))
            assert.equal(done.orderStatus, 'Cancelled')
            assert.equal(done.status, 'refunded')
            await ok(cancel(order))
            assert.equal(stripe.refundsFor(order.stripePayment).length, 1)
            const after = await ok(client().get(`/api/product/${p.id}`))
            assert.deepEqual([after.quantity, after.sold], [5, 0])
            const { notifications } = await ok(a.get('/api/user/notifications'))
            assert.equal(notifications.length, 2)
            assert.match(notifications[0].message, /คืนเงิน/)
            await fails(admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Processing' }), 400)

            const second = await buy(a, p, 1)
            await Promise.all([cancel(second), a.post(`/api/user/order/${second.id}/cancel`, {}), cancel(second)])
            assert.equal(stripe.refundsFor(second.stripePayment).length, 1)
            assert.equal((await ok(client().get(`/api/product/${p.id}`))).quantity, 5)
        })
        test('admin ยกเลิกแต่ Stripe คืนเงินไม่ผ่าน -> 502 และทุกอย่างคงเดิม', async () => {
            const a = await newUser()
            const p = await newProduct({ quantity: 5 })
            const order = await buy(a, p, 2)
            stripe.intents.get(order.stripePayment).latest_charge = null // Stripe หาการชำระไม่พบ
            await fails(admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Cancelled' }), 502)
            const [mine] = (await ok(a.get('/api/user/order'))).orders
            assert.deepEqual([mine.orderStatus, mine.status], ['Not Process', 'succeeded'])
            assert.equal((await ok(client().get(`/api/product/${p.id}`))).quantity, 3)
            assert.equal((await ok(a.get('/api/user/notifications'))).unread, 0)
        })
        test('เปลี่ยนสถานะ -> ลูกค้าได้แจ้งเตือนครั้งเดียว อ่านแล้วนับใหม่', async () => {
            const [a, b] = [await newUser(), await newUser()]
            const order = await buy(a, await newProduct())
            await ok(admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Processing' }))
            await ok(admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Processing' })) // ซ้ำ ไม่แจ้งอีก
            await ok(admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Completed' }))
            await fails(a.post(`/api/user/order/${order.id}/cancel`, {}), 400)
            const box = await ok(a.get('/api/user/notifications'))
            assert.equal(box.unread, 2)
            await ok(b.post('/api/user/notifications/read', { id: box.notifications[0].id })) // อ่านแทนคนอื่นไม่ได้
            assert.equal((await ok(a.get('/api/user/notifications'))).unread, 2)
            await ok(a.post('/api/user/notifications/read', { id: box.notifications[0].id }))
            assert.equal((await ok(a.get('/api/user/notifications'))).unread, 1)
            await ok(a.post('/api/user/notifications/read', {}))
            assert.equal((await ok(a.get('/api/user/notifications'))).unread, 0)
            await fails(admin.put('/api/admin/order-status', { orderId: order.id, orderStatus: 'Lost' }), 400)
            await fails(admin.put('/api/admin/order-status', { orderId: 999999, orderStatus: 'Completed' }), 404)
            await fails(admin.put('/api/admin/order-status', { orderId: 'x', orderStatus: 'Completed' }), 404)
        })
    })

    describe('สต็อก / แจ้งเตือนเมื่อมีของ / รายการโปรด', () => {
        test('ของใกล้หมดขึ้นเตือนตามเกณฑ์ของแต่ละสินค้า (0 = ไม่เตือน)', async () => {
            const low = await newProduct({ quantity: 2, lowStockThreshold: 3 })
            const quiet = await newProduct({ quantity: 0, lowStockThreshold: 0 })
            const ids = (await ok(admin.get('/api/admin/low-stock'))).map((p) => p.id)
            assert.ok(ids.includes(low.id))
            assert.ok(!ids.includes(quiet.id))
        })
        test('กดรอของ -> เติมสต็อกแล้วได้แจ้งเตือนและเลิกรอ', async () => {
            const c = await newUser()
            const p = await newProduct({ quantity: 0 })
            const url = `/api/user/restock-alert/${p.id}`
            assert.equal((await ok(c.get(url))).subscribed, false)
            await ok(c.post(url, { subscribe: true }))
            await ok(c.post(url, { subscribe: true })) // กดซ้ำได้
            assert.equal((await ok(c.get(url))).subscribed, true)
            await ok(c.post(url, { subscribe: false }))
            assert.equal((await ok(c.get(url))).subscribed, false)
            await ok(c.post(url, {}))
            await ok(admin.put(`/api/product/${p.id}`, productBody({ quantity: 4 })))
            assert.equal((await ok(c.get(url))).subscribed, false)
            assert.deepEqual((await ok(c.get('/api/user/notifications'))).notifications.map((n) => n.type), ['restock'])
            await fails(c.post(url, {}), 400) // ยังมีของ
            await fails(c.post('/api/user/restock-alert/999999', {}), 404)
        })
        test('รายการโปรด: เพิ่ม กดซ้ำ เอาออก แยกตามผู้ใช้', async () => {
            const [a, b] = [await newUser(), await newUser()]
            const p = await newProduct()
            await ok(a.post(`/api/user/wishlist/${p.id}`, { liked: true }))
            await ok(a.post(`/api/user/wishlist/${p.id}`, { liked: true }))
            assert.deepEqual((await ok(a.get('/api/user/wishlist'))).map((x) => x.id), [p.id])
            assert.deepEqual(await ok(b.get('/api/user/wishlist')), [])
            await ok(a.post(`/api/user/wishlist/${p.id}`, { liked: false }))
            assert.deepEqual(await ok(a.get('/api/user/wishlist')), [])
            await fails(a.post('/api/user/wishlist/999999', { liked: true }), 404)
        })
    })

    // ---------------------------------------------------------------------------
    describe('คูปอง', () => {
        test('admin: สร้าง แก้ ปิด ลบ', async () => {
            const c = await newCoupon('crud10', { maxDiscount: 50 })
            assert.equal(c.code, 'CRUD10')
            await fails(admin.post('/api/admin/coupons', { code: 'CRUD10', type: 'percent', value: 5 }), 400) // ซ้ำ
            assert.equal((await ok(admin.put(`/api/admin/coupons/${c.id}`, { value: 20 }))).value, 20)
            assert.equal((await ok(admin.put(`/api/admin/coupons/${c.id}`, { isActive: false }))).isActive, false)
            assert.ok((await ok(admin.get('/api/admin/coupons'))).some((x) => x.id === c.id))
            assert.ok(!(await ok(client().get('/api/coupons'))).some((x) => x.id === c.id))
            await ok(admin.del(`/api/admin/coupons/${c.id}`))
            await fails(admin.del(`/api/admin/coupons/${c.id}`), 404)
            await fails(admin.put(`/api/admin/coupons/${c.id}`, { value: 5 }), 404)
        })
        test('ข้อมูลคูปองผิด -> 400', async () => {
            const bad = [
                { code: 'ab' }, { code: 'มีภาษาไทย' }, { value: 0 }, { value: 101 }, { value: 'x' }, { minOrder: -1 }, { usageLimit: 'x' },
                { expiresAt: 'เมื่อวาน' }, { startsAt: '2030-01-02', expiresAt: '2030-01-01' }, { description: 'x'.repeat(192) },
            ]
            for (const extra of bad) {
                await fails(admin.post('/api/admin/coupons', { code: 'BADONE', type: 'percent', value: 10, ...extra }), 400)
            }
        })
        test('เก็บคูปอง -> อยู่ในกระเป๋า บอกว่าใช้กับยอดนี้ได้ไหม', async () => {
            const c = await newUser()
            const coupon = await newCoupon('MIN500', { type: 'fixed', value: 100, minOrder: 500 })
            const hidden = await newCoupon('HIDDEN', { isPublic: false })
            const center = async () => (await ok(c.get('/api/user/coupons/center'))).find((x) => x.id === coupon.id)
            assert.equal((await center()).collected, false)
            await ok(c.post(`/api/user/coupons/${coupon.id}/collect`, {}))
            await ok(c.post(`/api/user/coupons/${coupon.id}/collect`, {})) // กดซ้ำไม่เพิ่ม
            assert.equal((await center()).collected, true)
            const mine = async (subtotal) => ok(c.get(`/api/user/coupons?subtotal=${subtotal}`))
            assert.equal((await mine(400)).length, 1)
            assert.equal((await mine(400))[0].usable, false)
            assert.equal((await mine(600))[0].discount, 100)
            assert.equal((await ok(c.get('/api/user/coupons')))[0].status, 'ready')
            await fails(c.get('/api/user/coupons?subtotal=abc'), 400)
            await fails(c.post(`/api/user/coupons/${hidden.id}/collect`, {}), 400)
            await fails(c.post('/api/user/coupons/999999/collect', {}), 400)
        })
        test('ใช้โค้ดกับตะกร้า: หักตามเพดาน ถอดได้ และใช้เกินสิทธิ์ไม่ได้', async () => {
            const c = await newUser()
            const p = await newProduct({ price: 1000 })
            await newCoupon('CAP50', { value: 20, maxDiscount: 50, perUserLimit: 1 })
            await fails(c.post('/api/user/cart/coupon', { code: 'CAP50' }), 400) // ตะกร้าว่าง
            await fillCart(c, p)
            await fails(c.post('/api/user/cart/coupon', {}), 400)
            await fails(c.post('/api/user/cart/coupon', { code: 'NOPE' }), 400)
            assert.equal((await ok(c.post('/api/user/cart/coupon', { code: ' cap50 ' }))).total, 950)
            await ok(c.del('/api/user/cart/coupon'))
            assert.equal((await ok(c.get('/api/user/cart'))).total, 1000)

            await ok(c.post('/api/user/cart/coupon', { code: 'CAP50' }))
            const { clientSecret } = await ok(c.post('/api/user/create-payment-intent', {}))
            const id = clientSecret.split('_secret')[0]
            assert.equal(stripe.intents.get(id).amount, 95000)
            stripe.succeed(id)
            assert.equal((await ok(c.post('/api/user/order', { paymentIntent: { id } }))).order.discount, 50)
            await fillCart(c, p)
            await fails(c.post('/api/user/cart/coupon', { code: 'CAP50' }), 400)
        })
        test('คูปองถูกปิดหลังใส่ตะกร้า -> ถอดออกและบอกเหตุผล', async () => {
            const c = await newUser()
            const coupon = await newCoupon('CLOSING')
            await fillCart(c, await newProduct())
            await ok(c.post('/api/user/cart/coupon', { code: 'CLOSING' }))
            await ok(admin.put(`/api/admin/coupons/${coupon.id}`, { isActive: false }))
            const cart = await ok(c.get('/api/user/cart'))
            assert.ok(cart.couponError)
            assert.equal(cart.total, cart.cartTotal)
            assert.equal((await ok(c.get('/api/user/cart'))).couponError, null)
        })
    })

    describe('แบนเนอร์', () => {
        test('สร้าง แก้ เปลี่ยนรูป ปิด ลบ (รูปเก่าบน Cloudinary ถูกลบตาม)', async () => {
            const p = await newProduct()
            const b = await ok(admin.post('/api/admin/banners', { title: 'โปรใหม่', subtitle: 's', productId: p.id, image: image('b1') }))
            assert.equal(b.product.id, p.id)
            assert.ok((await ok(client().get('/api/banners'))).some((x) => x.id === b.id))
            await ok(admin.put(`/api/admin/banners/${b.id}`, { title: 'แก้ชื่อ' }))
            assert.ok(!cloud.destroyed.includes('b1')) // ไม่เปลี่ยนรูป = ไม่ลบรูป
            const changed = await ok(admin.put(`/api/admin/banners/${b.id}`, { image: image('b2') }))
            assert.equal(changed.title, 'แก้ชื่อ')
            assert.equal(changed.publicId, 'b2')
            assert.ok(cloud.destroyed.includes('b1'))
            await ok(admin.put(`/api/admin/banners/${b.id}`, { isActive: false }))
            assert.ok(!(await ok(client().get('/api/banners'))).some((x) => x.id === b.id))
            assert.ok((await ok(admin.get('/api/admin/banners'))).some((x) => x.id === b.id))
            await ok(admin.del(`/api/admin/banners/${b.id}`))
            assert.ok(cloud.destroyed.includes('b2'))
            await fails(admin.del(`/api/admin/banners/${b.id}`), 404)
            await fails(admin.put(`/api/admin/banners/${b.id}`, { title: 'x' }), 404)
        })
        test('ข้อมูลแบนเนอร์ผิด -> 400', async () => {
            const bad = [
                { title: '' }, { title: 'x'.repeat(121) }, { subtitle: 'x'.repeat(201) }, { image: undefined }, { image: {} },
                { image: { secure_url: {}, public_id: 'x' } }, { productId: 'x' }, { productId: 999999 },
            ]
            for (const extra of bad) {
                await fails(admin.post('/api/admin/banners', { title: 'ok', image: image('bad'), ...extra }), 400)
            }
        })
    })

    test('ทุกเส้นใน routes/ ถูกเรียกในไฟล์นี้', () => {
        assert.deepEqual(ROUTES.map(keyOf).filter((k) => !called.has(k)), [])
    })
})
