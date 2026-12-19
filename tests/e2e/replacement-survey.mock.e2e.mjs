// E2E khảo sát rút gọn của lần mua thiết bị thay thế trên trình duyệt thật (Chromium, Vite dev) với BACKEND GIẢ LẬP
// (tests/e2e/support/replacement-survey-backend.mjs, mô phỏng luật của backend 75ce204). Kiểm: biên bản gốc chỉ đọc; không chọn sẵn;
// có thay đổi thì sang khảo sát đầy đủ mà không gửi gì; xác nhận đủ ba tiêu chí và một ảnh rồi sang báo giá trống, không có chỗ chọn
// gói; 409 cần khảo sát lại thì hiện lý do và mở khảo sát đầy đủ trên cùng lịch; biên bản gốc không dùng được thì khảo sát đầy đủ ngay.
// Đây là test với API GIẢ LẬP: không thay cho kiểm với backend thật.
//   node --test tests/e2e/replacement-survey.mock.e2e.mjs          (ảnh chụp màn: E2E_SCREENSHOT_DIR=...)
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { APPOINTMENT, TECH, startReplacementSurveyBackend } from './support/replacement-survey-backend.mjs'

const SHOTS = process.env.E2E_SCREENSHOT_DIR ?? join(tmpdir(), 'replacement-survey-e2e')
const TIMEOUT = { timeout: 180_000 }
const COMPAT = `/technicians/me/appointments/${APPOINTMENT}/onsite-survey/replacement-compatibility`
// JPEG tối thiểu: backend và web nhận loại theo byte đầu
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2048)])

let server
let browser
let baseUrl

async function startVite(mockUrl) {
  process.env.API_PROXY_TARGET = mockUrl
  const vite = await createServer({
    server: { host: '127.0.0.1', port: 3198, strictPort: false, hmr: false, watch: null },
    logLevel: 'error',
  })
  await vite.listen()
  return vite
}

async function session() {
  const context = await browser.newContext({
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    viewport: { width: 1366, height: 900 },
  })
  await context.addInitScript((id) => {
    localStorage.setItem('smart-solar.refresh-token', `rt:${id}`)
    localStorage.setItem('smart-solar.refresh-store', 'local')
  }, TECH.id)
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  return { page, errors, close: () => context.close() }
}

const shot = (page, name) => page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true })
const posts = (mock) => mock.requests.filter((r) => r.method === 'POST' && r.path === COMPAT)

async function openJob(page) {
  await page.goto(`${baseUrl}/tech/jobs/${APPOINTMENT}`, { timeout: 120_000 })
  await page.getByRole('heading', { name: 'Biên bản khảo sát của công trình hiện hữu' }).waitFor()
}

async function assess(page, value = 'Phù hợp') {
  for (const name of [
    'replacement-fireSafetySuitability',
    'replacement-structuralSuitability',
    'replacement-electricalSuitability',
  ])
    await page
      .locator(`input[name="${name}"]`)
      .locator('xpath=..')
      .filter({ has: page.getByText(value, { exact: true }) })
      .click()
}

const skip = process.env.E2E_SKIP_MOCK ? 'E2E_SKIP_MOCK' : false

describe('khảo sát rút gọn mua thiết bị thay thế (API giả lập)', { skip, concurrency: 1 }, () => {
  before(async () => {
    mkdirSync(SHOTS, { recursive: true })
    browser = await chromium.launch({ channel: 'chromium' })
  })
  after(async () => {
    await browser?.close()
  })

  describe('biên bản gốc dùng lại được', () => {
    let mock
    let tech
    before(async () => {
      mock = await startReplacementSurveyBackend()
      server = await startVite(mock.url)
      baseUrl = server.resolvedUrls.local[0].replace(/\/$/, '')
      tech = await session()
    })
    after(async () => {
      await tech?.close()
      await server?.close()
      await mock?.close()
    })

    test(
      '1. biên bản gốc chỉ đọc, không chọn sẵn; có thay đổi thì sang khảo sát đầy đủ mà không gửi gì',
      TIMEOUT,
      async () => {
        const { page, errors } = tech
        await openJob(page)
        await page.getByText('Mua thiết bị thay thế', { exact: true }).first().waitFor()
        await page.getByText('Mái tôn dốc hai mặt').waitFor()
        await page
          .getByText(/serial PAN-2026-007/)
          .first()
          .waitFor()
        for (const radio of await page.locator('input[type="radio"]').all())
          assert.equal(await radio.isChecked(), false)
        assert.equal(await page.getByRole('button', { name: 'Xác nhận tương thích' }).isDisabled(), true)
        await shot(page, '1-confirm-form')

        await page.getByText('Có thay đổi', { exact: true }).click()
        await page.getByText('Đấu nối điện, dây dẫn hoặc thiết bị bảo vệ').click()
        await page.getByRole('button', { name: 'Khảo sát đầy đủ' }).click()
        await page.getByText('Thiết bị thay thế cần thay đổi đấu nối điện.').waitFor()
        await page.getByRole('button', { name: 'Bắt đầu khảo sát' }).waitFor()
        assert.equal(posts(mock).length, 0)
        assert.deepEqual(errors, [])
      },
    )

    test('2. 409 cần khảo sát lại: hiện lý do, mở khảo sát đầy đủ trên cùng lịch, không ghi gì', TIMEOUT, async () => {
      const { page } = tech
      mock.state.rejectNext = ['STRUCTURAL_CHANGE_REQUIRED']
      await openJob(page)
      await page.getByText('Không cần thay đổi gì').click()
      await assess(page)
      await page
        .locator('input[type="file"]')
        .first()
        .setInputFiles({ name: 'vi-tri.jpg', mimeType: 'image/jpeg', buffer: JPEG })
      await page.getByText('Đã tải vi-tri.jpg').waitFor()
      await page.getByRole('button', { name: 'Xác nhận tương thích' }).click()
      await page.getByText('Thiết bị thay thế cần thay đổi kết cấu, giá đỡ hoặc vị trí lắp.').waitFor()
      await page.getByRole('button', { name: 'Bắt đầu khảo sát' }).waitFor()
      assert.equal(posts(mock).length, 1)
      assert.equal(mock.state.confirmed, false)
      assert.equal(mock.state.appointmentStatus, 'ACCEPTED')
    })

    test('3. xác nhận đủ ba tiêu chí và một ảnh: sang báo giá trống, không có chỗ chọn gói', TIMEOUT, async () => {
      const { page, errors } = tech
      await openJob(page)
      await page.getByText('Không cần thay đổi gì').click()
      await assess(page)
      // Thiếu ảnh thì chặn tại chỗ, không gửi
      const before = posts(mock).length
      await page.getByRole('button', { name: 'Xác nhận tương thích' }).click()
      await page.getByText('Chụp một ảnh vị trí lắp thiết bị thay thế.').waitFor()
      assert.equal(posts(mock).length, before)

      await page
        .locator('input[type="file"]')
        .first()
        .setInputFiles({ name: 'vi-tri.jpg', mimeType: 'image/jpeg', buffer: JPEG })
      await page.getByText('Đã tải vi-tri.jpg').waitFor()
      await page.getByLabel('Ghi chú').fill('Cùng thanh ray, cùng cách đấu chuỗi')
      await page.getByRole('button', { name: 'Xác nhận tương thích' }).click()
      await page.getByRole('heading', { name: 'Đã xác nhận thiết bị thay thế lắp được' }).waitFor()

      const sent = posts(mock).at(-1).body
      assert.deepEqual(sent.changesRequired, [])
      assert.equal(sent.fireSafetySuitability, 'SUITABLE')
      assert.equal(sent.structuralSuitability, 'SUITABLE')
      assert.equal(sent.electricalSuitability, 'SUITABLE')
      assert.equal(sent.feasibilityReasons, null)
      assert.equal(sent.evidenceCategory, 'SITE')
      assert.equal(sent.notes, 'Cùng thanh ray, cùng cách đấu chuỗi')
      assert.equal(sent.revision, null)
      assert.ok(sent.evidenceFileId)

      await page.getByText('Báo giá mua thiết bị thay thế bắt đầu trống', { exact: false }).waitFor()
      assert.equal(await page.getByText('Gói dịch vụ đi kèm').count(), 0)
      await shot(page, '3-confirmed-quotation')

      // Mở lại trang: tiếp tục đúng chỗ (đã xác nhận), không hiện lại mẫu
      await page.reload()
      await page.getByRole('heading', { name: 'Đã xác nhận thiết bị thay thế lắp được' }).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Xác nhận tương thích' }).count(), 0)
      assert.deepEqual(errors, [])
      assert.deepEqual(
        mock.unknown.filter((u) => u.includes('replacement')),
        [],
      )
    })
  })

  describe('biên bản gốc không dùng lại được', () => {
    let mock
    let tech
    before(async () => {
      mock = await startReplacementSurveyBackend({ originalUsable: false })
      server = await startVite(mock.url)
      baseUrl = server.resolvedUrls.local[0].replace(/\/$/, '')
      tech = await session()
    })
    after(async () => {
      await tech?.close()
      await server?.close()
      await mock?.close()
    })

    test('4. hiện lý do và khảo sát đầy đủ ngay trên cùng lịch', TIMEOUT, async () => {
      const { page, errors } = tech
      await page.goto(`${baseUrl}/tech/jobs/${APPOINTMENT}`, { timeout: 120_000 })
      await page.getByText(/Biên bản khảo sát gốc thiếu số đo hoặc tiêu chí bắt buộc/).waitFor()
      await page.getByRole('button', { name: 'Bắt đầu khảo sát' }).click()
      await page.getByText('Khảo sát đầy đủ trên lịch này').waitFor()
      assert.ok(mock.requests.some((r) => r.method === 'POST' && r.path.endsWith('/onsite-survey/start')))
      assert.equal(mock.requests.filter((r) => r.path === COMPAT).length, 0)
      await shot(page, '4-full-survey')
      assert.deepEqual(errors, [])
    })
  })
})
