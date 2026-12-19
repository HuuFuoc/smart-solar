// Kỹ thuật viên xác nhận đã nhận tiền mặt trên web (Business V4), như ứng dụng di động. Chạy: npm test
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cashConfirmFailure, technicianCashBody } from '../src/features/payments/technicianCashRules.ts'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

describe('Lệnh xác nhận tiền mặt', () => {
  test('chỉ gửi lần trả và số tiền phải thu, không mã tham chiếu hay ghi chú', () => {
    assert.deepEqual(technicianCashBody('a1', 1620), { paymentAttemptId: 'a1', amount: 1620 })
  })
  test('khoản đã đổi hoặc mất mạng thì đọc lại, không gửi lại lệnh cũ', () => {
    for (const code of ['PAYMENT_CASH_NOT_SELECTED', 'PAYMENT_ALREADY_PAID', 'PAYMENT_CASH_AMOUNT_MISMATCH'])
      assert.deepEqual(cashConfirmFailure({ status: 409, code }), { action: 'reload' })
    assert.deepEqual(cashConfirmFailure({ status: 400, code: 'VALIDATION_FAILED', fieldErrors: { amount: ['x'] } }), {
      action: 'reload',
    })
    assert.deepEqual(cashConfirmFailure({ status: 0 }), { action: 'ambiguous' })
    assert.deepEqual(cashConfirmFailure({ status: 502 }), { action: 'ambiguous' })
    assert.deepEqual(cashConfirmFailure({ status: 429, retryAfter: 12 }), { action: 'rate-limited', seconds: 12 })
    assert.deepEqual(cashConfirmFailure({ status: 404, code: 'NOT_FOUND' }), { action: 'message' })
  })
})

describe('Nối dây', () => {
  test('đúng đường của kỹ thuật viên', () => {
    const endpoints = read('src/services/api/endpoints.ts')
    assert.match(
      endpoints,
      /\/technician\/contracts\/\$\{encode\(contractId\)\}\/installments\/\$\{sequence\}\/payment\/cash\/confirm/,
    )
    assert.match(
      endpoints,
      /\/technicians\/me\/after-sales\/quotations\/\$\{encode\(quotationId\)\}\/payment\/cash\/confirm/,
    )
  })
  test('khoản 30/70: chỉ kỹ thuật viên có nút, hỏi ngay sau khi ghi tiền mặt', () => {
    const block = read('src/features/payment-plan/InstallmentPaymentBlock.tsx')
    assert.match(block, /cashAttempt && writer === 'technician'/)
    assert.match(block, /writer === 'technician' && opened\.current\?\.method === 'CASH'/)
    assert.doesNotMatch(block, /Web không xác nhận tiền mặt/)
  })
  test('báo giá sửa chữa có nút xác nhận, không còn bảo sang ứng dụng', () => {
    const panel = read('src/features/after-sales/ServiceOnSitePanel.tsx')
    assert.match(panel, /TechnicianCashConfirmDialog/)
    assert.doesNotMatch(panel, /Web không xác nhận tiền mặt/)
  })
  test('phải tích đã nhận đủ mới bấm được, bấm hai lần chỉ gửi một lệnh', () => {
    const dialog = read('src/features/payments/TechnicianCashConfirmDialog.tsx')
    assert.match(dialog, /disabled=\{busy \|\| !received\}/)
    assert.match(dialog, /inFlight\.current/)
  })
})
