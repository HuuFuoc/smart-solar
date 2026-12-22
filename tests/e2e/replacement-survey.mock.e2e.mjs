// E2E mua thiết bị thay thế không khảo sát lại trên trình duyệt thật (Chromium, Vite dev) với BACKEND GIẢ LẬP
// (tests/e2e/support/replacement-survey-backend.mjs, mô phỏng luật của backend dc7dc5a). Kiểm:
// - lần mua mới ở buổi kiểm tra đã báo cáo: bắt xác nhận có cần thay đổi không (không chọn sẵn), gửi `changesRequired`, 409 cần khảo sát
//   mới thì hiện lý do và không mở gì, thành công thì sang thẳng báo giá bằng mã yêu cầu khảo sát (không lịch, không ảnh mới)
// - lần mua cũ còn chờ lịch: một nút dùng biên bản khảo sát gốc chỉ gửi `changesRequired: []`; có thay đổi hoặc 409 thì khảo sát đầy đủ
//   trên cùng lịch; thành công thì sang báo giá, lịch đóng (CANCELLED) không hiện là bị huỷ
// - desktop và điện thoại không tràn ngang
// Đây là test với API GIẢ LẬP: không thay cho kiểm với backend thật.
//   node --test tests/e2e/replacement-survey.mock.e2e.mjs          (ảnh chụp màn: E2E_SCREENSHOT_DIR=...)
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import {
  APPOINTMENT,
  ASSET,
  NEW_SURVEY_REQUEST,
  SURVEY_REQUEST,
  TECH,
  VISIT,
  startReplacementSurveyBackend,
} from './support/replacement-survey-backend.mjs'

const SHOTS = process.env.E2E_SCREENSHOT_DIR ?? join(tmpdir(), 'replacement-survey-e2e')
const TIMEOUT = { timeout: 180_000 }
const COMPAT = `/technicians/me/appointments/${APPOINTMENT}/onsite-survey/replacement-compatibility`
const PURCHASE = `/technicians/me/after-sales/visits/${VISIT}/damaged-devices/${ASSET}/replacement-purchase`
const DESKTOP = { width: 1366, height: 900 }
const PHONE = { width: 390, height: 844 }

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

async function session(viewport = DESKTOP) {
  const context = await browser.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', viewport })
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
const posts = (mock, path) => mock.requests.filter((r) => r.method === 'POST' && r.path === path)
const noHorizontalScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)

async function openJob(page) {
  await page.goto(`${baseUrl}/tech/jobs/${APPOINTMENT}`, { timeout: 120_000 })
  await page.getByRole('heading', { name: 'Biên bản khảo sát của công trình hiện hữu' }).waitFor()
}

async function openVisit(page) {
  await page.goto(`${baseUrl}/tech/after-sales/${VISIT}`, { timeout: 120_000 })
  await page.getByText('JA Solar JAM72S30', { exact: false }).first().waitFor()
}

const skip = process.env.E2E_SKIP_MOCK ? 'E2E_SKIP_MOCK' : false

describe('mua thiết bị thay thế không khảo sát lại (API giả lập, dc7dc5a)', { skip, concurrency: 1 }, () => {
  before(async () => {
    mkdirSync(SHOTS, { recursive: true })
    browser = await chromium.launch({ channel: 'chromium' })
  })
  after(async () => {
    await browser?.close()
  })

  describe('lần mua mới ở buổi kiểm tra đã báo cáo', () => {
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

    test('1. buổi đã báo cáo vẫn mời mua; không chọn sẵn, chưa trả lời thì không gửi', TIMEOUT, async () => {
      const { page, errors } = tech
      await openVisit(page)
      await page.getByRole('button', { name: 'Khách đồng ý mua' }).click()
      for (const radio of await page.locator('input[type="radio"]').all()) assert.equal(await radio.isChecked(), false)
      await page.getByRole('button', { name: 'Ghi khách đồng ý' }).click()
      await page.getByText(/Xác nhận: thiết bị thay thế không cần thay đổi/).waitFor()
      assert.equal(posts(mock, PURCHASE).length, 0)
      await shot(page, '1-purchase-confirmation')
      assert.deepEqual(errors, [])
    })

    test('2. có thay đổi: backend 409 cần khảo sát mới, hiện lý do, không mở gì', TIMEOUT, async () => {
      const { page } = tech
      await page.getByText('Có thay đổi', { exact: true }).click()
      await page.getByText('Kết cấu, giá đỡ hoặc vị trí lắp').click()
      await page.getByRole('button', { name: 'Ghi khách đồng ý' }).click()
      await page.getByRole('button', { name: 'Khách đồng ý, mở mua' }).click()
      await page.getByText('Cần khảo sát mới, chưa mở mua').waitFor()
      await page.getByText('Thiết bị thay thế cần thay đổi kết cấu, giá đỡ hoặc vị trí lắp.').waitFor()
      const sent = posts(mock, PURCHASE)
      assert.equal(sent.length, 1)
      assert.deepEqual(sent[0].body.changesRequired, ['STRUCTURAL'])
      assert.equal(mock.state.purchase, null)
    })

    test('3. xác nhận không cần thay đổi: mở mua, sang thẳng báo giá theo mã yêu cầu khảo sát', TIMEOUT, async () => {
      const { page, errors } = tech
      await page.getByRole('button', { name: 'Khách đồng ý mua' }).click()
      await page.getByText('Thiết bị thay thế không cần thay đổi kết cấu, đấu nối điện hay cấu hình hệ thống').click()
      await page.getByRole('button', { name: 'Ghi khách đồng ý' }).click()
      await page.getByText(/Khách đã đồng ý mua thiết bị mới\?.*dùng biên bản khảo sát gốc/).waitFor()
      await page.getByRole('button', { name: 'Khách đồng ý, mở mua' }).click()
      // Thiết bị tải lại thành Đang mua: dòng thiết bị dẫn thẳng tới báo giá
      await page.getByText('Đã mở mua thiết bị thay thế.', { exact: true }).waitFor()
      await page.getByText('Đang mua thiết bị thay thế').waitFor()
      const sent = posts(mock, PURCHASE).at(-1).body
      assert.deepEqual(sent, { itemId: sent.itemId, customerAgreed: true, note: null, changesRequired: [] })
      // Không có lịch, không ảnh mới, không màn xác nhận tương thích
      assert.equal(await page.getByText('Mở khảo sát mua thiết bị').count(), 0)
      assert.equal(mock.requests.filter((r) => r.path.includes('/files')).length, 0)
      await shot(page, '3-purchase-opened')

      await page.getByRole('link', { name: 'Lập báo giá thiết bị thay thế' }).first().click()
      await page.waitForURL(`**/tech/after-sales/replacement-purchases/${NEW_SURVEY_REQUEST}?buoi=${VISIT}`)
      await page.getByText('Báo giá mua thiết bị thay thế bắt đầu trống', { exact: false }).waitFor()
      await page.getByText('Kế thừa biên bản khảo sát gốc, không khảo sát lại').waitFor()
      assert.equal(await page.getByText('Gói dịch vụ đi kèm').count(), 0)
      assert.equal(await page.getByText('Chưa có lịch').count(), 0)
      await shot(page, '3-quotation')
      assert.deepEqual(errors, [])
    })

    test('4. bấm lại sau khi đã mở: không mở thêm, vẫn dẫn tới báo giá', TIMEOUT, async () => {
      const { page } = tech
      await openVisit(page)
      await page.getByText('Đang mua thiết bị thay thế').waitFor()
      await page.getByRole('link', { name: 'Lập báo giá thiết bị thay thế' }).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Khách đồng ý mua' }).count(), 0)
    })

    test('5. điện thoại: buổi hẹn và trang báo giá không tràn ngang', TIMEOUT, async () => {
      const phone = await session(PHONE)
      try {
        await openVisit(phone.page)
        assert.equal(await noHorizontalScroll(phone.page), true)
        await shot(phone.page, '5-phone-visit')
        await phone.page.goto(`${baseUrl}/tech/after-sales/replacement-purchases/${NEW_SURVEY_REQUEST}?buoi=${VISIT}`)
        await phone.page.getByText('Báo giá mua thiết bị thay thế bắt đầu trống', { exact: false }).waitFor()
        assert.equal(await noHorizontalScroll(phone.page), true)
        await shot(phone.page, '5-phone-quotation')
        assert.deepEqual(phone.errors, [])
      } finally {
        await phone.close()
      }
    })
  })

  describe('lần mua cũ còn chờ lịch khảo sát (awaitsSurvey)', () => {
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
      '6. biên bản gốc chỉ đọc, không chọn sẵn; có thay đổi thì khảo sát đầy đủ mà không gửi gì',
      TIMEOUT,
      async () => {
        const { page, errors } = tech
        await openJob(page)
        await page.getByText('Mái tôn dốc hai mặt').waitFor()
        for (const radio of await page.locator('input[type="radio"]').all())
          assert.equal(await radio.isChecked(), false)
        assert.equal(await page.getByRole('button', { name: 'Dùng biên bản khảo sát gốc' }).isDisabled(), true)
        // Không còn ba tiêu chí, ảnh mới hay ghi chú
        assert.equal(await page.locator('input[type="file"]').count(), 0)
        assert.equal(await page.locator('input[name="replacement-fireSafetySuitability"]').count(), 0)
        await shot(page, '6-legacy-confirm')

        await page.getByText('Có thay đổi', { exact: true }).click()
        await page.getByText('Đấu nối điện, dây dẫn hoặc thiết bị bảo vệ').click()
        await page.getByRole('button', { name: 'Khảo sát đầy đủ' }).click()
        await page.getByText('Thiết bị thay thế cần thay đổi đấu nối điện.').waitFor()
        await page.getByRole('button', { name: 'Bắt đầu khảo sát' }).waitFor()
        assert.equal(posts(mock, COMPAT).length, 0)
        assert.deepEqual(errors, [])
      },
    )

    test('7. 409 cần khảo sát lại: hiện lý do, khảo sát đầy đủ trên cùng lịch, không ghi gì', TIMEOUT, async () => {
      const { page } = tech
      mock.state.rejectNext = ['CRITERION_NOT_SUITABLE']
      await openJob(page)
      await page.getByText('Thiết bị thay thế không cần thay đổi kết cấu, đấu nối điện hay cấu hình hệ thống').click()
      await page.getByRole('button', { name: 'Dùng biên bản khảo sát gốc' }).click()
      await page.getByText('Có tiêu chí được đánh giá không phù hợp: cần khảo sát lại tại công trình.').waitFor()
      await page.getByRole('button', { name: 'Bắt đầu khảo sát' }).waitFor()
      assert.equal(posts(mock, COMPAT).length, 1)
      assert.deepEqual(posts(mock, COMPAT)[0].body, { changesRequired: [] })
      assert.equal(mock.state.appointmentStatus, 'ACCEPTED')
    })

    test('8. một chạm dùng biên bản gốc: sang báo giá; lịch đóng không hiện là bị huỷ', TIMEOUT, async () => {
      const { page, errors } = tech
      await openJob(page)
      await page.getByText('Thiết bị thay thế không cần thay đổi kết cấu, đấu nối điện hay cấu hình hệ thống').click()
      await page.getByRole('button', { name: 'Dùng biên bản khảo sát gốc' }).click()
      await page.waitForURL(`**/tech/after-sales/replacement-purchases/${SURVEY_REQUEST}`)
      await page.getByText('Báo giá mua thiết bị thay thế bắt đầu trống', { exact: false }).waitFor()
      assert.deepEqual(posts(mock, COMPAT).at(-1).body, { changesRequired: [] })
      assert.equal(mock.state.appointmentStatus, 'CANCELLED')
      await shot(page, '8-legacy-quotation')

      // Mở lại lịch: không còn mẫu, không ghi Đã huỷ, dẫn sang báo giá
      await page.goto(`${baseUrl}/tech/jobs/${APPOINTMENT}`)
      await page.getByRole('heading', { name: 'Không khảo sát lại' }).waitFor()
      assert.equal(await page.getByText('Đã huỷ', { exact: true }).count(), 0)
      assert.equal(await page.getByRole('button', { name: 'Dùng biên bản khảo sát gốc' }).count(), 0)
      await page.getByRole('link', { name: 'Lập báo giá thiết bị thay thế' }).click()
      await page.waitForURL(`**/tech/after-sales/replacement-purchases/${SURVEY_REQUEST}`)
      await shot(page, '8-legacy-closed-job')
      assert.deepEqual(errors, [])
      assert.deepEqual(
        mock.unknown.filter((u) => u.includes('replacement')),
        [],
      )
    })
  })

  describe('lần mua cũ mà biên bản gốc không dùng lại được', () => {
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

    test('9. hiện lý do và khảo sát đầy đủ ngay trên cùng lịch', TIMEOUT, async () => {
      const { page, errors } = tech
      await page.goto(`${baseUrl}/tech/jobs/${APPOINTMENT}`, { timeout: 120_000 })
      await page.getByText(/Biên bản khảo sát gốc thiếu số đo hoặc tiêu chí bắt buộc/).waitFor()
      await page.getByRole('button', { name: 'Bắt đầu khảo sát' }).click()
      await page.getByText('Khảo sát đầy đủ trên lịch này').waitFor()
      assert.ok(mock.requests.some((r) => r.method === 'POST' && r.path.endsWith('/onsite-survey/start')))
      assert.equal(mock.requests.filter((r) => r.path === COMPAT).length, 0)
      await shot(page, '9-full-survey')
      assert.deepEqual(errors, [])
    })
  })
})
