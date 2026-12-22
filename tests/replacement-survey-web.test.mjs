// Khảo sát của lần mua thiết bị thay thế (backend 75ce204, dc7dc5a: dùng lại biên bản gốc, không lịch mới), mua từ buổi trả thiết bị,
// tổng hợp đồng một dòng. Chạy: npm test
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  changeReasons,
  compatibilityBody,
  compatibilityError,
  compatibilityFailure,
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
  test('còn lại thì dùng biên bản gốc', () => {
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

describe('Lần mua cũ: một nút dùng biên bản khảo sát gốc (dc7dc5a)', () => {
  test('không chọn sẵn; chỉ còn câu hỏi có thay đổi không', () => {
    const d = emptyCompatibility()
    assert.deepEqual(d, { answer: null, kinds: [] })
    assert.match(compatibilityError(d), /Trả lời câu hỏi/)
    assert.equal(compatibilityError({ answer: 'none', kinds: [] }), null)
  })
  test('có thay đổi thì không gửi, chuyển khảo sát đầy đủ với lý do đúng mã backend', () => {
    assert.match(compatibilityError({ answer: 'some', kinds: ['ELECTRICAL'] }), /khảo sát đầy đủ/)
    assert.deepEqual(changeReasons(['ELECTRICAL', 'STRUCTURAL', 'ELECTRICAL']), [
      'ELECTRICAL_CHANGE_REQUIRED',
      'STRUCTURAL_CHANGE_REQUIRED',
    ])
  })
  test('thân lệnh chỉ có changesRequired rỗng: không ba tiêu chí, không ảnh, không revision', () => {
    assert.deepEqual(compatibilityBody(), { changesRequired: [] })
  })
  test('lỗi gửi: 409 khảo sát lại (cả tiêu chí không phù hợp), đã hoàn thành, không phải lần mua, lịch không còn', () => {
    assert.deepEqual(
      compatibilityFailure('ONSITE_SURVEY_REASSESSMENT_REQUIRED', { reasons: ['CONFIGURATION_CHANGE_REQUIRED'] }),
      { kind: 'reassess', reasons: ['CONFIGURATION_CHANGE_REQUIRED'], missing: [] },
    )
    assert.match(reassessmentReasonText('CRITERION_NOT_SUITABLE'), /không phù hợp/)
    assert.equal(compatibilityFailure('ONSITE_SURVEY_ALREADY_COMPLETED').kind, 'reload')
    assert.equal(compatibilityFailure('INVALID_STATE_TRANSITION').kind, 'reload')
    assert.equal(compatibilityFailure('ONSITE_SURVEY_NOT_REPLACEMENT_PURCHASE').kind, 'not-purchase')
    assert.match(compatibilityFailure('ONSITE_APPOINTMENT_NOT_FOUND').message, /không còn là của bạn/)
    assert.deepEqual(compatibilityFailure('VALIDATION_FAILED'), { kind: 'message', message: null })
  })
  test('màn dùng lại không còn ba tiêu chí, ảnh mới hay ghi chú; thành công thì sang trang báo giá của lần mua', () => {
    const panel = read('src/features/onsite-survey/ReplacementSurveyPanel.tsx')
    assert.doesNotMatch(panel, /FileButton|CRITERIA|suitabilityLabel\(value\)|replacement-notes/)
    assert.match(panel, /compatibilityBody\(\)/)
    assert.match(panel, /navigate\(replacementPurchasePath\(b\.surveyRequestId\)\)/)
    assert.match(panel, /Dùng biên bản khảo sát gốc/)
  })
})

describe('Nguồn số liệu khảo sát của hợp đồng', () => {
  test('kế thừa biên bản hiện hữu đúng câu yêu cầu; mã lạ có câu chung; không có thì không vẽ', () => {
    assert.equal(
      surveySourceLabel('REUSED_ORIGINAL_SURVEY'),
      'Kế thừa biên bản khảo sát của hệ thống hiện hữu, không khảo sát lại',
    )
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
  test('buổi trả đã báo cáo vẫn mời mua được nếu thiết bị đã giao lại trong buổi đó (dc7dc5a)', () => {
    const reported = { purpose: 'REPAIR', status: 'REPORTED', assignmentStatus: 'COMPLETED' }
    const returned = item({ status: 'RETURNED', handedBackAt: '2026-12-20T03:00:00Z' })
    assert.equal(canOfferPickupPurchase(reported, receipt, returned), true)
    assert.equal(canOfferPickupPurchase(reported, receipt, item({ status: 'RETURNED', handedBackAt: null })), false)
    assert.equal(canOfferPickupPurchase(reported, receipt, item({ handedBackAt: '2026-12-20T03:00:00Z' })), false)
    assert.equal(canOfferPickupPurchase({ ...reported, purpose: 'INSPECTION' }, receipt, returned), false)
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
  test('trang việc của kỹ thuật viên (portal technician) chỉ mở màn dùng biên bản gốc cho lịch REPLACEMENT_PURCHASE', () => {
    const routes = read('src/routes/protectedRoutes.tsx')
    assert.match(routes, /role: 'technician',[\s\S]*?\{ path: tech\.job, lazy: TechJobPage \}/)
    assert.match(routes, /\{ path: tech\.replacementPurchase, lazy: TechReplacementPurchasePage \}/)
    const page = read('src/pages/tech/job-page.tsx')
    assert.match(page, /job\.source === 'REPLACEMENT_PURCHASE'/)
    assert.match(page, /replacement && WORKING_STATUSES\.has\(job\.status\) \?[\s\S]*?<ReplacementSurveySection/)
    assert.match(page, /replacementPurchase=\{replacement\}/)
    // Lịch đóng vì dùng biên bản gốc (SURVEY_REUSED) không phải lần mua bị huỷ: dẫn sang báo giá
    assert.match(page, /replacementClosed = replacement && job\.status === 'CANCELLED'/)
    assert.match(page, /replacementPurchasePath\(job\.surveyRequestId\)/)
  })
  test('trang báo giá của lần mua dùng lại khối báo giá có sẵn, không lịch khảo sát', () => {
    const page = read('src/pages/tech/replacement-purchase-page.tsx')
    assert.match(
      page,
      /<TechnicianQuotationPanel surveyRequestId=\{id\} feasibility=\{undefined\} replacementPurchase \/>/,
    )
    assert.doesNotMatch(page, /appointmentId/)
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
  test('view buổi hẹn bỏ phân công COMPLETED (assignmentStatus null): buổi đã báo cáo vẫn là của mình', () => {
    assert.equal(isOwnVisit({ status: 'REPORTED', assignmentStatus: null }), true)
    assert.equal(isOwnVisit({ status: 'SCHEDULED', assignmentStatus: null }), false)
    assert.equal(isOwnVisit({ status: 'REPORTED', assignmentStatus: 'PENDING' }), false)
  })
  test('buổi kiểm tra đã báo cáo còn thay thiết bị khách trả thì khung tiến độ dẫn tới thiết bị hư hỏng', () => {
    const page = readFileSync(new URL('../src/pages/tech/after-sales-visit-page.tsx', import.meta.url), 'utf8')
    assert.match(page, /replacementSaleItems\(v\.items, methods\)\.length > 0/)
    assert.match(page, /Mời khách mua thiết bị thay thế/)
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
