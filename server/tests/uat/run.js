// UAT: เปิดเบราว์เซอร์จริงแล้วใช้งานร้านเหมือนลูกค้าและ admin จากนั้นเขียนรายงานลง docs/UAT.md
//   TEST_DATABASE_URL="mysql://root:password@localhost:3306/ecom_test" npm run test:uat
//   เลือกบางข้อ: npm run test:uat -- C32 A04     ดูเบราว์เซอร์ทำงาน: UAT_HEADED=1
const fs = require('node:fs')
const path = require('node:path')
const { setup } = require('./env')
const { fixed, limits } = require('./findings')

const DB = process.env.TEST_DATABASE_URL
if (!DB) {
    console.error('ตั้ง TEST_DATABASE_URL ก่อน (ดู README หัวข้อ "การทดสอบ")')
    process.exit(1)
}
const ROOT = path.join(__dirname, '..', '..', '..')
const SHOTS = path.join(__dirname, 'failures')
const only = process.argv.slice(2).map((id) => id.toUpperCase())
const cases = [...require('./customer'), ...require('./admin')]

const cell = (text) => String(text).replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/\s*\n\s*/g, ' ')
const MARK = { pass: 'ผ่าน', fail: '**ไม่ผ่าน**', skip: 'ไม่ได้ทดสอบ' }

function report(results, startedAt) {
    const failed = results.filter((r) => r.status === 'fail')
    const steps = results.flatMap((r) => r.steps)
    const groups = [...new Set(results.map((r) => r.group))]
    const out = [
        '# รายงาน UAT — IT Hub', '',
        '> ไฟล์นี้สร้างจากการรัน `npm run test:uat` ทุกขั้นตอนด้านล่างคือสิ่งที่เบราว์เซอร์ทำจริง ไม่ต้องแก้ด้วยมือ', '',
        `- ทดสอบเมื่อ: ${startedAt.toLocaleString('th-TH', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Bangkok' })} น.`,
        `- ผล: **ผ่าน ${results.length - failed.length} จาก ${results.length} กรณี** (${steps.filter((s) => s.status === 'pass').length} จาก ${steps.length} ขั้นตอน)`,
        '- สภาพแวดล้อม: หน้าเว็บที่ build จริง, server จริง, MySQL ทดสอบ, Chrome/Edge — Stripe และ Cloudinary เป็นตัวจำลอง',
        '- ทุกกรณีตรวจเพิ่มด้วยว่าไม่มี JavaScript error และ server ไม่ตอบ 5xx', '',
        '## สรุป', '', '| รหัส | กรณีทดสอบ | ผล |', '|---|---|---|',
        ...results.map((r) => `| ${r.id} | ${cell(r.title)} | ${MARK[r.status]} |`), '',
        '## ข้อบกพร่องที่พบและแก้แล้ว', '',
        'พบจากการรัน UAT รอบแรก ผลของแต่ละกรณีในรอบล่าสุดดูได้จากตารางสรุปด้านบน', '',
        '| กรณี | อาการ | การแก้ไข |', '|---|---|---|',
        ...fixed.map((row) => `| ${row.map(cell).join(' | ')} |`), '',
        '## ข้อจำกัดที่ยังไม่ได้แก้', '', ...limits.map((t) => `- ${t}`), '',
        '## ต้องทดสอบด้วยมือกับระบบจริง', '',
        'ตัวจำลองแทนสิ่งเหล่านี้ไม่ได้ ให้ผู้ตรวจรับลองเองก่อนเปิดร้าน', '',
        '- [ ] จ่ายด้วยบัตรทดสอบ `4242 4242 4242 4242` ผ่านฟอร์ม Stripe จริง (test mode) และเห็นยอดใน Stripe Dashboard',
        '- [ ] จ่ายด้วย PromptPay (ถ้าเปิดใช้)',
        '- [ ] ยกเลิกคำสั่งซื้อแล้วเห็นการคืนเงินใน Stripe Dashboard',
        '- [ ] webhook จาก Stripe มาถึง server จริง (ปิดแท็บทันทีหลังจ่าย แล้วคำสั่งซื้อยังเข้า)',
        '- [ ] อัปโหลดและลบรูปสินค้ากับบัญชี Cloudinary จริง',
        '- [ ] เปิดเว็บบน iPhone (Safari) และ Android เครื่องจริง', '',
        'ผู้ตรวจรับ: ______________________  วันที่: ______________', '',
    ]
    for (const g of groups) {
        out.push(`## ${g}`, '')
        for (const r of results.filter((x) => x.group === g)) {
            out.push(`### ${r.id} ${r.title}`, '', `เงื่อนไขก่อนทดสอบ: ${r.pre}`, '', '| # | ขั้นตอน | ผลที่คาดหวัง | ผล |', '|---|---|---|---|')
            r.steps.forEach((s, i) => out.push(`| ${i + 1} | ${cell(s.action)} | ${cell(s.expected)} | ${MARK[s.status]} |`))
            if (r.error) out.push('', `ผลจริง: ${cell(r.error).slice(0, 400)}`)
            out.push('')
        }
    }
    return out.join('\n')
}

;(async () => {
    const startedAt = new Date()
    fs.rmSync(SHOTS, { recursive: true, force: true })
    const env = await setup(DB)
    const results = []
    try {
        for (const c of cases.filter((x) => !only.length || only.includes(x.id))) {
            const result = { ...c, steps: [], status: 'pass' }
            const step = async (action, expected, fn) => {
                const s = { action, expected, status: 'fail' }
                result.steps.push(s)
                await fn()
                s.status = 'pass'
            }
            env.problems.length = 0
            try {
                await c.run(env, step)
                if (env.problems.length) throw new Error(env.problems.join('; '))
            } catch (error) {
                result.status = 'fail'
                result.error = error.message.replace(/\u001b\[\d+m/g, '').split('\nCall log')[0]
                fs.mkdirSync(SHOTS, { recursive: true })
                for (const [i, p] of env.pages.entries()) await p.screenshot({ path: path.join(SHOTS, `${c.id}-${i + 1}.png`) }).catch(() => {})
            }
            await env.closePages()
            results.push(result)
            console.log(`${result.status === 'pass' ? '✔' : '✖'} ${c.id} ${c.title}${result.error ? `\n    ขั้นที่ ${result.steps.length}: ${result.steps.at(-1)?.action}\n    ${result.error.replace(/\n/g, '\n    ')}` : ''}`)
        }
    } finally {
        await env.stop()
    }
    const failed = results.filter((r) => r.status === 'fail').length
    console.log(`\nผ่าน ${results.length - failed} จาก ${results.length} กรณี (${results.reduce((n, r) => n + r.steps.length, 0)} ขั้นตอน)`)
    // รันบางข้อ = กำลังแก้ไข ไม่เขียนทับรายงานเต็ม
    if (!only.length) {
        fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true })
        fs.writeFileSync(path.join(ROOT, 'docs', 'UAT.md'), report(results, startedAt))
    }
    process.exitCode = failed ? 1 : 0
})().catch((error) => {
    console.error(error)
    process.exit(1)
})
