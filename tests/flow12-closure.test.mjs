// Khép lại đối chiếu Flow 1 / Flow 2 với backend eaea35b: độ dài hồ sơ khách và địa điểm theo validator backend, tiền mặt 30/70 do
// kỹ thuật viên phụ trách xác nhận (Business V4), tiền mặt 100% kiểu cũ chỉ quản trị xác nhận, cọc chỉ thu sau khi hai bên ký. Chạy: npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { INSTALLMENT_PAYMENT_STATES } from '../src/common/paymentPlan.ts'
import { QUOTATION_PAYMENT_STATES } from '../src/common/quotation.ts'
import { PROFILE_LIMITS, SITE_LIMITS, tooLong } from '../src/features/pre-surveys/assessmentLimits.ts'
import { adminCashConfirmable } from '../src/features/payments/paymentDeskDisplay.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

describe('hồ sơ khách và địa điểm (CreateCustomerProfileCommandValidator, CreatePropertySiteCommandValidator)', () => {
  test('giới hạn đúng như backend', () => {
    assert.deepEqual({ ...PROFILE_LIMITS }, { companyName: 255, taxCode: 50, note: 1000 })
    assert.deepEqual({ ...SITE_LIMITS }, { name: 150, ward: 100, streetLine: 255, surfaceMaterial: 100, note: 1000 })
  })

  test('đếm trên chuỗi đã bỏ khoảng trắng hai đầu, đúng chuỗi được gửi', () => {
    assert.equal(tooLong('a'.repeat(150), 150), null)
    assert.equal(tooLong(`  ${'a'.repeat(150)}  `, 150), null)
    assert.equal(tooLong('a'.repeat(151), 150), 'Tối đa 150 ký tự.')
  })

  test('form kiểm trước khi gửi và ô nhập chặn gõ quá giới hạn', () => {
    const form = read('src/features/pre-surveys/assessmentForm.ts')
    assert.match(form, /tooLong\(form\.companyName, PROFILE_LIMITS\.companyName\)/)
    assert.match(form, /tooLong\(form\.taxCode, PROFILE_LIMITS\.taxCode\)/)
    assert.match(form, /\['name', 'ward', 'streetLine', 'surfaceMaterial', 'note'\] as const/)
    const profile = read('src/features/pre-surveys/ProfileFields.tsx')
    for (const key of ['companyName', 'taxCode', 'note'])
      assert.ok(profile.includes(`maxLength={PROFILE_LIMITS.${key}}`), key)
    const site = read('src/features/pre-surveys/SiteFields.tsx')
    for (const key of ['name', 'streetLine', 'surfaceMaterial', 'note'])
      assert.ok(site.includes(`maxLength={SITE_LIMITS.${key}}`), key)
  })
})

describe('tiền mặt sau Business V4', () => {
  test('khoản 30/70 chờ kỹ thuật viên phụ trách xác nhận, không phải kinh doanh', () => {
    assert.match(INSTALLMENT_PAYMENT_STATES.AWAITING_CASH_CONFIRMATION.label, /kỹ thuật viên/)
    assert.doesNotMatch(read('src/features/payment-plan/SignatureSetPanel.tsx'), /kinh doanh xác nhận tiền mặt/)
  })

  test('tiền mặt 100% báo giá kiểu cũ: chỉ quản trị xác nhận (PaymentDeskRoles.CashWrite)', () => {
    assert.match(QUOTATION_PAYMENT_STATES.AWAITING_CASH_CONFIRMATION.label, /quản trị/)
    assert.doesNotMatch(read('src/features/quotations/OnSiteQuotation.tsx'), /Chờ kinh doanh xác nhận/)
  })

  test('bàn thu tiền: quản trị không thấy nút xác nhận cho tiền mặt khoản 30/70 (backend trả 409 PAYMENT_CASH_CONFIRMED_BY_TECHNICIAN)', () => {
    // Lần trả tiền mặt của một khoản tạo không kèm contractId, một dòng CONTRACT_INSTALLMENT (InstallmentPaymentHandlers.StartAsync)
    const installment = {
      attempt: { method: 'CASH', status: 'PENDING', contractId: null },
      lines: [{ itemType: 'CONTRACT_INSTALLMENT' }],
    }
    assert.equal(adminCashConfirmable(installment, 'admin'), false)
    const legacyContract = { attempt: { method: 'CASH', status: 'PENDING', contractId: 'c1' }, lines: [] }
    assert.equal(adminCashConfirmable(legacyContract, 'admin'), true)
    assert.equal(adminCashConfirmable(legacyContract, 'manager'), false)
  })
})

describe('ghi khách đồng ý báo giá (QuotationOnSiteDecisions: AGREED lập hợp đồng nháp)', () => {
  test('không báo thu 30% ngay: cọc chỉ mở sau khi khách ký và quản lý ký xác nhận (InstallmentPaymentHandlers.PayableProblem)', () => {
    const src = read('src/features/quotations/OnSiteQuotation.tsx')
    assert.doesNotMatch(src, /Hợp đồng 30\/70 đã lập; thu 30% ở trang hợp đồng/)
    assert.match(src, /khách ký, quản lý ký xác nhận rồi mới thu 30%/)
  })
})

describe('duyệt giá báo giá: đã bỏ ở backend (410), web không gọi', () => {
  test('không có đường dẫn duyệt giá trong endpoints', () => {
    assert.doesNotMatch(read('src/services/api/endpoints.ts'), /pricing-approval/)
  })
})
