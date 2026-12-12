// E2E ghi serial thiết bị lắp đặt của kỹ thuật viên trên trình duyệt thật (Chromium, Vite dev) với BACKEND GIẢ LẬP
// (tests/e2e/support/installation-serial-backend.mjs, mô phỏng luật của backend main 0ff75df). Không cần tài khoản hay mạng. Kiểm:
// bảng serial theo loại; danh sách serial (chuẩn hoá, lặp trong danh sách chặn tại chỗ); serial đã có trên hệ thống (409, không lưu
// gì); dãy liên tiếp giữ số 0 đứng đầu, sai số chữ số chặn tại chỗ; mất phản hồi rồi bấm lại dùng cùng Idempotency-Key, không ghi
// trùng; hết số hợp đồng chặn trước khi gửi; đổi lô tạm sang serial; báo hoàn thành bị backend chặn vì còn lô chưa serial
// (INSTALLATION_SERIALS_REQUIRED) thì đánh dấu dòng, đổi xong gửi được.
// Đây là test với API GIẢ LẬP: không thay cho kiểm với backend thật.
//   node --test tests/e2e/installation-serials.mock.e2e.mjs          (ảnh chụp màn: E2E_SCREENSHOT_DIR=...)
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { PROJECT, USERS, startInstallationSerialBackend } from './support/installation-serial-backend.mjs'

const SHOTS = process.env.E2E_SCREENSHOT_DIR ?? join(tmpdir(), 'installation-serials-e2e')
const TIMEOUT = { timeout: 180_000 }
const BATCH = `/technicians/me/installation-projects/${PROJECT}/assets/serial-batch`

let mock
let server
let browser
let baseUrl

async function session(user, { mobile = false } = {}) {
  const context = await browser.newContext({
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    ...(mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1366, height: 900 } }),
  })
  await context.addInitScript((id) => {
    localStorage.setItem('smart-solar.refresh-token', `rt:${id}`)
    localStorage.setItem('smart-solar.refresh-store', 'local')
  }, user.id)
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  return { page, errors, close: () => context.close() }
}

const batches = () => mock.requests.filter((r) => r.method === 'POST' && r.path === BATCH)
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true })
const summaryRow = (page, label) =>
  page.locator('section[aria-labelledby="serial-summary"]').getByRole('row').filter({ hasText: label })
const devices = (page) => page.locator('#installed-devices')
const panelCount = () => mock.state.assets.filter((a) => a.assetType === 'PANEL').length

async function openEntry(page, method) {
  const add = page.getByRole('button', { name: 'Ghi thiết bị' })
  if (await add.isVisible()) await add.click()
  if (method)
    await page.getByRole('radiogroup', { name: 'Cách ghi thiết bị' }).getByText(method, { exact: true }).click()
  await page.locator('#serial-entry-productId').selectOption('prod-panel')
}

const skip = process.env.E2E_SKIP_MOCK ? 'E2E_SKIP_MOCK' : false

describe('ghi serial thiết bị lắp đặt (API giả lập)', { skip, concurrency: 1 }, () => {
  let tech

  before(async () => {
    mkdirSync(SHOTS, { recursive: true })
    mock = await startInstallationSerialBackend()
    process.env.API_PROXY_TARGET = mock.url
    server = await createServer({
      server: { host: '127.0.0.1', port: 3197, strictPort: false, hmr: false, watch: null },
      logLevel: 'error',
    })
    await server.listen()
    baseUrl = server.resolvedUrls.local[0].replace(/\/$/, '')
    browser = await chromium.launch({ channel: 'chromium' })
    tech = await session(USERS.tech)
  })

  after(async () => {
    await tech?.close()
    await browser?.close()
    await server?.close()
    await mock?.close()
  })

  test('1. bảng serial theo loại; lô inverter tạm chặn báo hoàn thành', TIMEOUT, async () => {
    const { page } = tech
    await page.goto(`${baseUrl}/tech/installations/${PROJECT}`, { timeout: 120_000 })
    await page.getByRole('heading', { name: 'Serial tấm pin, inverter' }).waitFor()
    // Loại | Hợp đồng | Đã lắp | Có serial | Thiếu serial | Còn được ghi
    assert.deepEqual(await summaryRow(page, 'Tấm pin').getByRole('cell').allInnerTexts(), [
      'Tấm pin',
      '12',
      '0',
      '0',
      '0',
      '12',
    ])
    assert.deepEqual(await summaryRow(page, 'Inverter').getByRole('cell').allInnerTexts(), [
      'Inverter',
      '1',
      '1',
      '0',
      '1',
      '0',
    ])
    await devices(page).getByText('Cần serial').waitFor()
    await page.getByText('1 inverter chưa có serial.').waitFor()
    assert.equal(await page.getByRole('button', { name: 'Gửi báo cáo hoàn thành' }).isDisabled(), true)
    await shot(page, '01-summary')
  })

  test(
    '2. danh sách: serial lặp trong danh sách chặn tại chỗ; hợp lệ thì chuẩn hoá và gửi kèm Idempotency-Key',
    TIMEOUT,
    async () => {
      const { page } = tech
      await openEntry(page)
      const list = page.getByLabel('Danh sách serial')
      await list.fill('jk-001\nJK-002, jk-001')
      await page.getByRole('button', { name: /^Lưu/ }).click()
      await page
        .getByText(/JK-001/)
        .first()
        .waitFor()
      assert.equal(batches().length, 0, 'danh sách lặp không gửi lên')

      await list.fill('jk-001\n  jk-002  \nJK-003;JK-004\n\nJK-005')
      await page.getByText('5 serial: JK-001 … JK-005').waitFor()
      await page.getByLabel('Vị trí lắp').fill('Mái A')
      await page.getByRole('button', { name: 'Lưu 5 serial' }).click()
      await page.getByText('Đã ghi 5 tấm pin có serial.').waitFor()
      const [sent] = batches()
      assert.ok(sent.key, 'có Idempotency-Key')
      assert.deepEqual(sent.body.serialNumbers, ['JK-001', 'JK-002', 'JK-003', 'JK-004', 'JK-005'])
      assert.equal(sent.body.range, undefined)
      assert.equal(sent.body.positionCode, 'Mái A')
      await devices(page).getByText('JK-003').waitFor()
      assert.deepEqual(await summaryRow(page, 'Tấm pin').getByRole('cell').allInnerTexts(), [
        'Tấm pin',
        '12',
        '5',
        '5',
        '0',
        '7',
      ])
    },
  )

  test('3. serial đã có trên hệ thống: backend 409, báo rõ serial, không lưu serial nào', TIMEOUT, async () => {
    const { page } = tech
    await openEntry(page)
    await page.getByLabel('Danh sách serial').fill('JK-006\nJK-003')
    await page.getByRole('button', { name: 'Lưu 2 serial' }).click()
    await page.getByText('Serial JK-003 đã được ghi trên hệ thống. Không serial nào của lần này được lưu.').waitFor()
    assert.equal(panelCount(), 5)
    await shot(page, '03-duplicate')
  })

  test('4. dãy liên tiếp: sai số chữ số chặn tại chỗ; mất yêu cầu thì bấm lại dùng cùng khoá', TIMEOUT, async () => {
    const { page } = tech
    await openEntry(page, 'Dãy liên tiếp')
    const before = batches().length
    await page.getByLabel('Tiền tố').fill('jk-')
    await page.getByLabel('Số đầu').fill('006')
    await page.getByLabel('Số cuối').fill('0008')
    await page.getByRole('button', { name: /^Lưu/ }).click()
    assert.equal(await page.getByLabel('Số cuối').getAttribute('aria-invalid'), 'true')
    assert.equal(batches().length, before, 'dãy sai không gửi lên')

    await page.getByLabel('Số cuối').fill('008')
    await page.getByText('3 serial: JK-006 … JK-008').waitFor()
    await mock.control('lose-next-batch')
    await page.getByRole('button', { name: 'Lưu 3 serial' }).click()
    await page.getByText(/Không rõ serial đã được lưu chưa/).waitFor()
    assert.equal(panelCount(), 5, 'yêu cầu chưa tới backend')

    await page.getByRole('button', { name: 'Lưu 3 serial' }).click()
    await page.getByText('Đã ghi 3 tấm pin có serial.').waitFor()
    const [first, second] = batches().slice(before)
    assert.equal(first.key, second.key, 'bấm lại cùng nội dung dùng lại khoá')
    assert.deepEqual(second.body.range, { prefix: 'jk-', start: '006', end: '008', suffix: null })
    assert.equal(second.body.serialNumbers, undefined)
    assert.equal(panelCount(), 8)
  })

  test('4b. mất phản hồi sau khi backend đã lưu: nhận ra đã lưu, không gửi lại', TIMEOUT, async () => {
    const { page } = tech
    await openEntry(page, 'Dãy liên tiếp')
    await page.getByLabel('Tiền tố').fill('JK-')
    await page.getByLabel('Số đầu').fill('009')
    await page.getByLabel('Số cuối').fill('012')
    await mock.control('drop-next-batch')
    await page.getByRole('button', { name: 'Lưu 4 serial' }).click()
    await page.getByText(/Không rõ serial đã được lưu chưa/).waitFor()
    assert.equal(panelCount(), 12, 'backend đã lưu dù phản hồi bị mất')
    await devices(page).getByText('JK-012').waitFor()

    const sent = batches().length
    await page.getByRole('button', { name: 'Lưu 4 serial' }).click()
    await page.getByText('4 serial này đã có trên hệ thống: lần lưu trước đã thành công.').waitFor()
    assert.equal(batches().length, sent, 'không gửi lại')
    assert.equal(panelCount(), 12, 'không ghi trùng')
    assert.deepEqual(await summaryRow(page, 'Tấm pin').getByRole('cell').allInnerTexts(), [
      'Tấm pin',
      '12',
      '12',
      '12',
      '0',
      '0',
    ])
  })

  test('5. đã đủ số hợp đồng: chặn trước khi gửi', TIMEOUT, async () => {
    const { page } = tech
    await openEntry(page, 'Một serial')
    const before =
      batches().length + mock.requests.filter((r) => r.method === 'POST' && r.path.endsWith('/assets')).length
    await page.locator('#serial-entry-serials').fill('JK-999')
    await page.getByRole('button', { name: /^Lưu/ }).click()
    await page
      .getByText('Đã ghi đủ tấm pin theo hợp đồng. Sửa hoặc xoá dòng ghi nhầm trước khi ghi thêm.')
      .first()
      .waitFor()
    const after =
      batches().length + mock.requests.filter((r) => r.method === 'POST' && r.path.endsWith('/assets')).length
    assert.equal(after, before)
    await page.getByRole('button', { name: 'Huỷ' }).click()
  })

  test('6. đổi lô inverter tạm sang serial: xoá lô rồi ghi serial', TIMEOUT, async () => {
    const { page } = tech
    const from = mock.requests.length
    await devices(page).getByRole('button', { name: 'Đổi sang serial' }).click()
    const dialog = page.locator('dialog[open]')
    await dialog.getByLabel('Danh sách serial').fill('inv-0001')
    await dialog.getByLabel('Lý do').fill('Đã đọc được serial trên nhãn')
    await dialog.getByRole('button', { name: 'Đổi sang 1 serial' }).click()
    await dialog.waitFor({ state: 'detached' })
    const writes = mock.requests
      .slice(from)
      .filter((r) => r.method !== 'GET')
      .map((r) => `${r.method} ${r.path.replace(/\/assets\/(?!serial-batch$)[^/]+$/, '/assets/:id')}`)
    assert.deepEqual(writes, [`DELETE /technicians/me/installation-projects/${PROJECT}/assets/:id`, `POST ${BATCH}`])
    await devices(page).getByText('INV-0001').waitFor()
    assert.deepEqual(await summaryRow(page, 'Inverter').getByRole('cell').allInnerTexts(), [
      'Inverter',
      '1',
      '1',
      '1',
      '0',
      '0',
    ])
    await page.getByText('Mọi tấm pin, inverter đã có serial.').waitFor()
  })

  test(
    '7. báo hoàn thành: backend chặn vì còn lô chưa serial thì đánh dấu dòng; đổi xong gửi được',
    TIMEOUT,
    async () => {
      const { page } = tech
      const { assetId } = await mock.control('hidden-lot')
      await page.getByLabel('Nội dung báo cáo').fill('Đã lắp 12 tấm pin và 1 inverter, đã vận hành thử.')
      await page.getByRole('button', { name: 'Gửi báo cáo hoàn thành' }).click()
      await page.locator('dialog[open]').getByRole('button', { name: 'Gửi báo cáo' }).click()
      await page
        .getByText('1 tấm pin chưa có serial. Đổi các lô được đánh dấu ở bảng thiết bị sang serial rồi gửi lại.')
        .waitFor()
      const row = devices(page).getByRole('row').filter({ hasText: 'Cần serial' })
      await row.waitFor()
      assert.match((await row.getAttribute('class')) ?? '', /bg-warn-soft/, 'dòng backend báo được tô')
      assert.ok(mock.state.assets.some((a) => a.assetId === assetId))
      await shot(page, '07-serials-required')

      await row.getByRole('button', { name: 'Đổi sang serial' }).click()
      const dialog = page.locator('dialog[open]')
      await dialog.getByLabel('Danh sách serial').fill('JK-012')
      await dialog.getByLabel('Lý do').fill('Ghi lại serial bị thay')
      await dialog.getByRole('button', { name: 'Đổi sang 1 serial' }).click()
      await dialog.waitFor({ state: 'detached' })
      await page.getByRole('button', { name: 'Gửi báo cáo hoàn thành' }).click()
      await page.locator('dialog[open]').getByRole('button', { name: 'Gửi báo cáo' }).click()
      await page.getByText('Đã gửi báo cáo. Công trình chờ khách nghiệm thu trong ứng dụng.').waitFor()
      assert.equal(mock.state.status, 'PENDING_CUSTOMER_ACCEPTANCE')
      assert.deepEqual(tech.errors, [], 'không có lỗi JavaScript trên trang')
    },
  )

  test('8. không có lệnh ghi nào ngoài các API của kỹ thuật viên phụ trách', TIMEOUT, async () => {
    const writes = mock.requests.filter((r) => r.method !== 'GET' && !r.path.startsWith('/auth/'))
    for (const w of writes) assert.match(w.path, new RegExp(`^/technicians/me/installation-projects/${PROJECT}/`))
  })
})
