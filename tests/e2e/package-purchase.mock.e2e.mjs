// E2E mua và gia hạn gói theo tấm pin trên trình duyệt thật (Chromium, Vite dev) với API GIẢ LẬP ngay trong trang (page.route), không
// chạm backend. Kiểm: bấm mua thì hiện lớp chờ "Đang tạo mã QR", mã QR hiện ngay khi có đơn, KHÔNG lúc nào hiện cảnh báo "Chưa mua
// được" (số tấm tải lại sau khi mua báo 0 tấm vì chính đơn vừa tạo giữ chỗ), bấm nhanh hai lần chỉ một đơn, lỗi thật vẫn báo.
//   node --test tests/e2e/package-purchase.mock.e2e.mjs          (ảnh chụp màn: E2E_SCREENSHOT_DIR=...)
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const SHOTS = process.env.E2E_SCREENSHOT_DIR
const TIMEOUT = { timeout: 90_000 }
const USER = { id: 'u-khach-1', role: 'Customer', email: 'khach@e2e.local', name: 'Khách An' }
const CONTRACT = 'c-1'
const ATTEMPT = 'pay-1'
const API_DELAY_MS = 700
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b64url = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
const jwt = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: USER.id, role: USER.role, email: USER.email, name: USER.name, exp: 4102444800 })}.mock`

const PACKAGE = {
  packageId: 'pkg-1',
  kind: 'DISASTER_PROTECTION',
  name: 'Bảo vệ thiên tai E2E',
  description: null,
  price: 5000,
  durationMonths: 12,
  visitMonths: [],
  coveredDisasterTypes: ['STORM'],
  coveragePercent: 80,
  perIncidentLimit: 2_000_000,
  termLimit: 2_000_000,
  isActive: true,
  revision: 1,
  imageUrl: null,
  pricingUnit: 'PER_PANEL',
}
const RENEWABLE = {
  subscriptionId: 'sub-1',
  contractId: CONTRACT,
  projectId: 'p-1',
  kind: 'DISASTER_PROTECTION',
  status: 'ACTIVE',
  packageName: PACKAGE.name,
  price: 25_000,
  durationMonths: 12,
  visitMonths: [],
  coveredDisasterTypes: ['STORM'],
  coveragePercent: 80,
  perIncidentLimit: 2_000_000,
  termLimit: 2_000_000,
  startsAt: '2026-01-10T00:00:00+07:00',
  endsAt: '2027-01-10T00:00:00+07:00',
  coverageStartsAt: '2026-01-10T00:00:00+07:00',
  supportReserved: 0,
  supportConsumed: 0,
  supportAvailable: 2_000_000,
  checkoutExpiresAt: null,
  currentPaymentAttemptId: null,
  paidAt: '2026-01-10T00:00:00+07:00',
  cancellationRequestedAt: null,
  coverageScope: 'PANEL',
  unitPrice: 5000,
  coveredUnits: 5,
  coveredPanels: [],
  contractServicePackageId: null,
  renewsSubscriptionId: null,
  entitlementState: 'ACTIVE',
}

const attempt = () => ({
  paymentAttemptId: ATTEMPT,
  contractId: null,
  orderCode: 7978234426213,
  amount: 25_000,
  currency: 'VND',
  status: 'PENDING',
  checkoutUrl: 'https://pay.payos.vn/web/e2e',
  qrCode: '00020101021238570010A000000727012700069704220113E2EMOCK0208QRIBFTTA5303704540525000',
  expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  paidAt: null,
  providerReference: null,
  failureReason: null,
  createdAt: new Date().toISOString(),
  method: 'ONLINE',
  amountPaid: null,
  confirmedByUserId: null,
  evidenceFileId: null,
  confirmationNote: null,
})

/** Sau khi có đơn, chính đơn đó giữ chỗ cả 5 tấm: backend báo không còn tấm nào mua được, không còn kỳ nào gia hạn được */
const coverage = ({ held, renewal }) => ({
  contractId: CONTRACT,
  projectId: 'p-1',
  contractFullyPaid: true,
  handedOver: true,
  canPurchase: !held,
  reason: null,
  panels: [1, 2, 3, 4, 5].map((n) => ({
    assetId: `a-${n}`,
    manufacturer: 'SMARTSOLAR TEST',
    model: 'TEST-PANEL-5K',
    serialNumber: `GG00${n}`,
    isLot: false,
    quantity: 1,
    positionCode: null,
    coverage: [{ kind: PACKAGE.kind, heldUnits: held ? 1 : 0, availableUnits: held ? 0 : 1 }],
    offSite: null,
  })),
  kinds: [
    {
      kind: PACKAGE.kind,
      activePanelUnits: 5,
      heldUnits: held ? 5 : 0,
      availableUnits: held ? 0 : 5,
      blocker: held ? '5 of the 5 eligible panel unit(s) are already covered' : null,
      renewableSubscriptionIds: renewal && !held ? ['sub-1'] : [],
      defaultQuantity: held ? 0 : 5,
      selectionRequired: false,
    },
  ],
  perPanelPackages: [PACKAGE],
  contractedPanelUnits: 5,
  excludedPanels: [],
})

let server
let browser
let baseUrl

/** `reject`: lệnh mua bị backend từ chối. `renewal`: khách có một kỳ gia hạn được */
async function open({ reject = null, renewal = false } = {}) {
  const context = await browser.newContext({ locale: 'vi-VN', viewport: { width: 1366, height: 900 } })
  await context.addInitScript((id) => {
    localStorage.setItem('smart-solar.refresh-token', `rt:${id}`)
    localStorage.setItem('smart-solar.refresh-store', 'local')
    // Ghi mọi chữ từng hiện trên trang: cảnh báo chớp qua cũng bắt được
    window.__seen = []
    new MutationObserver(() => window.__seen.push(document.body?.innerText ?? '')).observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
    })
  }, USER.id)
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  const state = { held: false, purchases: [], coverageAfterPurchase: 0 }
  const reply = (route, status, data, error = null) =>
    route
      .fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ isSuccess: status < 400, traceId: 'e2e', data, error }),
      })
      .catch(() => {})
  await page.route(
    (url) => /^\/(api|hubs)\//.test(url.pathname),
    async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace(/^\/api/, '')
      if (path === '/auth/refresh')
        return reply(route, 200, {
          accessToken: jwt,
          accessTokenExpiresAt: '2099-01-01T00:00:00Z',
          refreshToken: `rt:${USER.id}`,
          refreshTokenExpiresAt: '2099-01-01T00:00:00Z',
          tokenType: 'Bearer',
          userId: USER.id,
        })
      if (path.endsWith('/after-sales/packages'))
        return reply(route, 200, request.url().includes(PACKAGE.kind) ? [PACKAGE] : [])
      if (path.endsWith('/after-sales/subscriptions')) return reply(route, 200, renewal ? [RENEWABLE] : [])
      if (path === '/customers/me/contracts')
        return reply(route, 200, [
          { contractId: CONTRACT, contractNumber: 'HD-E2E-1', status: 'PAID', totalAmount: 1000, currency: 'VND' },
        ])
      if (path.endsWith('/panel-coverage')) {
        if (state.purchases.length > 0) {
          state.coverageAfterPurchase += 1
          await wait(API_DELAY_MS)
        }
        return reply(route, 200, coverage({ held: state.held, renewal }))
      }
      if (path.endsWith('/after-sales/purchases')) {
        state.purchases.push(request.postDataJSON())
        await wait(API_DELAY_MS)
        if (reject) return reply(route, 409, null, { code: reject, message: 'x', details: null, fieldErrors: null })
        state.held = true
        return reply(route, 200, { checkout: attempt(), subscriptionIds: ['sub-new'] })
      }
      if (path.endsWith(`/payments/${ATTEMPT}`)) return reply(route, 200, attempt())
      return reply(route, 404, null, { code: 'NOT_FOUND', message: path, details: null, fieldErrors: null })
    },
  )
  await page.goto(`${baseUrl}/customer/packages`, { timeout: 60_000 })
  return { page, state, close: () => context.close() }
}

const everSeen = (page, text) => page.evaluate((t) => window.__seen.some((s) => s.includes(t)), text)
const shot = async (page, name) => SHOTS && (await page.screenshot({ path: join(SHOTS, `${name}.png`) }))

describe('mua gói theo tấm pin (API giả lập)', () => {
  before(async () => {
    if (SHOTS) mkdirSync(SHOTS, { recursive: true })
    server = await createServer({
      // Cache riêng: dùng chung node_modules/.vite thì ghi đè cache của `npm run dev` đang chạy
      cacheDir: 'node_modules/.vite-e2e',
      server: { host: '127.0.0.1', port: 3199, strictPort: false, hmr: false, watch: null },
      logLevel: 'error',
    })
    await server.listen()
    baseUrl = server.resolvedUrls.local[0].replace(/\/$/, '')
    browser = await chromium.launch({ channel: 'chromium' })
  }, TIMEOUT)
  after(async () => {
    await browser?.close()
    await server?.close()
  })

  test('mua: có lớp chờ tạo mã QR, ra thẳng mã QR, không chớp cảnh báo chưa mua được', TIMEOUT, async () => {
    const { page, state, close } = await open()
    await page.getByRole('button', { name: /^Mua/ }).first().click()
    const buy = page.getByRole('button', { name: 'Mua 5 tấm và thanh toán' })
    await buy.dblclick()
    await page.getByRole('status').getByText('Đang tạo mã QR thanh toán').waitFor()
    await shot(page, 'mua-dang-tao-qr')
    await page.getByRole('heading', { name: 'Thanh toán qua PayOS' }).waitFor()
    await page.getByRole('img', { name: /Mã QR thanh toán/ }).waitFor()
    await page.waitForTimeout(API_DELAY_MS * 2)
    await shot(page, 'mua-ma-qr')
    assert.equal(await everSeen(page, 'Chưa mua được gói này'), false)
    assert.equal(state.purchases.length, 1)
    assert.equal(await page.getByText('Đang tạo mã QR thanh toán').count(), 0)
    await close()
  })

  test('gia hạn: không chớp cảnh báo kỳ này chưa gia hạn được', TIMEOUT, async () => {
    const { page, state, close } = await open({ renewal: true })
    await page
      .getByRole('button', { name: /^Gia hạn/ })
      .first()
      .click()
    await page.getByRole('button', { name: 'Gia hạn và thanh toán' }).click()
    await page.getByRole('status').getByText('Đang tạo mã QR thanh toán').waitFor()
    await page.getByRole('img', { name: /Mã QR thanh toán/ }).waitFor()
    await page.waitForTimeout(API_DELAY_MS * 2)
    assert.equal(await everSeen(page, 'Kỳ này chưa gia hạn được'), false)
    assert.equal(state.purchases.length, 1)
    await close()
  })

  test('backend từ chối: tắt lớp chờ, báo lỗi, ở lại hộp mua với số tấm mới', TIMEOUT, async () => {
    const { page, state, close } = await open({ reject: 'SERVICE_SUBSCRIPTION_OVERLAP' })
    await page.getByRole('button', { name: /^Mua/ }).first().click()
    await page.getByRole('button', { name: 'Mua 5 tấm và thanh toán' }).click()
    await page.getByRole('alert').getByText('Tấm pin đã có hoặc đang được giữ chỗ').waitFor()
    assert.equal(await page.getByText('Đang tạo mã QR thanh toán').count(), 0)
    assert.equal(state.coverageAfterPurchase, 1)
    assert.equal(await page.getByRole('button', { name: 'Mua 5 tấm và thanh toán' }).isEnabled(), true)
    await shot(page, 'mua-bi-tu-choi')
    await close()
  })

  test('trả tiền mặt: lớp chờ nói tạo đơn, không nói mã QR', TIMEOUT, async () => {
    const { page, close } = await open()
    await page.getByRole('button', { name: /^Mua/ }).first().click()
    await page.getByText('Tiền mặt', { exact: true }).click()
    await page.getByRole('button', { name: 'Mua 5 tấm, trả tiền mặt' }).click()
    await page.getByRole('status').getByText('Đang tạo đơn trả tiền mặt').waitFor()
    await close()
  })
})
