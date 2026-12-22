import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { isAbandonedOrder } from '../src/features/after-sales/panelCoverageRules.ts'

const PAID_AT = '2026-12-21T10:40:00+07:00'

describe('Gói dịch vụ đã mua trên trang yêu cầu', () => {
  test('đơn chưa trả tiền đã huỷ hoặc hết hạn thanh toán không phải gói đã mua', () => {
    assert.equal(isAbandonedOrder({ status: 'CANCELLED', paidAt: null }), true)
    assert.equal(isAbandonedOrder({ status: 'CHECKOUT_EXPIRED', paidAt: null }), true)
  })
  test('gói đã trả tiền luôn được giữ, kể cả đã huỷ hay hết hạn; đơn đang chờ trả tiền vẫn hiện', () => {
    for (const status of ['PAID', 'ACTIVE', 'EXPIRED', 'CANCELLATION_REQUESTED', 'CANCELLED'])
      assert.equal(isAbandonedOrder({ status, paidAt: PAID_AT }), false, status)
    assert.equal(isAbandonedOrder({ status: 'AWAITING_PAYMENT', paidAt: null }), false)
  })
  test('khối gói đã mua lọc các đơn này', () => {
    const src = readFileSync(new URL('../src/features/after-sales/PurchasedPackagesPanel.tsx', import.meta.url), 'utf8')
    assert.match(src, /filter\(\(s\) => !isAbandonedOrder\(s\)\)/)
  })
})
