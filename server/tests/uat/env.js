// สภาพแวดล้อมของ UAT: build หน้าเว็บจริง + server จริง + MySQL ทดสอบ + Stripe/Cloudinary จำลอง + เบราว์เซอร์จริง
const http = require('node:http')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { chromium } = require('playwright-core')
const H = require('../helpers')

const CLIENT_DIR = path.join(__dirname, '..', '..', '..', 'client')
const ADMIN = { email: 'admin@ithub.test', password: 'Admin@1234' }
const PASSWORD = 'Uat-Passw0rd!9'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }

// รูปสินค้าจำลอง: สินค้าสีเดียวบนพื้นขาว (สีตามชื่อไฟล์)
const productSvg = (name) => {
    const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#fff"/><rect x="170" y="110" width="260" height="380" rx="40" fill="hsl(${hue} 55% 42%)"/></svg>`
}

// แทน Stripe.js: ฟอร์มมีช่องเลขบัตรช่องเดียว ผลการจ่ายตัดสินที่ Stripe จำลองฝั่งเทสต์
const STRIPE_STUB = `window.Stripe = function () {
  let secret, input;
  const noop = () => {};
  const element = { on: noop, off: noop, once: noop, update: noop, destroy: noop, unmount: noop,
    mount(node) { input = document.createElement('input'); input.setAttribute('aria-label', 'เลขบัตร'); input.style.cssText = 'width:100%;border:1px solid #ccc;border-radius:12px;padding:12px'; node.appendChild(input); } };
  return { elements(o) { secret = o.clientSecret; return { create: () => element, getElement: () => element, update: noop, fetchUpdates: async () => ({}), submit: async () => ({}), on: noop }; },
    confirmPayment: () => window.__uatPay(secret, input.value), createToken: noop, createPaymentMethod: noop, confirmCardPayment: noop, _registerWrapper: noop, registerAppInfo: noop };
};`

function serveStatic(dir, port) {
    const server = http.createServer((req, res) => {
        const file = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname))
        const found = file.startsWith(dir) && fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(dir, 'index.html')
        res.writeHead(200, { 'content-type': MIME[path.extname(found)] || 'application/octet-stream' })
        fs.createReadStream(found).pipe(res)
    })
    return new Promise((r) => server.listen(port, () => r(server)))
}

async function launchBrowser() {
    const headless = process.env.UAT_HEADED !== '1'
    for (const channel of ['chrome', 'msedge']) {
        try {
            return await chromium.launch({ channel, headless })
        } catch { /* ลองตัวถัดไป */ }
    }
    throw new Error('ไม่พบ Google Chrome หรือ Microsoft Edge ในเครื่อง')
}

async function setup(DB) {
    await H.resetDatabase(DB)
    await H.createAdmin(DB, ADMIN.email, ADMIN.password)
    const [stripe, cloud, apiPort, webPort] = await Promise.all([H.startFakeStripe(), H.startFakeCloudinary(), H.freePort(), H.freePort()])
    const web = `http://localhost:${webPort}`
    const api = `http://localhost:${apiPort}`

    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'ithub-uat-'))
    execFileSync(process.execPath, [path.join(CLIENT_DIR, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], {
        cwd: CLIENT_DIR,
        env: { ...process.env, VITE_API_URL: `${api}/api`, VITE_STRIPE_PUBLISHABLE_KEY: 'pk_test_uat' },
        stdio: ['ignore', 'ignore', 'inherit'],
    })
    const site = await serveStatic(dist, webPort)
    const server = await H.startServer({
        PORT: String(apiPort), DATABASE_URL: DB, SECRET: 'uat-secret', CLIENT_URL: web,
        STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_API_BASE: stripe.url, TRUST_PROXY: 'false', LOGIN_MAX_TRIES: '5', LOGIN_MAX_TRIES_IP: '100',
        ...cloud.env,
    })
    const browser = await launchBrowser()

    const db = (sql, params) => H.dbQuery(DB, sql, params)
    const apiClient = () => H.makeClient(api, { origin: web })
    const admin = apiClient()
    admin.user = (await admin.login(ADMIN.email, ADMIN.password)).data.payload

    const env = { web, api, db, stripe, cloud, admin, ADMIN, PASSWORD, problems: [], pages: [] }

    let seq = 0
    env.uniq = (prefix) => `${prefix}${++seq}`
    // ลูกค้าใหม่ (สมัครและ login ผ่าน API แล้ว)
    env.newUser = async () => {
        const c = apiClient()
        c.email = `${env.uniq('buyer')}@ithub.test`
        await c.post('/api/register', { email: c.email, password: PASSWORD })
        c.user = (await c.login(c.email, PASSWORD)).data.payload
        return c
    }
    const categories = new Map()
    env.category = async (name) => {
        if (!categories.has(name)) categories.set(name, (await admin.post('/api/category', { name })).data.id)
        return categories.get(name)
    }
    env.product = async ({ title, price = 1000, quantity = 20, category = 'ทั่วไป', images = 1, lowStockThreshold = 5 } = {}) => {
        const name = title || env.uniq('สินค้าทดสอบ ')
        const key = env.uniq('img')
        const r = await admin.post('/api/product', {
            title: name, description: `รายละเอียดของ ${name}`, price, quantity, lowStockThreshold, categoryId: await env.category(category),
            images: Array.from({ length: images }, (_, i) => ({ asset_id: 'a', public_id: `${key}-${i}`, url: `https://images.test/${key}-${i}.svg`, secure_url: `https://images.test/${key}-${i}.svg` })),
        })
        if (r.status !== 200) throw new Error(JSON.stringify(r.data))
        return r.data
    }
    env.read = async (id) => (await db('SELECT * FROM product WHERE id = ?', [id]))[0]
    // คำสั่งซื้อที่จ่ายแล้ว สร้างผ่าน API (ใช้เป็นข้อมูลตั้งต้น)
    env.order = async (c, product, count = 1) => {
        await c.post('/api/user/address', { address: '99 ถนนทดสอบ กรุงเทพฯ 10110' })
        await c.post('/api/user/cart', { cart: [{ id: product.id, count }] })
        const pi = (await c.post('/api/user/create-payment-intent', {})).data.clientSecret.split('_secret')[0]
        stripe.succeed(pi)
        return (await c.post('/api/user/order', { paymentIntent: { id: pi } })).data.order
    }

    // เปิดหน้าต่างใหม่ (แยก cookie กัน) — as: ลูกค้า/admin ที่ login แล้ว, ไม่ส่ง = ผู้เยี่ยมชม
    env.open = async (url, { as, mobile, carts = [] } = {}) => {
        const context = await browser.newContext({
            locale: 'th-TH', timezoneId: 'Asia/Bangkok', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'],
            viewport: mobile ? { width: 375, height: 812 } : { width: 1366, height: 900 }, hasTouch: !!mobile,
        })
        await context.route((u) => u.hostname !== 'localhost', (route) => {
            const u = new URL(route.request().url())
            if (u.hostname === 'images.test') return route.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: productSvg(u.pathname) })
            if (u.hostname === 'js.stripe.com') return route.fulfill({ contentType: 'text/javascript', body: STRIPE_STUB })
            return route.abort()
        })
        await context.exposeFunction('__uatPay', (secret, card) => {
            const pi = stripe.intents.get(secret.split('_secret')[0])
            if (pi.status === 'succeeded') return { error: { message: 'การชำระเงินนี้เสร็จสมบูรณ์ไปแล้ว' } }
            if (card.replace(/\s/g, '') === '4000000000000002') return { error: { message: 'บัตรของคุณถูกปฏิเสธ' } }
            stripe.succeed(pi.id)
            return { paymentIntent: { id: pi.id, status: 'succeeded' } }
        })
        if (as) {
            const [name, value] = as.cookie.split(/=(.*)/s)
            await context.addCookies([{ name, value, url: api, httpOnly: true, sameSite: 'Lax' }])
        }
        if (as || carts.length) {
            const state = JSON.stringify({ state: { user: as?.user || null, carts }, version: 1 })
            await context.addInitScript((s) => { if (!localStorage.getItem('ecom-store')) localStorage.setItem('ecom-store', s) }, state)
        }
        const page = await context.newPage()
        page.setDefaultTimeout(6000)
        page.on('pageerror', (e) => env.problems.push(`JavaScript error: ${e.message}`))
        page.on('response', (r) => r.status() >= 500 && !page.expects5xx && env.problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`))
        env.pages.push(page)
        await page.goto(web + url)
        return page
    }
    env.closePages = async () => {
        await Promise.all(env.pages.splice(0).map((p) => p.context().close()))
    }
    env.stop = async () => {
        await browser.close()
        await server.stop()
        await new Promise((r) => { site.close(r); site.closeAllConnections() })
        await stripe.close()
        await cloud.close()
        fs.rmSync(dist, { recursive: true, force: true })
    }
    return env
}

module.exports = { setup }
