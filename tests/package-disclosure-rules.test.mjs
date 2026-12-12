// Backend eaea35b (SMARTSOLAR_REPLACEMENT_CONTRACT_PACKAGE_DISCLOSURE_AND_PDF_FE_HANDOFF.md): công bố tấm pin đang mang đi sửa khi mua /
// gia hạn gói theo tấm pin (khách tự tick, đồng ý gắn với token và lựa chọn, lỗi 409 kèm bản mới), bỏ hẳn lệnh "thay có tính phí" của
// quản lý, nhãn thông tin bổ sung và hạn thanh toán trên nội dung hợp đồng giống PDF. Chạy: npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import {
  consentValid,
  disclosureBlocks,
  disclosureFromError,
  excludedPanelReasonLabel,
  offSiteRepairStatusLabel,
  offSiteSelection,
  selectionKey,
} from '../src/features/after-sales/packageDisclosureRules.ts'
import {
  PAYMENT_DUE_FALLBACK_DRAFT,
  PAYMENT_DUE_FALLBACK_SIGNED,
  UNKNOWN_SUPPLEMENT_LABEL,
  paymentDueText,
  paymentObligationLabel,
  supplementPresentationLabel,
} from '../src/features/contract-review/reviewDisplay.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const device = (assetId) => ({ assetId, repairStatus: 'UNDER_REPAIR', message: 'Tấm đang ở xưởng.' })
const disclosure = (token, required = true) => ({
  contractId: 'c1',
  contractNumber: 'HD-1',
  devices: [device('a2')],
  version: 'v1',
  disclosureToken: token,
  acknowledgementStatement: 'Tôi đã đọc.',
  acknowledgementRequired: required,
})
const panel = (assetId, available, offSite) => ({
  assetId,
  coverage: [{ kind: 'WARRANTY_EXTENSION', availableUnits: available }],
  offSite: offSite ? device(assetId) : null,
})

describe('chọn tấm cần công bố', () => {
  const panels = [panel('a3', 1, true), panel('a1', 1, false), panel('a2', 2, true), panel('a4', 0, true)]

  test('mua theo số tấm mặc định: mọi tấm đang mang đi sửa còn mua được của loại gói', () => {
    assert.deepEqual(offSiteSelection(panels, 'WARRANTY_EXTENSION', 'DEFAULT', {}), ['a2', 'a3'])
  })

  test('chọn từng tấm: chỉ các tấm đã chọn', () => {
    assert.deepEqual(offSiteSelection(panels, 'WARRANTY_EXTENSION', 'PICK', { a1: 1, a3: 1, a2: 0 }), ['a3'])
    assert.deepEqual(offSiteSelection(panels, 'WARRANTY_EXTENSION', 'PICK', {}), [])
  })

  test('khoá lựa chọn không phụ thuộc thứ tự', () => {
    assert.equal(selectionKey(['b', 'a']), selectionKey(['a', 'b']))
  })
})

describe('đồng ý của khách', () => {
  const key = selectionKey(['a2'])

  test('chưa tick thì chặn mua; ô đồng ý không bao giờ tick sẵn', () => {
    assert.equal(disclosureBlocks(disclosure('t1'), null, key), true)
  })

  test('tick đúng token và đúng lựa chọn thì mua được', () => {
    const consent = { token: 't1', key }
    assert.equal(consentValid(consent, disclosure('t1'), key), true)
    assert.equal(disclosureBlocks(disclosure('t1'), consent, key), false)
  })

  test('bản công bố đổi (token mới) hoặc lựa chọn đổi thì phải tick lại', () => {
    const consent = { token: 't1', key }
    assert.equal(disclosureBlocks(disclosure('t2'), consent, key), true)
    assert.equal(disclosureBlocks(disclosure('t1'), consent, selectionKey(['a2', 'a3'])), true)
  })

  test('không có tấm đang mang đi sửa thì không chặn', () => {
    assert.equal(disclosureBlocks(null, null, ''), false)
    assert.equal(disclosureBlocks(disclosure(null, false), null, key), false)
  })
})

describe('lỗi 409 kèm bản công bố', () => {
  test('ACKNOWLEDGEMENT_REQUIRED và CHANGED: đọc bản công bố trong details', () => {
    for (const code of ['SERVICE_PACKAGE_DISCLOSURE_ACKNOWLEDGEMENT_REQUIRED', 'SERVICE_PACKAGE_DISCLOSURE_CHANGED']) {
      const view = disclosureFromError({ code, details: disclosure('t9') })
      assert.equal(view?.disclosureToken, 't9')
      assert.equal(view?.acknowledgementRequired, true)
      assert.equal(view?.devices.length, 1)
    }
  })

  test('mã khác hoặc details sai dạng thì null', () => {
    assert.equal(disclosureFromError({ code: 'AFTER_SALES_INVALID_STATE', details: disclosure('t9') }), null)
    assert.equal(disclosureFromError({ code: 'SERVICE_PACKAGE_DISCLOSURE_CHANGED', details: null }), null)
    assert.equal(disclosureFromError(new Error('x')), null)
  })
})

describe('nhãn', () => {
  test('tình trạng sửa và lý do loại tấm, mã lạ là "Không xác định"', () => {
    assert.equal(offSiteRepairStatusLabel('REPAIRED_AWAITING_RETURN'), 'Đã sửa xong, chờ trả về công trình')
    assert.equal(offSiteRepairStatusLabel('SOMETHING_NEW'), 'Không xác định')
    assert.equal(excludedPanelReasonLabel('NOT_REPAIRED'), 'Không sửa được')
    assert.equal(excludedPanelReasonLabel('REPLACEMENT_APPROVED'), 'Đã duyệt thay thiết bị')
    assert.equal(excludedPanelReasonLabel('XYZ'), 'Không xác định')
  })

  test('thông tin bổ sung: khoá viết kiểu nào cũng ra cùng nhãn, khoá lạ là "Thông tin bổ sung khác"', () => {
    assert.equal(supplementPresentationLabel('customerName'), 'Tên khách hàng')
    assert.equal(supplementPresentationLabel('CUSTOMER_NAME'), 'Tên khách hàng')
    assert.equal(supplementPresentationLabel('customer-name'), 'Tên khách hàng')
    assert.equal(supplementPresentationLabel('So_CCCD_khong_co'), UNKNOWN_SUPPLEMENT_LABEL)
  })

  test('hạn thanh toán: câu backend soạn, nội dung cũ thiếu thì câu dẫn về điều khoản', () => {
    assert.equal(paymentDueText({ dueText: 'Trong 3 ngày kể từ khi ký' }, true), 'Trong 3 ngày kể từ khi ký')
    assert.equal(paymentDueText({ dueText: null }, true), PAYMENT_DUE_FALLBACK_SIGNED)
    assert.equal(paymentDueText({}, false), PAYMENT_DUE_FALLBACK_DRAFT)
    assert.equal(paymentObligationLabel({ sequence: 1, kind: 'DEPOSIT' }), 'Đợt 1: Đặt cọc')
    assert.equal(paymentObligationLabel({ sequence: 3, kind: 'OTHER' }), 'Đợt 3')
  })
})

describe('mã nguồn', () => {
  test('lệnh "thay có tính phí" đã bỏ (410), không thay bằng lệnh của kỹ thuật viên', () => {
    assert.doesNotMatch(read('src/services/api/endpoints.ts'), /chargeable-replacement|chargeableReplacement/)
    assert.doesNotMatch(read('src/features/after-sales/ManagerPickupPanel.tsx'), /ChargeableReplacement/)
  })

  test('mua và gia hạn đều qua cổng công bố, không tự gửi offSiteDisclosureAcknowledged', () => {
    for (const file of ['PanelPurchaseDialog.tsx', 'RenewalDialog.tsx']) {
      const src = read(`src/features/after-sales/${file}`)
      assert.match(src, /useDisclosureGate/)
      assert.match(src, /gate\.acknowledge\(\)/)
      assert.doesNotMatch(src, /offSiteDisclosureAcknowledged/)
    }
  })
})
