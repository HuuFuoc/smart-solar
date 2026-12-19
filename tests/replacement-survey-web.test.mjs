// Khảo sát rút gọn của lần mua thiết bị thay thế, mua từ buổi trả thiết bị, tổng hợp đồng một dòng (backend 75ce204). Chạy: npm test
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  compatibilityBody,
  compatibilityError,
  compatibilityFailure,
  compatibilityResult,
  emptyCompatibility,
  hasAppointmentId,
  reassessmentDetails,
  reassessmentReasonText,
  replacementSurveyPath,
  surveySourceLabel,
} from '../src/features/onsite-survey/replacementSurveyRules.ts'
import { canOfferPickupPurchase, openPurchaseOf } from '../src/features/after-sales/pickupRules.ts'
import {
  boughtReplacement,
  deviceConditionMeta,
  isOwnVisit,
  nextActionInfo,
} from '../src/features/after-sales/damagedDeviceRules.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const basis = (over = {}) => ({ confirmed: false, purchaseSurveyStatus: null, canConfirm: true, ...over })
const ready = (over = {}) => ({
  ...emptyCompatibility(),
  changes: 'none',
  fireSafetySuitability: 'SUITABLE',
  structuralSuitability: 'SUITABLE',
  electricalSuitability: 'SUITABLE',
  ...over,
})

describe('Màn của lịch khảo sát mua thiết bị', () => {
  test('đã xác nhận thì sang báo giá, không xác nhận lại', () => {
    assert.equal(
      replacementSurveyPath(basis({ confirmed: true, purchaseSurveyStatus: 'COMPLETED', canConfirm: false })),
      'confirmed',
    )
  })
  test('biên bản của lần mua đã hoàn thành bằng khảo sát đầy đủ thì mở lại biên bản đó, không khởi động lại', () => {
    assert.equal(
      replacementSurveyPath(basis({ purchaseSurveyStatus: 'COMPLETED', canConfirm: false })),
      'full-completed',
    )
  })
  test('biên bản gốc không dùng lại được thì khảo sát đầy đủ trên cùng lịch', () => {
    assert.equal(replacementSurveyPath(basis({ canConfirm: false })), 'full')
  })
  test('đang có bản nháp khảo sát đầy đủ thì mở lại bản nháp', () => {
    assert.equal(replacementSurveyPath(basis({ purchaseSurveyStatus: 'IN_PROGRESS' })), 'full')
  })
  test('còn lại thì xác nhận tương thích', () => {
    assert.equal(replacementSurveyPath(basis()), 'confirm')
  })
  test('lý do khảo sát lại bằng tiếng Việt, mã lạ không hiện mã', () => {
    assert.match(reassessmentReasonText('ORIGINAL_SURVEY_NOT_FOUND'), /không có biên bản khảo sát/)
    assert.match(reassessmentReasonText('STRUCTURAL_CHANGE_REQUIRED'), /kết cấu/)
    assert.doesNotMatch(reassessmentReasonText('SOMETHING_NEW'), /SOMETHING_NEW/)
  })
  test('đọc lý do và ô còn thiếu trong details của 409, dữ liệu lạ thì rỗng', () => {
    assert.deepEqual(
      reassessmentDetails({ reasons: ['ORIGINAL_SURVEY_INCOMPLETE'], missing: { fireSafetySuitability: ['x'] } }),
      { reasons: ['ORIGINAL_SURVEY_INCOMPLETE'], missing: ['fireSafetySuitability'] },
    )
    assert.deepEqual(reassessmentDetails(null), { reasons: [], missing: [] })
    assert.deepEqual(reassessmentDetails({ reasons: 'x', missing: [] }), { reasons: [], missing: [] })
  })
})

describe('Mẫu xác nhận tương thích', () => {
  test('không chọn sẵn: câu hỏi thay đổi và ba tiêu chí đều trống', () => {
    const d = emptyCompatibility()
    assert.equal(d.changes, null)
    assert.equal(d.fireSafetySuitability, null)
    assert.equal(d.structuralSuitability, null)
    assert.equal(d.electricalSuitability, null)
    assert.match(compatibilityError(d, true), /Trả lời câu hỏi/)
  })
  test('có thay đổi thì không gửi xác nhận, phải khảo sát đầy đủ', () => {
    assert.match(compatibilityError(ready({ changes: 'some', changeKinds: ['ELECTRICAL'] }), true), /khảo sát đầy đủ/)
  })
  test('phải tự đánh giá đủ ba tiêu chí', () => {
    assert.match(compatibilityError(ready({ electricalSuitability: null }), true), /Khả năng đấu nối điện/)
    assert.match(compatibilityError(ready({ fireSafetySuitability: null }), true), /PCCC/)
  })
  test('một tiêu chí không phù hợp là không lắp được và phải ghi lý do', () => {
    const d = ready({ structuralSuitability: 'NOT_SUITABLE' })
    assert.equal(compatibilityResult(d), 'NOT_FEASIBLE')
    assert.match(compatibilityError(d, true), /lý do/)
    assert.equal(compatibilityError({ ...d, feasibilityReasons: 'Mái xuống cấp' }, true), null)
  })
  test('cần một ảnh mới, trừ khi bản nháp của lần mua đã có ảnh', () => {
    assert.match(compatibilityError(ready(), false), /ảnh/)
    assert.equal(compatibilityError(ready(), true), null)
  })
  test('thân lệnh: không thay đổi, ba tiêu chí, ảnh SITE, revision chỉ khi có bản nháp', () => {
    const body = compatibilityBody(ready({ notes: '  cùng ray  ', feasibilityReasons: 'bỏ qua' }), 'file-1', null)
    assert.deepEqual(body, {
      changesRequired: [],
      fireSafetySuitability: 'SUITABLE',
      structuralSuitability: 'SUITABLE',
      electricalSuitability: 'SUITABLE',
      feasibilityReasons: null,
      evidenceFileId: 'file-1',
      evidenceCategory: 'SITE',
      notes: 'cùng ray',
      revision: null,
    })
    const notFeasible = compatibilityBody(
      ready({ electricalSuitability: 'NOT_SUITABLE', feasibilityReasons: ' Tủ điện quá tải ' }),
      null,
      4,
    )
    assert.equal(notFeasible.feasibilityReasons, 'Tủ điện quá tải')
    assert.equal(notFeasible.evidenceFileId, null)
    assert.equal(notFeasible.revision, 4)
  })
  test('lỗi gửi: 409 khảo sát lại, bản cũ, đã hoàn thành, thiếu ảnh, không phải lần mua, lỗi tệp', () => {
    assert.deepEqual(
      compatibilityFailure('ONSITE_SURVEY_REASSESSMENT_REQUIRED', { reasons: ['CONFIGURATION_CHANGE_REQUIRED'] }),
      { kind: 'reassess', reasons: ['CONFIGURATION_CHANGE_REQUIRED'], missing: [] },
    )
    assert.equal(compatibilityFailure('ONSITE_SURVEY_STALE_REVISION').kind, 'reload')
    assert.equal(compatibilityFailure('ONSITE_SURVEY_ALREADY_COMPLETED').kind, 'reload')
    assert.equal(compatibilityFailure('ONSITE_SURVEY_NOT_REPLACEMENT_PURCHASE').kind, 'not-purchase')
    assert.match(compatibilityFailure('ONSITE_SURVEY_EVIDENCE_REQUIRED').message, /ảnh/)
    assert.match(compatibilityFailure('FILE_NOT_VERIFIED').message, /xác minh/)
    assert.deepEqual(compatibilityFailure('VALIDATION_FAILED'), { kind: 'message', message: null })
  })
})

describe('Nguồn số liệu khảo sát của hợp đồng', () => {
  test('kế thừa biên bản hiện hữu đúng câu yêu cầu; mã lạ có câu chung; không có thì không vẽ', () => {
    assert.equal(surveySourceLabel('CONFIRMED_ORIGINAL_SURVEY'), 'Kế thừa khảo sát hệ thống hiện hữu, xác nhận tại chỗ')
    assert.match(surveySourceLabel('ON_SITE_MEASUREMENT'), /tại công trình/)
    assert.equal(surveySourceLabel('FUTURE_SOURCE'), 'Nguồn số liệu khác')
    assert.equal(surveySourceLabel(null), null)
  })
  test('Guid rỗng không phải lịch hẹn', () => {
    assert.equal(hasAppointmentId('00000000-0000-0000-0000-000000000000'), false)
    assert.equal(hasAppointmentId(null), false)
    assert.equal(hasAppointmentId('6f1c2a7e-0000-4000-8000-000000000001'), true)
  })
})

describe('Mua thiết bị thay thế từ buổi trả thiết bị', () => {
  const visit = { purpose: 'REPAIR', status: 'IN_PROGRESS', assignmentStatus: 'ACCEPTED' }
  const receipt = { status: 'CONFIRMED' }
  const item = (over = {}) => ({
    status: 'UNDER_REPAIR',
    repairOutcome: 'NOT_REPAIRED',
    unrepairedReturnAuthorizedAt: '2026-12-19T03:00:00Z',
    replacement: null,
    replacementPurchase: null,
    ...over,
  })
  test('chỉ khi sửa không được, quản lý đã cho trả nguyên trạng, trong buổi đang làm của mình', () => {
    assert.equal(canOfferPickupPurchase(visit, receipt, item()), true)
    assert.equal(canOfferPickupPurchase(visit, receipt, item({ status: 'RETURNED' })), true)
    assert.equal(canOfferPickupPurchase(visit, receipt, item({ unrepairedReturnAuthorizedAt: null })), false)
    assert.equal(canOfferPickupPurchase(visit, receipt, item({ repairOutcome: 'REPAIRED' })), false)
    assert.equal(canOfferPickupPurchase({ ...visit, status: 'SCHEDULED' }, receipt, item()), false)
    assert.equal(canOfferPickupPurchase(visit, { status: 'PENDING_ACKNOWLEDGEMENT' }, item()), false)
  })
  test('thiết bị thay thế miễn phí đã duyệt thì không bán', () => {
    assert.equal(canOfferPickupPurchase(visit, receipt, item({ replacement: { serialNumber: 'NEW-1' } })), false)
  })
  test('đã có lần mua đang mở (kể cả mở tại công trình, không có mã phiếu nhận) thì không mở thêm', () => {
    const open = { surveyRequestId: 's1', pickupItemId: null, isOpen: true, appointmentId: 'a1' }
    assert.equal(canOfferPickupPurchase(visit, receipt, item({ replacementPurchase: open })), false)
    assert.equal(openPurchaseOf({ replacementPurchase: open }), open)
    const closed = { ...open, isOpen: false }
    assert.equal(openPurchaseOf({ replacementPurchase: closed }), null)
    assert.equal(canOfferPickupPurchase(visit, receipt, item({ replacementPurchase: closed })), true)
    // Bản cũ không có isOpen: hợp đồng đã huỷ thì coi là đóng
    assert.equal(openPurchaseOf({ replacementPurchase: { contractStatus: 'CANCELLED' } }), null)
  })
})

describe('Tình trạng thiết bị', () => {
  test('đang dùng mà đã ghi hư, đã thay thế, còn lại theo vòng đời', () => {
    assert.equal(
      deviceConditionMeta({ status: 'ACTIVE', nonOperationalSince: '2026-12-18' }).label,
      'Hư hỏng – Không hoạt động',
    )
    assert.equal(deviceConditionMeta({ status: 'REPLACED', nonOperationalSince: '2026-12-18' }).label, 'Đã thay thế')
    assert.equal(deviceConditionMeta({ status: 'ACTIVE', nonOperationalSince: null }).label, 'Đang dùng')
  })
  test('việc đã ngừng DISASTER_SUPPORTED_WORK không bao giờ hiện thành việc đang mở', () => {
    assert.equal(nextActionInfo('DISASTER_SUPPORTED_WORK').label, nextActionInfo('NONE').label)
  })
})

describe('Nối dây trên Web', () => {
  test('đường dẫn mới đúng handoff 75ce204', () => {
    const e = read('src/services/api/endpoints.ts')
    assert.match(e, /\/onsite-survey\/replacement-basis`/)
    assert.match(e, /\/onsite-survey\/replacement-compatibility`/)
    assert.match(e, /\/pickup-items\/\$\{encode\(pickupItemId\)\}\/replacement-purchase`/)
    assert.match(e, /\/damaged-devices\/\$\{encode\(assetId\)\}\/replacement-purchase\/decline`/)
  })
  test('trang việc của kỹ thuật viên (portal technician) chỉ mở màn xác nhận cho lịch REPLACEMENT_PURCHASE', () => {
    const routes = read('src/routes/protectedRoutes.tsx')
    assert.match(routes, /role: 'technician',[\s\S]*?\{ path: tech\.job, lazy: TechJobPage \}/)
    const page = read('src/pages/tech/job-page.tsx')
    assert.match(page, /job\.source === 'REPLACEMENT_PURCHASE'/)
    assert.match(page, /replacement && WORKING_STATUSES\.has\(job\.status\) \?[\s\S]*?<ReplacementSurveySection/)
    assert.match(page, /replacementPurchase=\{replacement\}/)
  })
  test('giỏ mua thiết bị thay thế không có chỗ chọn gói, không lấy bảng vật tư', () => {
    const panel = read('src/features/quotations/TechnicianQuotationPanel.tsx')
    assert.match(panel, /replacementPurchase \? \([\s\S]*?\) : \(\s*<BundledPackagesSection quotation=\{q\} editable/)
    assert.match(panel, /billOfMaterials=\{replacementPurchase \? null : billOfMaterials\}/)
  })
  test('hợp đồng: không còn dòng chi phí lắp đặt riêng, đúng một TỔNG GIÁ TRỊ HỢP ĐỒNG mỗi cách vẽ', () => {
    const snapshot = read('src/features/payment-plan/ContractSnapshotPanel.tsx')
    assert.doesNotMatch(snapshot, /Chi phí lắp đặt|Giá trị cung cấp và lắp đặt/)
    assert.equal(snapshot.match(/['>]TỔNG GIÁ TRỊ HỢP ĐỒNG['<]/g).length, 2) // kiểu thẻ và kiểu thường, mỗi kiểu một dòng
    assert.match(snapshot, /formatMoney\(c\.totalAmount, c\.currency\)/)
    const content = read('src/features/contract-review/ContractContent.tsx')
    assert.doesNotMatch(content, /k: 'Lắp đặt'/)
    assert.equal(content.match(/['>]TỔNG GIÁ TRỊ HỢP ĐỒNG['<]/g).length, 1)
    // installationTotal vẫn đọc trong mô hình dữ liệu
    assert.match(content, /installationTotal: number \| null/)
    assert.match(read('src/features/contract-review/SurveyConclusion.tsx'), /Cơ sở số liệu khảo sát/)
  })
  test('lỗi báo giá sửa chữa cần mua thiết bị có lối tắt tới Thiết bị hư hỏng', () => {
    const dialog = read('src/features/after-sales/RepairQuotationDialog.tsx')
    assert.match(dialog, /AFTER_SALES_REPLACEMENT_REQUIRES_PURCHASE/)
    assert.match(dialog, /goToBlock\('visit-damaged-devices'\)/)
  })
})

describe('Sau khi gửi báo cáo', () => {
  test('buổi đã báo cáo (phân công COMPLETED) vẫn thấy thiết bị hư và lần mua', () => {
    assert.equal(isOwnVisit({ assignmentStatus: 'COMPLETED' }), true)
    assert.equal(isOwnVisit({ assignmentStatus: 'ACCEPTED' }), true)
    assert.equal(isOwnVisit({ assignmentStatus: 'PENDING' }), false)
    assert.equal(isOwnVisit({ assignmentStatus: 'REPLACED' }), false)
  })
  test('nhận ra hạng mục đóng vì khách mua thiết bị thay thế để nhắc làm tiếp', () => {
    assert.equal(
      boughtReplacement(
        'Not repaired: the customer buys a replacement device under a new contract (purchase survey request x)',
      ),
      true,
    )
    assert.equal(boughtReplacement('Not repaired: the customer declined the replacement purchase (đắt)'), false)
    assert.equal(boughtReplacement(null), false)
  })
})

describe('Bảo hành chưa xét xong sau khi gửi báo cáo', () => {
  test('khối Bảo hành theo hợp đồng vẫn hiện cho buổi đã báo cáo, có bước tiếp theo dẫn tới', () => {
    const page = readFileSync(new URL('../src/pages/tech/after-sales-visit-page.tsx', import.meta.url), 'utf8')
    assert.match(page, /\{isOwnVisit\(v\) && \(\s*<div className="sv-card empty:hidden">\s*<VisitWarrantyPanel/)
    assert.match(page, /i\.status === 'OPEN' && i\.coverage === 'PENDING'/)
    assert.match(page, /target: 'visit-warranty'/)
  })
  test('hạng mục chưa có chẩn đoán theo mã lỗi mà chưa xét xong vẫn sửa được', () => {
    const panel = readFileSync(new URL('../src/features/after-sales/VisitWarrantyPanel.tsx', import.meta.url), 'utf8')
    assert.match(panel, /i\.diagnosisState !== null \|\| \(i\.status === 'OPEN' && i\.coverage === 'PENDING'\)/)
  })
})

describe('Bảo hành của hãng chưa xét được vì thiết bị không ACTIVE', async () => {
  const { assetNotActiveText } = await import('../src/features/warranty/warrantyDisplay.ts')
  test('chờ nghiệm thu thì chờ khách, đã thay thì chọn thiết bị đang lắp', () => {
    assert.match(assetNotActiveText('PENDING_ACCEPTANCE'), /chờ khách nghiệm thu/)
    assert.match(assetNotActiveText('REPLACED'), /đã được thay/)
    assert.equal(assetNotActiveText('ACTIVE'), null)
  })
})

describe('Bảo hành được nhưng không áp được cho cách sửa (PARTIAL_REMEDY_UNDETERMINED)', async () => {
  const { remedyConflict, remedyConflictText, evaluationRemedyConflicts } =
    await import('../src/features/warranty/warrantyDisplay.ts')
  // Chính sách của tấm pin test: linh kiện, sửa chữa, thay thiết bị; không có nhân công
  const scope = ['PARTS', 'REPAIR', 'REPLACEMENT']
  test('sửa tại chỗ, mang đi sửa: sửa chữa và nhân công cùng là tiền công nên không tách được', () => {
    assert.deepEqual(remedyConflict('ON_SITE', scope), { uncovered: ['LABOR'], noneCovered: false })
    assert.ok(remedyConflict('OFF_SITE', scope))
  })
  test('thay thiết bị tách được: thiết bị bảo hành trả, khách trả nhân công', () => {
    assert.equal(remedyConflict('REPLACEMENT', scope), null)
    assert.match(
      remedyConflictText('Bảo hành của hãng', 'ON_SITE', scope),
      /không gồm nhân công.*chọn cách sửa thay thiết bị/,
    )
  })
  test('chính sách đủ thì không vướng; chỉ xét bảo hành miễn phí đang được', () => {
    assert.equal(remedyConflict('ON_SITE', ['REPAIR', 'LABOR']), null)
    const evaluation = {
      candidates: [
        { warrantyType: 'MANUFACTURER', result: 'ELIGIBLE', remedyScope: scope },
        { warrantyType: 'WARRANTY_EXTENSION', result: 'NOT_ELIGIBLE', remedyScope: [] },
      ],
    }
    assert.equal(evaluationRemedyConflicts(evaluation, 'ON_SITE').length, 1)
    assert.equal(evaluationRemedyConflicts(evaluation, 'REPLACEMENT').length, 0)
  })
})

describe('Ô cách sửa không khoá, không tự đổi cách sửa', () => {
  test('vướng phạm vi bảo hành thì báo bằng câu, kỹ thuật viên tự chọn (backend nhận mọi cách sửa ở bước chẩn đoán)', () => {
    const src = readFileSync(new URL('../src/features/after-sales/FaultFields.tsx', import.meta.url), 'utf8')
    assert.doesNotMatch(src, /disabled=\{Boolean\(blocked/)
    assert.doesNotMatch(src, /Đã đổi từ/)
    assert.match(src, /evaluationRemedyConflicts/)
    assert.match(src, /useEvaluationPreviewsQuery/)
  })
})
