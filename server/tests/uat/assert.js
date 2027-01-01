// ตัวช่วยตรวจหน้าจอ: รอจนเป็นจริงภายในเวลาที่กำหนด ไม่งั้นแจ้งค่าที่เจอ
const assert = require('node:assert/strict')

async function until(read, ok, label, timeout = 6000) {
    const end = Date.now() + timeout
    let value
    do {
        value = await read()
        if (ok(value)) return value
        await new Promise((r) => setTimeout(r, 80))
    } while (Date.now() < end)
    assert.fail(`${label} — ที่เจอ: ${JSON.stringify(value)}`)
}

const sees = (page, text, { exact = false } = {}) => page.getByText(text, { exact }).filter({ visible: true }).first().waitFor()
const notSees = (page, text) => until(() => page.getByText(text).filter({ visible: true }).count(), (n) => n === 0, `ไม่ควรเห็น "${text}"`)
// ข้อความแจ้งเตือนมุมจอ
const toast = (page, text) => page.locator('.Toastify__toast').filter({ hasText: text }).first().waitFor()
const noToast = async (page, text) => assert.equal(await page.locator('.Toastify__toast').filter({ hasText: text }).count(), 0, `ไม่ควรมีข้อความ "${text}"`)
const at = (page, path) => until(() => { const u = new URL(page.url()); return decodeURIComponent(u.pathname + u.search) }, (v) => (path instanceof RegExp ? path.test(v) : v === path), `ควรอยู่หน้า ${path}`)
const count = (locator, n, label) => until(() => locator.count(), (v) => v === n, `${label} ควรมี ${n}`)
const equal = (read, expected, label) => until(read, (v) => v === expected, `${label} ควรเป็น ${JSON.stringify(expected)}`)
const button = (scope, name, exact = true) => scope.getByRole('button', { name, exact }).filter({ visible: true }).first()
const card = (page, title) => page.locator('.pc').filter({ has: page.getByRole('link', { name: title, exact: true }) })
// ไม่มีส่วนที่ล้นจอแนวนอน
const fits = async (page, label) => {
    const [content, view] = await page.evaluate(() => [Math.max(document.documentElement.scrollWidth, ...[...document.querySelectorAll('main')].map((m) => (m.scrollWidth > m.clientWidth ? m.scrollWidth + innerWidth : 0))), innerWidth])
    assert.ok(content <= view + 1, `${label} ล้นจอ: กว้าง ${content} จอ ${view}`)
}

module.exports = { assert, until, sees, notSees, toast, noToast, at, count, equal, button, card, fits }
