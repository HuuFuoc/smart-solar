// Luật Business V3 (backend a36a92c): cấu hình bảo hành, ký trên ứng dụng, hạng mục có mã lỗi, bảo hành một phần, thiết bị sửa không
// được và hoàn tiền. Chạy: npm test
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { canTryUnrepairedReturn } from '../src/features/after-sales/pickupRules.ts'
import {
  coverageCheck,
  diagnosisBlocks,
  factError,
  failedPickupActions,
  correctableFacts,
  missingConditionText,
  pickupResolution,
  replacementEntitled,
  suggestedCoverage,
} from '../src/features/after-sales/structuredRules.ts'
import {
  approvedReplacements,
  coveredCharges,
  customComponentError,
  payableKinds,
  quotableItems,
  replacementsBody,
} from '../src/features/after-sales/technicianVisitRules.ts'
import {
  blockerText,
  canCompanySign,
  canCustomerSign,
  canRequestReset,
  reviewStatusMeta,
  openBlockers,
  signedByCustomerOnly,
  supplementErrors,
  supplementKey,
} from '../src/features/contract-review/reviewDisplay.ts'
import { faultApplies, faultErrors, emptyPolicyDraft, policyErrors } from '../src/features/warranty/policyForm.ts'
import { checkIsVacuous, missingFaultScopes } from '../src/features/warranty/warrantyDisplay.ts'

describe('cấu hình bảo hành', () => {
  test('mã lỗi chung chung bị chặn, mã cụ thể thì được', () => {
    const draft = { name: 'Lỗi', description: '', appliesTo: ['PANEL'], diagnosticConditions: '', isActive: true }
    assert.ok(faultErrors({ ...draft, code: 'PANEL_OTHER' }).code)
    assert.ok(faultErrors({ ...draft, code: '1X' }).code)
    assert.deepEqual(faultErrors({ ...draft, code: 'panel_hotspot' }), {})
  })
  test('form chính sách không điền sẵn số liệu: để trống thì báo thiếu thời hạn, phạm vi, nguồn', () => {
    const errors = policyErrors(emptyPolicyDraft('MANUFACTURER'))
    for (const key of ['productId', 'durationMonths', 'remedyScope', 'sourceReference']) assert.ok(errors[key], key)
  })
  test('mã lỗi ghép được vào chính sách theo phạm vi; mã đã tắt thì không', () => {
    const fault = { appliesTo: ['PANEL'], isActive: true }
    assert.equal(faultApplies(fault, 'MANUFACTURER', 'SOLAR_PANEL'), true)
    assert.equal(faultApplies(fault, 'MANUFACTURER', 'INVERTER'), false)
    assert.equal(faultApplies(fault, 'INSTALLATION_WORKMANSHIP', null), false)
    assert.equal(faultApplies({ ...fault, isActive: false }, 'REPAIR_WORKMANSHIP', null), false)
  })
  test('mục kiểm tra không có gì để kiểm thì không tính là đạt; đọc được phạm vi còn thiếu mã lỗi', () => {
    const check = (code, ready, detail = null) => ({ code, ready, detail })
    const view = { checks: [check('DIAGNOSTIC_FAULTS', false, 'no active fault code for: PANEL, METER')] }
    assert.deepEqual(missingFaultScopes(view), ['PANEL', 'METER'])
    assert.equal(checkIsVacuous(view, 'POLICY_FAULT_DEFINITIONS'), true)
    const active = { checks: [check('REPAIR_WORKMANSHIP_POLICY', true)] }
    assert.equal(checkIsVacuous(active, 'POLICY_FAULT_DEFINITIONS'), false)
  })
})

describe('ký trên ứng dụng', () => {
  const customer = { party: 'CUSTOMER', status: 'VALID' }
  const company = { party: 'COMPANY', status: 'VALID' }
  const ready = {
    state: 'AWAITING_COMPANY_SIGNATURE',
    blockers: [],
    documentHash: 'h',
    approvedRevision: 2,
    pendingResetRequest: null,
    signatures: [customer],
  }
  test('công ty chỉ ký sau khách, đủ điều kiện, và chỉ quản lý (V4: quản trị không ký)', () => {
    assert.equal(canCompanySign(ready, 'manager'), true)
    assert.equal(canCompanySign(ready, 'sales'), false)
    assert.equal(canCompanySign(ready, 'admin'), false)
    assert.equal(canCompanySign({ ...ready, state: 'AWAITING_CUSTOMER_SIGNATURE' }, 'manager'), false)
    assert.equal(canCompanySign({ ...ready, blockers: ['WARRANTY_POLICY_MISSING'] }, 'manager'), false)
    assert.equal(canCompanySign({ ...ready, pendingResetRequest: {} }, 'manager'), false)
  })
  test('khách ký trên web khi tới bước của khách, không còn chặn và đã có nội dung khoá', () => {
    const awaiting = { ...ready, state: 'AWAITING_CUSTOMER_SIGNATURE', signingContent: {} }
    assert.equal(canCustomerSign(awaiting), true)
    assert.equal(canCustomerSign({ ...awaiting, blockers: ['CONTRACT_NOT_FINALIZED'] }), false)
    assert.equal(canCustomerSign({ ...awaiting, signingContent: null }), false)
    assert.equal(canCustomerSign({ ...awaiting, state: 'AWAITING_COMPANY_SIGNATURE' }), false)
  })
  test('V4: PENDING_REVIEW là đã hoàn tất chờ ký, APPROVED là hai bên đã ký; chặn mới có câu riêng', () => {
    assert.equal(reviewStatusMeta('PENDING_REVIEW').label, 'Đã hoàn tất, chờ ký')
    assert.equal(reviewStatusMeta('APPROVED').label, 'Hai bên đã ký')
    assert.equal(reviewStatusMeta(null).tone, 'neutral')
    assert.match(blockerText('CONTRACT_NOT_FINALIZED'), /chưa hoàn tất/)
    assert.match(blockerText('WARRANTY_POLICY_MISSING'), /chính sách bảo hành/)
  })
  test('rút hoặc đề nghị ký lại chỉ khi mới có chữ ký còn hiệu lực của khách', () => {
    assert.equal(signedByCustomerOnly(ready), true)
    assert.equal(signedByCustomerOnly({ signatures: [customer, company] }), false)
    assert.equal(signedByCustomerOnly({ signatures: [{ ...customer, status: 'WITHDRAWN' }] }), false)
    assert.equal(canRequestReset({ ...ready, pendingResetRequest: {} }, 'manager'), false)
  })
  test('đã ký xong thì không hiện điều kiện chặn', () => {
    assert.deepEqual(openBlockers({ state: 'SIGNED_IN_APP', blockers: ['CONTRACT_SIGNED'] }), [])
    assert.deepEqual(openBlockers({ state: 'NOT_READY', blockers: ['CONTRACT_NOT_FINALIZED'] }), [
      'CONTRACT_NOT_FINALIZED',
    ])
  })
  test('thông tin bổ sung: khoá không dấu, không ghi đè dữ liệu đã có, không chèn giá', () => {
    // "Số CCCD" là mục gợi ý, gửi đúng khoá identityNumber của backend; mục tự đặt thì bỏ dấu
    assert.equal(supplementKey('Số CCCD'), 'identityNumber')
    assert.equal(supplementKey('Số nhà phụ'), 'So_nha_phu')
    const rows = [
      { label: 'fullName', value: 'x' },
      { label: 'Unit price', value: '1' },
      { label: 'Số CCCD', value: '' },
      { label: 'Ghi chú', value: 'Có cổng phụ' },
    ]
    assert.deepEqual(Object.keys(supplementErrors(rows, { fullName: 'A' })), ['0', '1', '2'])
  })

  test('khách hàng cá nhân (9b9a1c5): không bổ sung mục doanh nghiệp', () => {
    const rows = [
      { label: 'companyName', value: 'Công ty A' },
      { label: 'tax_code', value: '0312' },
      { label: 'Representative-Name', value: 'B' },
      { label: 'Lối vào công trình', value: 'Cổng sau' },
    ]
    assert.deepEqual(Object.keys(supplementErrors(rows, {})), ['0', '1', '2'])
  })
})

const candidate = (warrantyType, result, over = {}) => ({
  warrantyType,
  result,
  reasonCodes: [],
  missingConditions: [],
  remedyScope: [],
  policySnapshotId: 's1',
  ...over,
})
const request = { withinInstallationWarranty: true, withinRepairWarranty: false, claim: null }

describe('chốt chi phí hạng mục có mã lỗi', () => {
  test('còn bảo hành miễn phí thì không tính tiền được', () => {
    const e = { candidates: [candidate('MANUFACTURER', 'ELIGIBLE')] }
    assert.equal(coverageCheck(e, 'MANUFACTURER_WARRANTY', request).blocked, null)
    assert.ok(coverageCheck(e, 'CHARGEABLE', request).blocked)
    assert.equal(suggestedCoverage(e, request), 'MANUFACTURER_WARRANTY')
  })
  test('cần xác nhận thì chặn cả hai hướng; hồ sơ cũ không ghi điều khoản thì cho chọn kèm lý do', () => {
    const review = {
      candidates: [candidate('MANUFACTURER', 'REQUIRES_REVIEW', { reasonCodes: ['CONDITIONS_UNCONFIRMED'] })],
    }
    assert.ok(coverageCheck(review, 'MANUFACTURER_WARRANTY', request).blocked)
    assert.ok(coverageCheck(review, 'CHARGEABLE', request).blocked)
    assert.equal(suggestedCoverage(review, request), '')
    const legacy = {
      candidates: [candidate('MANUFACTURER', 'REQUIRES_REVIEW', { reasonCodes: ['POLICY_SNAPSHOT_MISSING'] })],
    }
    assert.deepEqual(coverageCheck(legacy, 'MANUFACTURER_WARRANTY', request), { blocked: null, reasonRequired: true })
  })
  test('chưa xác định lỗi hoặc đang chờ sửa chẩn đoán thì chưa chốt được', () => {
    assert.equal(diagnosisBlocks({ diagnosisState: 'UNRESOLVED' }), true)
    assert.equal(diagnosisBlocks({ diagnosisState: 'CORRECTION_REQUIRED' }), true)
    assert.equal(diagnosisBlocks({ diagnosisState: 'CLASSIFIED' }), false)
    assert.equal(diagnosisBlocks({ diagnosisState: null }), false)
  })
  test('đủ bằng chứng phải kèm ảnh; quản lý ghi thông tin luôn kèm ảnh', () => {
    assert.match(factError('SUFFICIENT', [], 'Có ảnh'), /ảnh/)
    assert.equal(factError('SUFFICIENT', ['e1'], 'Có ảnh'), null)
    assert.ok(factError('SATISFIED', [], ' '))
    assert.match(factError('SATISFIED', [], 'Đạt', true), /ảnh/)
  })
  test('thông tin quản lý được ghi (c8fd08f): không bắt buộc, theo điều khoản đã ký, không theo dòng còn thiếu', () => {
    const evaluation = {
      candidates: [
        // Được bảo hành ngay, không chờ xác nhận: vẫn ghi được loại trừ / điều kiện để sửa nếu kiểm tra thấy
        candidate('INSTALLATION_WORKMANSHIP', 'ELIGIBLE', {
          conditions: 'Lắp đúng thiết kế',
          exclusions: 'Không do va đập',
        }),
        // Thiếu ảnh của buổi: thêm mục bằng chứng, bỏ hậu tố tiếng Anh
        candidate('MANUFACTURER', 'REQUIRES_REVIEW', {
          missingConditions: ['EVIDENCE: Ảnh tem serial (no visit evidence yet)'],
        }),
        // Không có bản chụp hợp đồng: không có gì để ghi
        candidate('REPAIR_WORKMANSHIP', 'NOT_ELIGIBLE', { policySnapshotId: null, conditions: 'x' }),
      ],
    }
    const item = {
      diagnosisState: 'CLASSIFIED',
      status: 'OPEN',
      coverage: 'PENDING',
      evaluation,
      replacementEvaluation: null,
    }
    assert.deepEqual(
      correctableFacts(item).map((f) => `${f.warrantyType}:${f.fact}:${f.text}`),
      [
        'INSTALLATION_WORKMANSHIP:CONDITIONS:Lắp đúng thiết kế',
        'INSTALLATION_WORKMANSHIP:EXCLUSIONS:Không do va đập',
        'MANUFACTURER:EVIDENCE:Ảnh tem serial',
      ],
    )
    assert.deepEqual(correctableFacts({ ...item, coverage: 'INSTALLATION_WARRANTY' }), [])
    assert.deepEqual(correctableFacts({ ...item, diagnosisState: 'UNRESOLVED' }), [])
    assert.equal(
      missingConditionText('EVIDENCE: Ảnh tem serial (no visit evidence yet)'),
      'Bằng chứng bắt buộc: Ảnh tem serial (buổi chưa có ảnh)',
    )
  })
})

describe('bảo hành một phần', () => {
  const part = {
    itemId: 'i',
    coverage: 'MANUFACTURER_WARRANTY',
    status: 'OPEN',
    payableRemedies: ['REPAIR', 'TRANSPORT'],
  }
  test('phần bảo hành không chịu phải có trong báo giá, và chỉ phần đó', () => {
    assert.deepEqual(quotableItems([part, { ...part, payableRemedies: null }]), [part])
    assert.deepEqual(payableKinds(part), ['LABOR', 'TRANSPORT'])
    assert.deepEqual(coveredCharges(part, ['PARTS', 'LABOR', 'PARTS']), ['PARTS'])
    assert.deepEqual(coveredCharges({ payableRemedies: null }, ['PARTS']), [])
  })
  test('dòng tự nhập nhận loại vận chuyển', () => {
    const line = { key: 'k', name: 'Chở inverter', kind: 'TRANSPORT', quantity: '1', unitPrice: '200.000' }
    assert.equal(customComponentError(line), null)
    assert.ok(customComponentError({ ...line, kind: 'FEE' }))
  })
})

describe('thay thiết bị và thiết bị sửa không được', () => {
  test('yêu cầu có mã lỗi chỉ thay thiết bị đã được chốt cách sửa là thay; hạng mục cũ phải đã được làm (backend 2026-12-18)', () => {
    const assets = [{ assetId: 'a' }, { assetId: 'b' }]
    const item = {
      assetId: 'a',
      diagnosisState: 'CLASSIFIED',
      repairMethod: 'REPLACEMENT',
      repairMethodApproved: true,
      status: 'AUTHORIZED',
    }
    assert.deepEqual(approvedReplacements(assets, [item]), [assets[0]])
    assert.deepEqual(approvedReplacements(assets, [{ ...item, repairMethodApproved: false }]), [])
    // Hạng mục cũ (chưa chẩn đoán) chỉ cho thay thiết bị của chính nó, khi đã được làm và đã quyết định bảo hành hoặc đã trả
    const legacy = {
      ...item,
      diagnosisState: null,
      repairMethod: null,
      repairMethodApproved: false,
      coverage: 'MANUFACTURER_WARRANTY',
    }
    assert.deepEqual(approvedReplacements(assets, [legacy]), [assets[0]])
    assert.deepEqual(approvedReplacements(assets, [{ ...legacy, coverage: 'PENDING' }]), [])
  })
  test('thiết bị mới chọn từ danh mục thì gửi mã sản phẩm, cùng loại thì không', () => {
    const draft = {
      key: 'k',
      replacedAssetId: 'a',
      manufacturer: 'A',
      model: 'M',
      serialNumber: 'S',
      specifications: '',
    }
    assert.equal(replacementsBody([{ ...draft, choice: 'p1' }])[0].productId, 'p1')
    assert.equal('productId' in replacementsBody([{ ...draft, choice: 'same' }])[0], false)
  })

  const ITEM = '11111111-1111-1111-1111-111111111111'
  const NEW = '22222222-2222-2222-2222-222222222222'
  const receipt = { receiptNumber: 'PK-1', status: 'CONFIRMED' }
  const device = {
    originalSerialNumber: 'SN1',
    serviceItemId: ITEM,
    repairOutcome: 'NOT_REPAIRED',
    replacement: null,
    status: 'UNDER_REPAIR',
    coverage: 'CHARGEABLE',
  }
  const event = (eventType, detail, createdAt = '2026-12-11T01:00:00Z') => ({ eventType, detail, createdAt })
  test('đọc quyết định từ lịch sử, đúng thiết bị; tiền lấy sự kiện mới nhất', () => {
    const history = [
      event('FINANCIAL_REVIEW_REQUIRED', `item ${ITEM}: paid`),
      event('FAILED_REPAIR_REFUND_DUE', `item ${ITEM}: 100`, '2026-12-11T02:00:00Z'),
      event('CHARGEABLE_REPLACEMENT_PROPOSED', `PK-1: SN1; item ${NEW}; reason`),
      event('UNREPAIRED_RETURN_AUTHORIZED', 'PK-1: SN2; reason'),
    ]
    assert.deepEqual(pickupResolution(history, receipt, device), {
      replacementItemId: NEW,
      returnAuthorized: false,
      financial: 'REFUND_DUE',
    })
  })
  test('41c6517: sửa có trả tiền mà không sửa được chỉ ghi nhận, mới hơn lịch sử hoàn tiền cũ', () => {
    const history = [
      event('FAILED_REPAIR_REFUND_DUE', `item ${ITEM}: 100`),
      event('PAID_REPAIR_NOT_COMPLETED', `item ${ITEM}: quotation q1 (100 VND) was paid`, '2026-12-12T02:00:00Z'),
    ]
    assert.equal(pickupResolution(history, receipt, device).financial, 'UNRESOLVED')
    // Thiết bị khác không bị ảnh hưởng
    assert.equal(pickupResolution(history, receipt, { ...device, serviceItemId: NEW }).financial, null)
  })
  test('chưa quyết thì chỉ còn trả lại nguyên trạng (bỏ đề xuất thay có tính tiền); đề xuất cũ đã trả tiền thì chỉ ghi thiết bị thay', () => {
    const none = { replacementItemId: null, returnAuthorized: false, financial: null }
    assert.deepEqual(failedPickupActions(receipt, device, none, false, []), {
      returnUnrepaired: true,
      purchasedReplacement: false,
    })
    const paid = failedPickupActions(receipt, device, { ...none, replacementItemId: NEW }, false, [
      { itemId: NEW, status: 'AUTHORIZED' },
    ])
    assert.deepEqual(paid, { returnUnrepaired: false, purchasedReplacement: true })
  })
  test('bảo hành không gồm đổi thiết bị thì không được đổi miễn phí', () => {
    const diagnosis = (remedyScope) => ({
      diagnosisState: 'CLASSIFIED',
      evaluation: { candidates: [candidate('MANUFACTURER', 'ELIGIBLE', { remedyScope })] },
    })
    assert.equal(replacementEntitled('MANUFACTURER_WARRANTY', diagnosis(['REPAIR'])), false)
    assert.equal(replacementEntitled('MANUFACTURER_WARRANTY', diagnosis(['REPLACEMENT'])), true)
    assert.equal(replacementEntitled('CHARGEABLE', undefined), false)
  })
  test('kỹ thuật viên chỉ trả nguyên trạng trong buổi sửa đang làm', () => {
    const visit = { purpose: 'REPAIR', status: 'IN_PROGRESS', assignmentStatus: 'ACCEPTED' }
    assert.equal(canTryUnrepairedReturn(visit, receipt, device), true)
    assert.equal(canTryUnrepairedReturn({ ...visit, status: 'SCHEDULED' }, receipt, device), false)
    assert.equal(canTryUnrepairedReturn(visit, receipt, { ...device, repairOutcome: 'REPAIRED' }), false)
  })
})
