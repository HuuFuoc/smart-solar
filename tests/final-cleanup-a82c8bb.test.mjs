// Đồng bộ với backend a82c8bb (SMARTSOLAR_FINAL_CLEANUP_WEB_HANDOFF.md): bỏ thu hồi công nợ, phiếu thu tiền mặt, đặt lượt bảo trì định kỳ,
// checklist thi công; gói gia hạn bảo hành một tấm mỗi đơn; giỏ báo giá chỉ chọn mới gói thiên tai; quá hạn lấy số của backend.
// Chạy: npm test
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import {
  canRenewKind,
  isRenewable,
  isSinglePanelKind,
  mayRenew,
  panelPurchaseBody,
  renewalBody,
  pickSinglePanel,
  singlePanelError,
  singlePanelOf,
  singlePanelRejection,
} from '../src/features/after-sales/panelCoverageRules.ts'
import { cartPackageKinds, isSelectableBundledKind } from '../src/features/quotations/bundledPackageRules.ts'
import { RATE_LIMIT_BACKOFF_MS, pollWithBackoff } from '../src/features/payment-plan/pollBackoff.ts'
import { financeKpis } from '../src/features/admin-dashboard/financeMapping.ts'

const root = new URL('..', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')

describe('gia hạn bảo hành: một tấm mỗi đơn (ServicePackageHandlers.PlanPanelPurchaseAsync)', () => {
  test('chỉ gia hạn bảo hành là gói một tấm; thiên tai giữ cách chọn cũ', () => {
    assert.equal(isSinglePanelKind('WARRANTY_EXTENSION'), true)
    assert.equal(isSinglePanelKind('DISASTER_PROTECTION'), false)
  })

  test('chưa chọn thì chặn; chọn tấm khác là thay hẳn tấm cũ', () => {
    assert.ok(singlePanelError({}))
    let selection = pickSinglePanel('A')
    selection = pickSinglePanel('B')
    assert.equal(singlePanelOf(selection), 'B')
    assert.equal(singlePanelError(selection), null)
    assert.equal(singlePanelOf({ A: 1, B: 1 }), null, 'hai tấm không hợp lệ')
    assert.equal(singlePanelOf({ A: 2 }), null)
  })

  test('đơn gửi đúng một tấm, units 1, quantity 1, kèm id gói gia hạn bảo hành', () => {
    const body = panelPurchaseBody({
      contractId: 'k1',
      kind: 'WARRANTY_EXTENSION',
      packageId: 'we',
      selection: pickSinglePanel('A'),
      paymentMethod: 'ONLINE',
    })
    assert.deepEqual(body.targetAssets, [{ assetId: 'A', units: 1 }])
    assert.equal(body.quantity, 1)
    assert.equal(body.warrantyExtensionPackageId, 'we')
    assert.equal('maintenancePackageId' in body, false)
  })

  test('lỗi 400 SERVICE_PANEL_SELECTION_VALIDATION_FAILED đọc details.requestedPanels', () => {
    assert.match(singlePanelRejection({ requestedPanels: 3 }), /có 3 tấm/)
    assert.match(singlePanelRejection(null), /đúng một tấm/)
  })

  test('màn mua dùng radio, không có "tất cả tấm" và khoá nút tới khi chọn đúng một tấm', () => {
    const src = read('src/features/after-sales/PanelPurchaseDialog.tsx')
    assert.match(src, /const mode: Mode = full \? 'DEFAULT' : !single && fallback > 0 \? pickedMode : 'PICK'/)
    assert.match(src, /<Radio/)
    assert.match(src, /\(single && !singleAsset\)/)
  })
})

describe('gói dịch vụ: bảo trì định kỳ đã ngừng', () => {
  test('form quản trị chỉ còn thiên tai và gia hạn bảo hành, không còn visitMonths', () => {
    const dialog = read('src/features/after-sales/PackageFormDialog.tsx')
    assert.match(dialog, /\[SERVICE_PACKAGE_KINDS\.disasterProtection, SERVICE_PACKAGE_KINDS\.warrantyExtension\]/)
    assert.doesNotMatch(read('src/features/after-sales/packageForm.ts'), /visitMonths:/)
    assert.doesNotMatch(read('src/types/req/adminAfterSalesReq.ts'), /visitMonths/)
  })

  test('khách không còn mua / đặt lượt bảo trì định kỳ; bảo trì một lần vẫn còn', () => {
    const page = read('src/pages/customer/packages-page.tsx')
    assert.doesNotMatch(page, /SERVICE_PACKAGE_KINDS\.maintenance|useBookMaintenanceMutation|PreferredTimeDialog/)
    const endpoints = read('src/services/api/endpoints.ts')
    assert.doesNotMatch(endpoints, /bookMaintenance|maintenance\/\$\{/)
    assert.match(endpoints, /one-time-maintenance/)
  })

  test('giỏ báo giá: chỉ chọn mới gói thiên tai, lựa chọn bảo trì cũ vẫn hiện để bỏ', () => {
    assert.equal(isSelectableBundledKind('DISASTER_PROTECTION'), true)
    assert.equal(isSelectableBundledKind('MAINTENANCE'), false)
    assert.deepEqual(cartPackageKinds({ servicePackages: [] }), ['DISASTER_PROTECTION'])
    assert.deepEqual(cartPackageKinds({ servicePackages: [{ kind: 'MAINTENANCE' }] }), [
      'MAINTENANCE',
      'DISASTER_PROTECTION',
    ])
  })
})

describe('thu hồi công nợ và phiếu thu đã bỏ', () => {
  test('không còn route, trang, hook hay service', () => {
    const endpoints = read('src/services/api/endpoints.ts')
    assert.doesNotMatch(endpoints, /'\/collections|cash-receipts/)
    const paths = read('src/routes/paths.ts')
    assert.doesNotMatch(paths, /collections|cash-receipts/)
    for (const file of [
      'src/pages/collections-page.tsx',
      'src/pages/collection-page.tsx',
      'src/pages/cash-receipts-page.tsx',
      'src/pages/cash-receipt-page.tsx',
      'src/hooks/useCollections.ts',
      'src/hooks/useCashReceipts.ts',
      'src/services/collectionService.ts',
      'src/services/cashReceiptService.ts',
    ])
      assert.equal(existsSync(new URL(file, root)), false, file)
  })

  test('kiểu dữ liệu không còn trường đã bỏ; khoản trả có overdueNotifiedAt', () => {
    const plan = read('src/types/res/paymentPlanRes.ts')
    assert.doesNotMatch(
      plan,
      /legalReviewRequired|collection:|currentCashReceipt|cashReceipts|openCollectionCasesByStatus/,
    )
    assert.match(plan, /overdueNotifiedAt\?: string \| null/)
    assert.match(plan, /overdueInstallments: MoneyBucket/)
    assert.doesNotMatch(read('src/types/res/customerAfterSalesRes.ts'), /receiptStatus: |remainingVisits|entitlements:/)
    assert.doesNotMatch(read('src/types/res/managerInstallationsRes.ts'), /checklist:/)
    assert.doesNotMatch(read('src/types/res/adminAfterSalesRes.ts'), /openInstallationSlotOffers/)
  })

  test('PAYMENT_CASH_RECEIPT_UNDER_REVIEW không còn; hai mã phiếu thu backend vẫn trả được giữ lại', () => {
    const errors = read('src/services/api/errors.ts')
    assert.doesNotMatch(errors, /PAYMENT_CASH_RECEIPT_UNDER_REVIEW/)
    assert.match(errors, /PAYMENT_CASH_RECEIPT_CONTEXT_MISMATCH:/)
    assert.match(errors, /PAYMENT_CASH_RECEIPT_DUPLICATE:/)
    assert.match(errors, /PAYMENT_CASH_SELECTED:/)
  })

  test('hỏi lại trạng thái thanh toán giãn nhịp khi bị giới hạn số lần', () => {
    assert.equal(pollWithBackoff(4_000, null), 4_000)
    assert.equal(pollWithBackoff(4_000, { status: 429 }), RATE_LIMIT_BACKOFF_MS)
    assert.equal(pollWithBackoff(4_000, { status: 429, retryAfter: 120 }), 120_000)
    assert.equal(pollWithBackoff(false, { status: 429 }), false)
  })
})

describe('dashboard', () => {
  test('chỉ số bảo trì đã hoàn thành có nhãn trung tính; không còn gói bảo trì đang hiệu lực', () => {
    const common = read('src/common/afterSales.ts')
    assert.match(common, /completed_maintenance_visits: \{ label: 'Lượt bảo trì đã hoàn thành' \}/)
    assert.doesNotMatch(common, /active_maintenance_subscriptions|ENTITLEMENT_STATUSES/)
  })

  test('báo cáo tài chính quản trị hiện ba chỉ số quá hạn của backend, không còn biểu đồ hồ sơ công nợ', () => {
    const section = read('src/features/admin-dashboard/AdminFinanceSection.tsx')
    for (const label of ['Khoản thanh toán quá hạn', 'Tổng tiền quá hạn', 'Khoản quá hạn đã được thông báo'])
      assert.ok(section.includes(label), label)
    assert.doesNotMatch(section, /COLLECTION_STATUSES|Công nợ đang theo dõi/)
  })
})

describe('đợt sửa tiếp theo trên a82c8bb', () => {
  const bucket = (key, count = 0, amount = 0) => ({ key, count, amount })
  const finance = (over = {}) => ({
    paymentPlanContracts: bucket('P'),
    legacyContracts: bucket('L'),
    outstanding: bucket('O'),
    outstandingDueNow: bucket('N'),
    balancesOverdue: bucket('BO'),
    fullyPaid: bucket('F'),
    depositsCollected: bucket('D'),
    balancesCollected: bucket('B'),
    legacyContractPaymentsCollected: bucket('LC'),
    unapplied: bucket('U'),
    overdueInstallments: bucket('OVERDUE_INSTALLMENTS', 4, 280_000_000),
    overdueCustomersNotified: 3,
    ...over,
  })

  test('chỉ số đã thông báo là số KHOẢN (FinanceOverviewQueries), nhãn không gọi là khách hàng', () => {
    const k = financeKpis(finance())
    assert.deepEqual(
      [k.overdueInstallments.count, k.overdueInstallments.amount, k.overdueNotified],
      [4, 280_000_000, 3],
    )
    const section = read('src/features/admin-dashboard/AdminFinanceSection.tsx')
    assert.doesNotMatch(
      section + read('src/features/admin-dashboard/FinanceOverview.tsx'),
      /Khách hàng quá hạn|khoản khách hàng quá hạn/,
    )
    assert.match(section, /Khoản quá hạn đã được thông báo/)
  })

  test('máy chủ thiếu số liệu quá hạn thì là chưa có (null), không phải 0', () => {
    const k = financeKpis(finance({ overdueInstallments: undefined, overdueCustomersNotified: undefined }))
    assert.equal(k.overdueInstallments, null)
    assert.equal(k.overdueNotified, null)
  })

  test('gia hạn bảo hành (backend 97b8329, sau deb4f30): mở theo renewableSubscriptionIds, giữ renewsSubscriptionId, không gửi tấm', () => {
    assert.equal(canRenewKind('WARRANTY_EXTENSION'), true)
    assert.equal(canRenewKind('MAINTENANCE'), false)
    const term = {
      kind: 'WARRANTY_EXTENSION',
      coverageScope: 'PANEL',
      status: 'ACTIVE',
      endsAt: '2099-01-01T00:00:00+07:00',
    }
    assert.equal(mayRenew(term), true)
    assert.equal(mayRenew({ ...term, endsAt: '2001-01-01T00:00:00+07:00' }), false, 'đã hết thì không gia hạn')
    const view = { kinds: [{ kind: 'WARRANTY_EXTENSION', renewableSubscriptionIds: ['s1'] }] }
    assert.equal(isRenewable(view, 'WARRANTY_EXTENSION', 's1'), true)
    assert.equal(isRenewable(view, 'WARRANTY_EXTENSION', 's2'), false)
    const body = renewalBody({
      contractId: 'k',
      kind: 'WARRANTY_EXTENSION',
      packageId: 'we',
      renewsSubscriptionId: 's1',
      paymentMethod: 'ONLINE',
    })
    assert.deepEqual(body, {
      contractId: 'k',
      warrantyExtensionPackageId: 'we',
      includeContract: false,
      paymentMethod: 'ONLINE',
      renewsSubscriptionId: 's1',
    })
    assert.equal('targetAssets' in body, false)
    assert.equal('quantity' in body, false)
    assert.equal('disasterPackageId' in body, false)
  })

  test('gia hạn gói thiên tai vẫn chạy như cũ', () => {
    const term = {
      kind: 'DISASTER_PROTECTION',
      coverageScope: 'PANEL',
      status: 'ACTIVE',
      endsAt: '2099-01-01T00:00:00+07:00',
    }
    assert.equal(mayRenew(term), true)
    const view = { kinds: [{ kind: 'DISASTER_PROTECTION', renewableSubscriptionIds: ['s1'] }] }
    assert.equal(isRenewable(view, 'DISASTER_PROTECTION', 's1'), true)
    const body = renewalBody({
      contractId: 'k',
      kind: 'DISASTER_PROTECTION',
      packageId: 'p',
      renewsSubscriptionId: 's1',
      paymentMethod: 'ONLINE',
    })
    assert.deepEqual(body, {
      contractId: 'k',
      disasterPackageId: 'p',
      includeContract: false,
      paymentMethod: 'ONLINE',
      renewsSubscriptionId: 's1',
    })
  })

  test('đơn gia hạn bảo hành: một tấm, units 1, quantity 1, không gộp hợp đồng, không kèm gói thiên tai', () => {
    const body = panelPurchaseBody({
      contractId: 'k',
      kind: 'WARRANTY_EXTENSION',
      packageId: 'we',
      selection: pickSinglePanel('A'),
      paymentMethod: 'CASH',
    })
    assert.deepEqual(body, {
      contractId: 'k',
      warrantyExtensionPackageId: 'we',
      includeContract: false,
      paymentMethod: 'CASH',
      quantity: 1,
      targetAssets: [{ assetId: 'A', units: 1 }],
    })
    // Lô chưa định danh từng tấm không chọn riêng một tấm được
    assert.ok(read('src/features/after-sales/PanelPurchaseDialog.tsx').includes('available === 0 || panel.isLot'))
  })

  test('điều kiện thi công còn nguyên: hợp đồng đủ chữ ký và đã nhận cọc, khảo sát lắp được, không còn checklist', () => {
    const panel = read('src/features/installation-projects/ChecklistPanel.tsx')
    for (const part of ['project.startConditions', 'contractReady', 'surveyFeasible', '<SurveyFeasibility'])
      assert.ok(panel.includes(part), part)
    assert.ok(!panel.includes('project.checklist'))
    assert.ok(read('src/features/installations/StartInstallation.tsx').includes('view.canStart'))
    assert.ok(
      read('src/services/api/endpoints.ts').includes(
        '/customers/me/installation-projects/${encode(projectId)}/acceptance',
      ),
    )
  })
})

describe('đặt giờ khảo sát', () => {
  test('hôm nay hết giờ đặt được thì không báo "kín lịch" (backend dùng chung mã SCHEDULE_CONFLICT)', () => {
    const src = read('src/features/scheduling/SlotPicker.tsx')
    assert.ok(src.includes("date === today && slots.data?.coverageStatus === 'SCHEDULE_CONFLICT'"))
    assert.ok(src.includes('Hôm nay không còn giờ đặt được'))
  })
})
