// Phiếu thu tiền mặt gửi trước Business V4 (backend 0b95388), chỉ còn đọc: phiếu hiện tại của lần thanh toán, phiếu cũ còn mở chặn
// bỏ chọn tiền mặt, lịch sử mới nhất trước, nhãn danh sách, nhịp hỏi lại / thử lại, đường dẫn đọc khớp backend và các lệnh ghi đã
// gỡ (backend trả 410 ENDPOINT_RETIRED). Chạy: npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import {
  acceptedReceipt,
  cashReceiptUnderReview,
  currentReceipt,
  pollWithBackoff,
  readQueueFilter,
  RECEIPT_QUEUE_FILTERS,
  receiptContextLabel,
  receiptHistory,
  receiptPollMs,
  receiptsSupported,
  receiptStatusMeta,
  retryDelayMs,
  retryReceiptRead,
} from '../src/features/cash-receipts/cashReceiptRules.ts'
import { ENDPOINTS } from '../src/services/api/endpoints.ts'

const attempt = (over = {}) => ({
  paymentAttemptId: 'att-1',
  method: 'CASH',
  status: 'PENDING',
  amount: 5_550_000,
  createdAt: '2026-11-27T02:30:00Z',
  ...over,
})
const receipt = (over = {}) => ({
  cashReceiptId: 'rc-1',
  paymentAttemptId: 'att-1',
  contractId: 'c-1',
  contractInstallmentId: 'i-1',
  amount: 5_550_000,
  receiptNumber: 'PT-000123',
  collectedByUserId: 'tech-1',
  collectedAt: '2026-11-27T02:40:00Z',
  evidenceFileId: 'f-1',
  note: null,
  status: 'SUBMITTED',
  submittedAt: '2026-11-27T02:41:00Z',
  reviewedByUserId: null,
  reviewedAt: null,
  reviewReason: null,
  revision: 1,
  ...over,
})
/** Khoản đang chờ tiền mặt trên máy chủ có phiếu thu */
const view = (over = {}) => ({
  paymentState: 'AWAITING_CASH_CONFIRMATION',
  current: attempt(),
  currentCashReceipt: null,
  cashReceipts: [],
  ...over,
})
const err = (status, code = null, extra = {}) => ({ status, code, fieldErrors: {}, retryAfter: null, ...extra })
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

describe('phiếu thu trên khoản thanh toán (chỉ đọc)', () => {
  test('phiếu cũ còn mở: khoản vẫn chờ tiền mặt, ẩn bỏ chọn tiền mặt (409 PAYMENT_CASH_RECEIPT_UNDER_REVIEW)', () => {
    const v = view({ currentCashReceipt: receipt(), cashReceipts: [receipt()] })
    assert.equal(cashReceiptUnderReview(v), true)
    assert.equal(currentReceipt(v)?.receiptNumber, 'PT-000123')
  })

  test('phiếu bị yêu cầu bổ sung, đã đóng, hoặc chưa có phiếu: không chặn bỏ chọn tiền mặt', () => {
    for (const status of ['REJECTED', 'WITHDRAWN'])
      assert.equal(cashReceiptUnderReview(view({ currentCashReceipt: receipt({ status }) })), false, status)
    assert.equal(cashReceiptUnderReview(view()), false)
    assert.equal(cashReceiptUnderReview(view({ paymentState: 'PAID', currentCashReceipt: receipt() })), false)
  })

  test('PAID + ACCEPTED: khoản trả bằng phiếu thu đã xác nhận trước V4; ACCEPTED mà chưa PAID không phải đã trả', () => {
    const r = receipt({ status: 'ACCEPTED', revision: 2 })
    const paid = view({ paymentState: 'PAID', current: attempt({ status: 'PAID' }), currentCashReceipt: r })
    assert.equal(acceptedReceipt(paid)?.receiptNumber, 'PT-000123')
    assert.equal(acceptedReceipt(view({ currentCashReceipt: r })), null)
    const online = view({ paymentState: 'PAID', current: attempt({ status: 'PAID', method: 'ONLINE' }) })
    assert.equal(acceptedReceipt(online), null)
  })

  test('phiếu của lần thanh toán khác (lần cũ đã huỷ) không tính là phiếu hiện tại', () => {
    assert.equal(currentReceipt(view({ currentCashReceipt: receipt({ paymentAttemptId: 'att-old' }) })), null)
  })

  test('máy chủ cũ (không có cashReceipts) và đường của khách (null): không có phiếu thu', () => {
    assert.equal(receiptsSupported({ paymentState: 'AWAITING_CASH_CONFIRMATION', current: attempt() }), false)
    assert.equal(receiptsSupported({ cashReceipts: null }), false)
    assert.equal(receiptsSupported(view()), true)
  })

  test('lịch sử mới nhất trước', () => {
    const older = receipt({ cashReceiptId: 'a', submittedAt: '2026-11-27T02:00:00Z', status: 'REJECTED' })
    const newer = receipt({ cashReceiptId: 'b', submittedAt: '2026-11-27T03:00:00Z' })
    assert.deepEqual(
      receiptHistory({ cashReceipts: [older, newer] }).map((r) => r.cashReceiptId),
      ['b', 'a'],
    )
    assert.deepEqual(receiptHistory({ cashReceipts: null }), [])
  })

  test('màu trạng thái: còn mở vàng, đã xác nhận xanh, yêu cầu bổ sung đỏ, đã đóng xám; nhãn luôn có chữ', () => {
    assert.deepEqual(
      ['SUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'].map((s) => receiptStatusMeta(s).tone),
      ['warn', 'ok', 'danger', 'neutral'],
    )
    for (const s of ['SUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN']) assert.ok(receiptStatusMeta(s).label.length > 0)
    assert.equal(receiptStatusMeta('LẠ').label, 'LẠ')
    // Không còn ai "chờ kinh doanh xác nhận"
    assert.doesNotMatch(receiptStatusMeta('SUBMITTED').label, /kinh doanh/i)
  })
})

describe('danh sách phiếu thu (chỉ đọc)', () => {
  test('nhãn khoản: đợt 1 (30%), đợt 2 (70%), hậu mãi, gói dịch vụ', () => {
    assert.equal(receiptContextLabel({ context: 'INSTALLATION_DEPOSIT', installmentSequence: 1 }), 'Đợt 1 (30%)')
    assert.equal(receiptContextLabel({ context: 'INSTALLATION_BALANCE', installmentSequence: 2 }), 'Đợt 2 (70%)')
    assert.equal(receiptContextLabel({ installmentKind: 'BALANCE', installmentSequence: 2 }), 'Đợt 2 (70%)')
    assert.equal(
      receiptContextLabel({
        context: 'AFTER_SALES_QUOTATION',
        serviceRequestNumber: 'SR-2026-000123',
        quotationVersion: 1,
      }),
      'Hậu mãi SR-2026-000123, báo giá lần 1',
    )
    assert.equal(receiptContextLabel({ context: 'AFTER_SALES_PACKAGE' }), 'Mua gói dịch vụ')
  })

  test('bộ lọc mặc định là tất cả (không còn hàng chờ xét duyệt); giá trị lạ về mặc định', () => {
    assert.equal(RECEIPT_QUEUE_FILTERS[0].value, 'ALL')
    assert.equal(readQueueFilter(null), 'ALL')
    assert.equal(readQueueFilter('SUBMITTED'), 'SUBMITTED')
    assert.equal(readQueueFilter('xyz'), 'ALL')
  })
})

describe('hỏi lại, thử lại', () => {
  test('phiếu cũ còn mở: hỏi lại 15 giây để thấy lúc kỹ thuật viên xác nhận; còn lại để luật chung', () => {
    assert.equal(receiptPollMs(view({ currentCashReceipt: receipt() })), 15_000)
    assert.equal(receiptPollMs(view({ currentCashReceipt: receipt({ status: 'REJECTED' }) })), null)
    assert.equal(receiptPollMs(view()), null)
    assert.equal(receiptPollMs(view({ paymentState: 'PAID' })), null)
    assert.equal(receiptPollMs({ paymentState: 'AWAITING_CASH_CONFIRMATION', current: attempt() }), null)
  })

  test('429 giãn nhịp hỏi lại theo Retry-After, ít nhất 60 giây', () => {
    assert.equal(pollWithBackoff(15_000, null), 15_000)
    assert.equal(pollWithBackoff(15_000, err(429)), 60_000)
    assert.equal(pollWithBackoff(15_000, err(429, null, { retryAfter: 120 })), 120_000)
    assert.equal(pollWithBackoff(false, err(429)), false)
    assert.equal(pollWithBackoff(30_000, err(500)), 30_000)
  })

  test('thử lại có kiểm soát: 429 / mất mạng / 5xx tối đa 2 lần, 4xx và chưa migration thì không', () => {
    assert.equal(retryReceiptRead(0, err(429)), true)
    assert.equal(retryReceiptRead(2, err(429)), false)
    assert.equal(retryReceiptRead(0, err(0)), true)
    assert.equal(retryReceiptRead(0, err(500)), true)
    assert.equal(retryReceiptRead(0, err(404)), false)
    assert.equal(retryReceiptRead(0, err(403)), false)
    assert.equal(retryReceiptRead(0, err(503, 'SCHEMA_NOT_READY')), false)
    assert.equal(retryDelayMs(0, err(429, null, { retryAfter: 7 })), 7_000)
    assert.equal(retryDelayMs(1, err(500)), 4_000)
    assert.equal(retryDelayMs(10, err(500)), 30_000)
  })
})

describe('đường dẫn API (PaymentPlanControllers, PaymentControllers 0b95388)', () => {
  test('đường đọc còn dùng', () => {
    assert.equal(
      ENDPOINTS.installments.technicianCashReceiptEvidenceUrl('c1', 1, 'r1'),
      '/technician/contracts/c1/installments/1/payment/cash-receipts/r1/evidence/url',
    )
    const d = ENDPOINTS.managerPayments
    assert.equal(d.cashReceipts, '/manager/payments/cash-receipts')
    assert.equal(d.cashReceipt('r1'), '/manager/payments/cash-receipts/r1')
    assert.equal(d.cashReceiptEvidenceUrl('r1'), '/manager/payments/cash-receipts/r1/evidence/url')
    assert.equal(d.cashConfirm('a1'), '/manager/payments/a1/cash/confirm')
  })

  test('lệnh ghi đã gỡ (410 ENDPOINT_RETIRED): không còn trong ENDPOINTS, không còn ai gọi', () => {
    assert.equal(ENDPOINTS.installments.technicianCashReceipt, undefined)
    assert.equal(ENDPOINTS.managerPayments.acceptCashReceipt, undefined)
    assert.equal(ENDPOINTS.managerPayments.rejectCashReceipt, undefined)
    assert.equal(ENDPOINTS.technicianAfterSales.quotationCashReceipt, undefined)
    const service = read('src/services/cashReceiptService.ts')
    assert.doesNotMatch(service, /\bpost\b/)
    for (const p of ['src/pages/cash-receipt-page.tsx', 'src/pages/cash-receipts-page.tsx'])
      assert.doesNotMatch(read(p), /Xét duyệt|Xác nhận phiếu thu|Yêu cầu bổ sung</, p)
  })
})
