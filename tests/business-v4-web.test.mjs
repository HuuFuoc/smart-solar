// Business V4 trên web (backend 0b95388): khách ký trước, quản lý ký xác nhận sau, đủ hai chữ ký mới trả 30%; tiền mặt do kỹ thuật
// viên được giao xác nhận trên ứng dụng, quản trị chỉ còn xác nhận luồng trả 100% cũ; web không còn gọi lệnh nào đã gỡ (410). Chạy:
// npm test
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, test } from 'node:test'
import { STAFF_PAYMENT_ATTEMPT_STATUSES } from '../src/common/contract.ts'
import { START_CONFIRMABLE_REASONS } from '../src/common/installation.ts'
import { PAYMENT_PLAN_STAGES } from '../src/common/paymentPlan.ts'
import { inAppContractNote, isInAppSigning } from '../src/features/contract-review/reviewDisplay.ts'
import { CUSTOMER_TODO_PLAN_STAGES, isCustomerTodo } from '../src/features/contracts/customerContractRules.ts'
import { installmentWaitReason } from '../src/features/payment-plan/paymentPlanRules.ts'
import { adminCashConfirmable, cashConfirmerLabel } from '../src/features/payments/paymentDeskDisplay.ts'
import { ENDPOINTS } from '../src/services/api/endpoints.ts'

const root = new URL('../', import.meta.url)
const srcDir = path.join(root.pathname.replace(/^\/(\w:)/, '$1'), 'src')
const sources = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    return statSync(full).isDirectory() ? sources(full) : /\.(ts|tsx)$/.test(name) ? [full] : []
  })

const row = (attempt, lines = []) => ({
  attempt: { method: 'CASH', status: 'PENDING', contractId: null, ...attempt },
  lines: lines.map((itemType) => ({ itemType })),
})

describe('bàn thu tiền: ai xác nhận tiền mặt', () => {
  test('quản trị xác nhận hợp đồng trả 100% cũ và báo giá lắp đặt trả trước', () => {
    assert.equal(adminCashConfirmable(row({ contractId: 'c1' }), 'admin'), true)
    assert.equal(adminCashConfirmable(row({}, ['INSTALLATION_QUOTATION']), 'admin'), true)
  })

  test('khoản 30/70, báo giá hậu mãi, gói dịch vụ: kỹ thuật viên xác nhận (409 PAYMENT_CASH_CONFIRMED_BY_TECHNICIAN)', () => {
    for (const lines of [
      ['CONTRACT_INSTALLMENT'],
      ['REPAIR_QUOTATION'],
      ['DISASTER_PACKAGE'],
      ['INSTALLATION_QUOTATION', 'MAINTENANCE_PACKAGE'],
      [],
    ])
      assert.equal(adminCashConfirmable(row({}, lines), 'admin'), false, lines.join(','))
  })

  test('kinh doanh, quản lý không xác nhận gì; lần không còn chờ tiền mặt thì không', () => {
    for (const viewer of ['sales', 'manager', 'technician'])
      assert.equal(adminCashConfirmable(row({ contractId: 'c1' }), viewer), false, viewer)
    assert.equal(adminCashConfirmable(row({ contractId: 'c1', status: 'PAID' }), 'admin'), false)
    assert.equal(adminCashConfirmable(row({ contractId: 'c1', method: 'ONLINE' }), 'admin'), false)
  })

  test('người xác nhận: kỹ thuật viên không kèm ảnh, nhân viên luôn kèm ảnh phiếu thu', () => {
    const paid = { method: 'CASH', status: 'PAID', confirmedByUserId: 'u1' }
    assert.equal(cashConfirmerLabel({ ...paid, evidenceFileId: null }), 'Kỹ thuật viên xác nhận đã nhận tiền')
    assert.match(cashConfirmerLabel({ ...paid, evidenceFileId: 'f1' }), /Nhân viên/)
    assert.equal(cashConfirmerLabel({ ...paid, confirmedByUserId: null }), null)
    assert.equal(cashConfirmerLabel({ ...paid, status: 'PENDING' }), null)
    assert.equal(cashConfirmerLabel({ ...paid, method: 'ONLINE' }), null)
  })
})

describe('chặng của hợp đồng 30/70', () => {
  test('có chặng "đã ký, chờ trả 30%"; bản nháp là đang chuẩn bị, chờ ký (không còn "chờ trả 30%")', () => {
    assert.match(PAYMENT_PLAN_STAGES.SIGNED_AWAITING_DEPOSIT.customer, /30%/)
    assert.doesNotMatch(PAYMENT_PLAN_STAGES.DRAFT_CREATED.staff, /trả 30%/)
    assert.doesNotMatch(PAYMENT_PLAN_STAGES.READY_FOR_INSTALLATION.staff, /giấy/)
  })

  test('khách có việc ở bước ký, trả 30% sau khi ký, trả 70%', () => {
    for (const stage of ['DRAFT_CREATED', 'SIGNED_AWAITING_DEPOSIT', 'BALANCE_DUE', 'BALANCE_OVERDUE'])
      assert.ok(CUSTOMER_TODO_PLAN_STAGES.includes(stage), stage)
    const c = (stage) => ({ status: 'SIGNED', paymentCompleted: false, paymentAttemptId: null, paymentPlan: { stage } })
    assert.equal(isCustomerTodo(c('SIGNED_AWAITING_DEPOSIT')), true)
    assert.equal(isCustomerTodo(c('READY_FOR_INSTALLATION')), false)
  })

  test('khoản 30% của hợp đồng đã ký không bị coi là "đã qua bước trả 30%"', () => {
    assert.equal(installmentWaitReason({ kind: 'DEPOSIT', status: 'DUE' }, 'SIGNED'), null)
    assert.equal(installmentWaitReason({ kind: 'DEPOSIT', status: 'DUE' }, 'DRAFT'), null)
    assert.equal(installmentWaitReason({ kind: 'DEPOSIT', status: 'DUE' }, 'AWAITING_SIGNATURE'), 'deposit-closed')
  })
})

describe('không còn gọi lệnh đã gỡ (410 ENDPOINT_RETIRED)', () => {
  test('ENDPOINTS không còn duyệt / trả lại kỹ thuật, gửi / xét duyệt phiếu thu', () => {
    assert.equal(ENDPOINTS.managerContractReview.approve, undefined)
    assert.equal(ENDPOINTS.managerContractReview.return, undefined)
    assert.equal(ENDPOINTS.staffSigning.reject('c1'), '/contracts/c1/signing/reject')
    assert.equal(ENDPOINTS.customerSigning.sign('c1'), '/customers/me/contracts/c1/signing/sign')
  })

  test('không file nào trong src dựng đường dẫn đã gỡ', () => {
    const retired = [
      /technical-review\/approve/,
      /technical-review\/return/,
      /payment\/cash-receipt[`'"]/,
      /package-payments\/[^`'"]*\/cash-receipt[`'"]/,
      /cash-receipts\/\$\{[^}]+\}\/(accept|reject)/,
      /customers\/me\/contracts\/\$\{[^}]+\}\/signed-document/,
    ]
    for (const file of sources(srcDir)) {
      const text = readFileSync(file, 'utf8')
      for (const pattern of retired) assert.doesNotMatch(text, pattern, `${path.relative(srcDir, file)} ${pattern}`)
    }
  })
})

describe('41c6517: bắt đầu thi công gọn, không hoàn tiền', () => {
  test('lệnh mới của kỹ thuật viên: báo công trình chưa an toàn, xác nhận điều kiện khảo sát', () => {
    assert.equal(
      ENDPOINTS.technicianInstallations.safetyCheck('p1'),
      '/technicians/me/installation-projects/p1/safety-check',
    )
    assert.equal(
      ENDPOINTS.technicianOnSiteSurvey.confirmConditions('a1'),
      '/technicians/me/appointments/a1/onsite-survey/conditions/confirm',
    )
    assert.equal(ENDPOINTS.installationReadiness, undefined)
  })

  test('chưa xác nhận an toàn hoặc đã báo sự cố thì vẫn bắt đầu được bằng lần xác nhận mới', () => {
    assert.deepEqual([...START_CONFIRMABLE_REASONS].sort(), [
      'INSTALLATION_SITE_ISSUE_REPORTED',
      'INSTALLATION_SITE_SAFETY_NOT_CONFIRMED',
    ])
  })

  test('không file nào gọi hoàn tiền hay duyệt điều kiện thi công', () => {
    const retired = [/after-sales\/refunds/, /financial-review/, /installation-projects\/\$\{[^}]+\}\/readiness/]
    for (const file of sources(srcDir)) {
      const text = readFileSync(file, 'utf8')
      for (const pattern of retired) assert.doesNotMatch(text, pattern, `${path.relative(srcDir, file)} ${pattern}`)
    }
  })

  test('trả hai lần hiện là đã nhận, chưa áp; không hứa hoàn tiền', () => {
    assert.equal(STAFF_PAYMENT_ATTEMPT_STATUSES.REFUND_REQUIRED.label, 'Đã nhận, chưa áp')
    assert.doesNotMatch(STAFF_PAYMENT_ATTEMPT_STATUSES.REVIEW_REQUIRED.label, /hoàn/i)
  })
})

describe('trang hợp đồng: hợp đồng ký trên ứng dụng thay khối hợp đồng giấy', () => {
  const pkg = (state, blockers = [], pendingResetRequest = null) => ({ state, blockers, pendingResetRequest })

  test('ký trên ứng dụng ở mọi bước, kể cả chưa sẵn sàng ký', () => {
    for (const state of ['NOT_READY', 'AWAITING_CUSTOMER_SIGNATURE', 'AWAITING_COMPANY_SIGNATURE', 'SIGNED_IN_APP'])
      assert.equal(isInAppSigning(pkg(state)), true, state)
    assert.equal(isInAppSigning(pkg('NOT_READY', ['CONTRACT_NOT_FINALIZED', 'WARRANTY_POLICY_MISSING'])), true)
  })

  test('hợp đồng giấy hoặc quy trình cũ giữ các khối cũ', () => {
    assert.equal(isInAppSigning(pkg('SIGNED_ON_PAPER')), false)
    assert.equal(isInAppSigning(pkg('NOT_READY', ['LEGACY_CONTRACT_PAPER_FLOW_ONLY'])), false)
    assert.equal(isInAppSigning(pkg('NOT_READY', ['PAPER_SIGNATURE_IN_PROGRESS'])), false)
  })

  test('câu tình trạng theo người xem', () => {
    assert.match(inAppContractNote(pkg('AWAITING_CUSTOMER_SIGNATURE'), 'customer'), /rồi ký/)
    assert.match(inAppContractNote(pkg('AWAITING_CUSTOMER_SIGNATURE'), 'technician'), /Chờ khách ký/)
    assert.match(
      inAppContractNote(pkg('AWAITING_COMPANY_SIGNATURE'), 'customer'),
      /Chờ quản lý Smart Solar ký xác nhận/,
    )
    assert.match(inAppContractNote(pkg('AWAITING_COMPANY_SIGNATURE'), 'manager'), /ký xác nhận hoặc từ chối/)
    assert.match(inAppContractNote(pkg('AWAITING_COMPANY_SIGNATURE'), 'technician'), /chờ quản lý ký xác nhận/)
    assert.match(inAppContractNote(pkg('SIGNED_IN_APP'), 'customer'), /Bản PDF bên dưới/)
    assert.match(inAppContractNote(pkg('NOT_READY'), 'customer'), /đang hoàn tất/)
    const reset = { requestId: 'r', signingSession: 1, requestedAt: '2026-12-12T00:00:00Z', reason: 'Sai địa chỉ' }
    assert.match(inAppContractNote(pkg('NOT_READY', ['SIGNING_RESET_PENDING'], reset), 'customer'), /ký lại/)
  })

  test('trang hợp đồng khách, nhân viên và kỹ thuật viên đều gắn khối hợp đồng ký trên ứng dụng', () => {
    for (const file of [
      'pages/customer/contract-page.tsx',
      'pages/contract-page.tsx',
      'features/contracts/tech-contract/TechPlanContract.tsx',
    ]) {
      const code = readFileSync(path.join(srcDir, file), 'utf8')
      assert.match(code, /InAppContractPanel/, file)
      assert.match(code, /InAppContractContent/, file)
    }
  })
})
