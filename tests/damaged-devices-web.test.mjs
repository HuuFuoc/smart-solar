// Thiết bị hư và mua thiết bị thay thế tại công trình trên Web (backend 9bff5a9), cùng luật với app di động. Chạy: npm test
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  splitDamagedDevices,
  blockerText,
  byUrgency,
  canRecordDamage,
  canWorkOnDamage,
  damageBody,
  damageError,
  declineError,
  faultLabel,
  hasAppointment,
  nextActionInfo,
  nonOperationalReasonText,
  purchaseBody,
  changesError,
  changesRequiredOf,
  emptyChanges,
  NO_CHANGE_CONFIRMATION,
  surveyRequiredDetails,
  purchaseNext,
  openedPurchaseNext,
  repairNeedsNoDamage,
  damageWriteErrorText,
  visitEvidence,
  workResultText,
} from '../src/features/after-sales/damagedDeviceRules.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const device = (over = {}) => ({
  assetId: 'a1',
  serialNumber: 'PAN-001',
  status: 'ACTIVE',
  itemId: 'i1',
  diagnosisState: 'CLASSIFIED',
  nextAction: 'RECORD_DAMAGE',
  purchaseBlockerCode: null,
  purchaseBlocker: null,
  ...over,
})

test('chỉ ghi hư hỏng và mời mua trong buổi đã nhận, đang làm; buổi kiểm tra phải đang chờ tại công trình', () => {
  const visit = { assignmentStatus: 'ACCEPTED', status: 'IN_PROGRESS', purpose: 'REPAIR', waitingOnSite: false }
  assert.equal(canWorkOnDamage(visit), true)
  assert.equal(canWorkOnDamage({ ...visit, purpose: 'INSPECTION' }), false)
  assert.equal(canWorkOnDamage({ ...visit, purpose: 'INSPECTION', waitingOnSite: true }), true)
  assert.equal(canWorkOnDamage({ ...visit, status: 'SCHEDULED' }), false)
})

test('serial phải khớp thiết bị, có tình trạng, nguyên nhân và 1 đến 10 ảnh của buổi', () => {
  const draft = { serialNumber: ' pan-001 ', physicalCondition: 'Vỡ kính', reason: 'Cành cây', evidenceIds: ['e1'] }
  assert.equal(damageError(device(), draft), null)
  assert.match(damageError(device(), { ...draft, serialNumber: 'PAN-002' }), /không khớp/)
  assert.match(damageError(device(), { ...draft, evidenceIds: [] }), /ít nhất một ảnh/)
  assert.deepEqual(damageBody(device(), { ...draft, evidenceIds: ['e1', 'e1'] }), {
    serialNumber: 'pan-001',
    itemId: 'i1',
    physicalCondition: 'Vỡ kính',
    reason: 'Cành cây',
    evidenceIds: ['e1'],
  })
  const visit = {
    visitId: 'v1',
    evidence: [
      { evidenceId: 'e1', visitId: 'v1' },
      { evidenceId: 'e2', visitId: 'v0' },
    ],
  }
  assert.deepEqual(
    visitEvidence(visit).map((e) => e.evidenceId),
    ['e1'],
  )
})

test('đồng ý luôn gửi customerAgreed true kèm changesRequired đã xác nhận; không mua phải có lý do', () => {
  assert.deepEqual(purchaseBody(device(), ' ', { answer: 'none', kinds: [] }), {
    itemId: 'i1',
    customerAgreed: true,
    note: null,
    changesRequired: [],
  })
  assert.deepEqual(
    purchaseBody(device(), 'x', { answer: 'some', kinds: ['ELECTRICAL', 'ELECTRICAL'] }).changesRequired,
    ['ELECTRICAL'],
  )
  assert.match(declineError('  '), /lý do/)
  assert.equal(declineError('Đắt quá'), null)
})

test('việc tiếp theo, lý do chưa mua và thứ tự hiện', () => {
  assert.equal(nextActionInfo('OFFER_REPLACEMENT_PURCHASE').label, 'Mời khách mua thiết bị thay thế')
  // Mã đã ngừng và mã lạ đọc như NONE, không tự đoán
  assert.equal(nextActionInfo('DISASTER_SUPPORTED_WORK').label, nextActionInfo('NONE').label)
  assert.equal(nextActionInfo('SOMETHING_NEW').label, nextActionInfo('NONE').label)
  assert.match(
    blockerText({ purchaseBlockerCode: 'AFTER_SALES_REPAIR_POSSIBLE', purchaseBlocker: 'x' }),
    /thay thiết bị/,
  )
  assert.equal(blockerText({ purchaseBlockerCode: 'NEW_CODE', purchaseBlocker: 'Server text' }), 'Server text')
  const sorted = [device({ nextAction: 'REPLACED' }), device({ nextAction: 'OFFER_REPLACEMENT_PURCHASE' })].sort(
    byUrgency,
  )
  assert.equal(sorted[0].nextAction, 'OFFER_REPLACEMENT_PURCHASE')
  assert.equal(canRecordDamage(device({ nextAction: 'CONTINUE_PURCHASE' })), false)
  assert.equal(canRecordDamage(device({ serialNumber: null })), false)
  assert.equal(hasAppointment('00000000-0000-0000-0000-000000000000'), false)
  assert.equal(hasAppointment('11111111-1111-4111-8111-111111111111'), true)
})

test('trang buổi hẹn có khối thiết bị hư; Web gọi đúng 3 API mới', () => {
  assert.match(read('src/pages/tech/after-sales-visit-page.tsx'), /<DamagedDevicesPanel visit=\{v\}/)
  const endpoints = read('src/services/api/endpoints.ts')
  assert.match(endpoints, /\/damaged-devices`/)
  assert.match(endpoints, /\/replacement-purchase`/)
  assert.match(endpoints, /\/replacement-purchase\/decline`/)
})

test('lý do hư của backend viết lại bằng tiếng Việt, mã lỗi thành tên lỗi', () => {
  const faults = [{ code: 'PHYSICAL_IMPACT_DAMAGE', name: 'Hư hỏng do va đập' }]
  const reason = 'Damaged (AS-20261219-9B3303, PHYSICAL_IMPACT_DAMAGE): bị vỡ nặng; cause: mưa đá'
  assert.equal(
    nonOperationalReasonText(reason, faults),
    'Tình trạng: bị vỡ nặng. Nguyên nhân: mưa đá. Ghi ở yêu cầu AS-20261219-9B3303, lỗi Hư hỏng do va đập.',
  )
  assert.equal(
    nonOperationalReasonText(reason, null),
    'Tình trạng: bị vỡ nặng. Nguyên nhân: mưa đá. Ghi ở yêu cầu AS-20261219-9B3303.',
  )
  assert.equal(
    nonOperationalReasonText('Off-site repair failed (PN-001): hết linh kiện'),
    'Mang đi sửa không được (phiếu PN-001): hết linh kiện',
  )
  assert.equal(nonOperationalReasonText('Ghi tay khác'), 'Ghi tay khác')
  assert.equal(faultLabel('PHYSICAL_IMPACT_DAMAGE', faults), 'Hư hỏng do va đập')
  assert.equal(faultLabel('UNKNOWN', faults), 'UNKNOWN')
})

test('kết quả hạng mục backend tự ghi viết lại bằng tiếng Việt, không hiện mã yêu cầu khảo sát', () => {
  assert.equal(
    workResultText(
      'Not repaired: the customer buys a replacement device under a new contract (purchase survey request c4c03d47-ef5f-4cdf-a785-913fae5ab170)',
    ),
    'Không sửa: khách mua thiết bị mới thay thế theo hợp đồng mới',
  )
  assert.equal(
    workResultText(
      'Not repaired: the customer buys a replacement device under a new contract (purchase survey request abc); lắp tuần sau',
    ),
    'Không sửa: khách mua thiết bị mới thay thế theo hợp đồng mới. Ghi chú: lắp tuần sau',
  )
  assert.equal(
    workResultText('Not repaired: the customer declined the replacement purchase (Đắt quá)'),
    'Không sửa: khách không mua thiết bị thay thế. Lý do: Đắt quá',
  )
  assert.equal(workResultText('Returned unrepaired: hết linh kiện'), 'Trả lại thiết bị chưa sửa được: hết linh kiện')
  assert.equal(workResultText('Đã thay đầu MC4'), 'Đã thay đầu MC4')
})

describe('Thiết bị hư từ yêu cầu khác', () => {
  test('chỉ thiết bị có hạng mục ở yêu cầu này hoặc đang mua dở là việc của buổi', () => {
    const own = { assetId: 'a', itemId: 'i1', nextAction: 'OFFER_REPLACEMENT_PURCHASE' }
    const buying = { assetId: 'b', itemId: null, nextAction: 'CONTINUE_PURCHASE' }
    const old = { assetId: 'c', itemId: null, nextAction: 'NONE' }
    const { current, elsewhere } = splitDamagedDevices([own, buying, old])
    assert.deepEqual(
      current.map((d) => d.assetId),
      ['a', 'b'],
    )
    assert.deepEqual(
      elsewhere.map((d) => d.assetId),
      ['c'],
    )
  })
})

describe('Hạng mục chỉ cần sửa không hiện ở khối Thiết bị hư hỏng', () => {
  const device = {
    status: 'ACTIVE',
    repairMethod: 'ON_SITE',
    nonOperationalSince: null,
    replacementPurchase: null,
  }

  test('sửa tại công trình hoặc mang đi, chưa ghi hư, không mua: ẩn (backend vẫn trả RECORD_DAMAGE)', () => {
    assert.equal(repairNeedsNoDamage(device), true)
    assert.equal(repairNeedsNoDamage({ ...device, repairMethod: 'OFF_SITE' }), true)
  })

  test('thay thiết bị, chưa chọn cách sửa, đã ghi hư, có lần mua hoặc không còn đang dùng: vẫn hiện', () => {
    assert.equal(repairNeedsNoDamage({ ...device, repairMethod: 'REPLACEMENT' }), false)
    assert.equal(repairNeedsNoDamage({ ...device, repairMethod: null }), false)
    assert.equal(repairNeedsNoDamage({ ...device, nonOperationalSince: '2026-12-20T02:00:00Z' }), false)
    assert.equal(repairNeedsNoDamage({ ...device, replacementPurchase: { isOpen: true } }), false)
    assert.equal(repairNeedsNoDamage({ ...device, status: 'PENDING_ACCEPTANCE' }), false)
  })

  test('khối lọc thiết bị chỉ cần sửa, chỉ còn chúng thì ẩn cả khối', () => {
    const panel = read('src/features/after-sales/DamagedDevicesPanel.tsx')
    assert.match(panel, /listed\.filter\(\(d\) => !repairNeedsNoDamage\(d\)\)/)
    assert.match(panel, /if \(repairsOnly && current\.length === 0 && elsewhere\.length === 0\) return null/)
  })
})

describe('Báo xong hạng mục thay thiết bị phải ghi thiết bị mới', async () => {
  const { replacementsMissing } = await import('../src/features/after-sales/technicianVisitRules.ts')
  const old = {
    assetId: 'bd003',
    status: 'ACTIVE',
    quantity: 1,
    replacesAssetId: null,
    serialNumber: 'BD003',
    offSiteStatus: null,
  }
  const item = {
    itemId: 'i1',
    assetId: 'bd003',
    repairMethod: 'REPLACEMENT',
    repairMethodApproved: true,
    status: 'AUTHORIZED',
  }
  test('thiếu dòng thiết bị mới thì chặn (không thì thiết bị cũ ghi hư mãi)', () => {
    assert.deepEqual(
      replacementsMissing(['i1'], [item], [], [old]).map((a) => a.assetId),
      ['bd003'],
    )
  })
  test('đã có dòng thay thế, hoặc đã có thiết bị mới chờ nghiệm thu, thì cho gửi', () => {
    assert.equal(replacementsMissing(['i1'], [item], [{ replacedAssetId: 'bd003' }], [old]).length, 0)
    const waiting = { ...old, assetId: 'new', status: 'PENDING_ACCEPTANCE', replacesAssetId: 'bd003' }
    assert.equal(replacementsMissing(['i1'], [item], [], [old, waiting]).length, 0)
  })
  test('hạng mục sửa (không thay) hoặc không báo ở lần này thì không bắt', () => {
    assert.equal(replacementsMissing(['i1'], [{ ...item, repairMethod: 'ON_SITE' }], [], [old]).length, 0)
    assert.equal(replacementsMissing([], [item], [], [old]).length, 0)
  })
})

describe('Xác nhận thay đổi trước khi mở mua (dc7dc5a)', () => {
  test('không chọn sẵn; có thay đổi phải chọn loại; chỉ gửi [] khi đã xác nhận không cần thay đổi', () => {
    assert.match(changesError(emptyChanges()), /không cần thay đổi kết cấu, đấu nối điện hay cấu hình hệ thống/)
    assert.match(changesError({ answer: 'some', kinds: [] }), /Chọn thay đổi/)
    assert.equal(changesError({ answer: 'none', kinds: [] }), null)
    assert.deepEqual(changesRequiredOf({ answer: 'none', kinds: ['STRUCTURAL'] }), [])
    assert.deepEqual(changesRequiredOf({ answer: 'some', kinds: ['STRUCTURAL', 'BOGUS'] }), ['STRUCTURAL'])
    assert.equal(
      NO_CHANGE_CONFIRMATION,
      'Thiết bị thay thế không cần thay đổi kết cấu, đấu nối điện hay cấu hình hệ thống',
    )
  })
  test('409 cần khảo sát mới: lý do tiếng Việt, ô còn thiếu', () => {
    const r = surveyRequiredDetails({
      reasons: ['STRUCTURAL_CHANGE_REQUIRED', 'ORIGINAL_SURVEY_INCOMPLETE'],
      missing: { fireSafetySuitability: ['x'] },
      originalSurveyRequestId: 's0',
    })
    assert.equal(r.reasons.length, 2)
    assert.match(r.reasons[0], /kết cấu/)
    assert.deepEqual(r.missing, ['fireSafetySuitability'])
    assert.match(damageWriteErrorText('AFTER_SALES_REPLACEMENT_SURVEY_REQUIRED'), /khảo sát mới/)
  })
})

describe('Việc tiếp theo của lần mua: báo giá theo surveyRequestId, lịch cũ chỉ khi awaitsSurvey', () => {
  const fact = (over = {}) => ({
    surveyRequestId: 's1',
    appointmentId: null,
    surveyRequestStatus: 'Completed',
    isOpen: true,
    ...over,
  })
  test('lần mua mới (không lịch) sang thẳng báo giá', () => {
    assert.deepEqual(purchaseNext(fact({ awaitsSurvey: false })), { kind: 'quotation', surveyRequestId: 's1' })
    assert.deepEqual(purchaseNext(fact()), { kind: 'quotation', surveyRequestId: 's1' })
  })
  test('lần mua cũ còn chờ lịch thì mở lịch để dùng biên bản gốc', () => {
    assert.deepEqual(
      purchaseNext(fact({ awaitsSurvey: true, appointmentId: 'a1', surveyRequestStatus: 'Scheduled' })),
      {
        kind: 'legacy-survey',
        appointmentId: 'a1',
      },
    )
    // Máy chủ chưa có cờ: còn lịch và yêu cầu chưa Completed
    assert.equal(purchaseNext(fact({ appointmentId: 'a1', surveyRequestStatus: 'Scheduled' })).kind, 'legacy-survey')
  })
  test('lịch cũ đã đóng vì dùng biên bản gốc (CANCELLED, yêu cầu Completed) không phải lần mua bị huỷ: sang báo giá', () => {
    assert.deepEqual(
      purchaseNext(fact({ appointmentId: 'a1', appointmentStatus: 'CANCELLED', surveyRequestStatus: 'Completed' })),
      { kind: 'quotation', surveyRequestId: 's1' },
    )
  })
  test('lần mua đã rút / đóng thì không còn việc', () => {
    assert.equal(purchaseNext(fact({ isOpen: false })), null)
  })
  test('kết quả lệnh mở mua: appointmentId null là lần mua mới', () => {
    assert.deepEqual(
      openedPurchaseNext({ surveyRequestId: 's2', appointmentId: null, surveyRequestStatus: 'Completed' }),
      {
        kind: 'quotation',
        surveyRequestId: 's2',
      },
    )
    assert.equal(
      openedPurchaseNext({ surveyRequestId: 's2', appointmentId: 'a9', surveyRequestStatus: 'Scheduled' }).kind,
      'legacy-survey',
    )
  })
})
