// Đồng bộ với backend 97b8329 (SMARTSOLAR_CONTRACT_REFINEMENT_WEB_HANDOFF.md §9-11): câu thanh toán đợt 2 mới, bản xem trước hợp đồng
// không in thông tin bổ sung / đoạn cách ký, chức danh người ký tiếng Việt, bảo hành và đổi mới miễn phí tách riêng như PDF, giờ khảo
// sát không còn đặt được, gói thiên tai phủ mọi tấm đủ điều kiện, gia hạn bảo hành mở rộng một tấm.
// Chạy: npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import {
  IDENTITY_NUMBER_LABEL,
  contractIdentityNumber,
  signatoryTitleLabel,
} from '../src/features/contract-review/reviewDisplay.ts'
import {
  START_RULES,
  contractMonths,
  contractReplacementRows,
  contractWarrantyRows,
  periodFrom,
} from '../src/features/warranty/warrantyDisplay.ts'
import { balanceAfterAcceptance, contractPrintHtml } from '../src/features/contracts/contractPrint.ts'
import {
  canRenewKind,
  defaultPurchaseBody,
  eligiblePanels,
  isFullContractKind,
  renewalBody,
} from '../src/features/after-sales/panelCoverageRules.ts'

const root = new URL('..', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')

const fault = (name, code = 'X_CODE') => ({ faultId: 'f', code, name, description: null, treatment: 'COVERED' })

const manufacturer = (over = {}) => ({
  category: 'MANUFACTURER',
  provider: 'MANUFACTURER',
  durationMonths: 144,
  startRule: 'INSTALLATION_ACCEPTANCE',
  conditions: 'Lắp đúng hướng dẫn',
  exclusions: 'Va đập',
  requiredEvidence: 'Ảnh tem serial',
  remedyScope: ['REPAIR', 'REPLACEMENT'],
  covered: [fault('Điểm nóng cell', 'PANEL_CELL_HOTSPOT'), fault('Nứt kính', 'PANEL_GLASS_CRACK')],
  excluded: [fault('Sét đánh', 'LIGHTNING')],
  replacementTermsModel: 'INDEPENDENT',
  replacementDurationMonths: 2,
  replacementConditions: 'Lỗi do nhà sản xuất được xác nhận',
  replacementExclusions: 'Thiên tai, ngập nước',
  replaceable: [fault('Điểm nóng cell', 'PANEL_CELL_HOTSPOT')],
  ...over,
})

const rowsText = (rows) => rows.map((r) => `${r.k}: ${r.v}`).join('\n')

describe('bảo hành trên hợp đồng (§11.2)', () => {
  test('mốc nghiệm thu là "Kể từ ngày nghiệm thu công trình", thời hạn hai chữ số', () => {
    assert.equal(START_RULES.INSTALLATION_ACCEPTANCE, 'Kể từ ngày nghiệm thu công trình')
    assert.equal(contractMonths(2), '02 tháng')
    assert.equal(contractMonths(120), '120 tháng')
    assert.equal(periodFrom(2, 'INSTALLATION_ACCEPTANCE'), '02 tháng kể từ ngày nghiệm thu công trình')
    assert.equal(periodFrom(2, 'SOMETHING_NEW'), '02 tháng kể từ thời điểm bắt đầu bảo hành của thiết bị')
  })

  test('"Chính sách bảo hành": đúng năm dòng theo thứ tự PDF, chỉ ghi tên, không mã lỗi', () => {
    const rows = contractWarrantyRows(manufacturer())
    assert.deepEqual(
      rows.map((r) => r.k),
      ['Thời hạn bảo hành', 'Thời điểm bắt đầu', 'Hạng mục bảo hành', 'Điều kiện bảo hành', 'Trường hợp loại trừ'],
    )
    assert.equal(rows[0].v, '144 tháng')
    assert.equal(rows[1].v, 'Kể từ ngày nghiệm thu công trình')
    assert.equal(rows[2].v, 'Điểm nóng cell; Nứt kính\nPhương thức khắc phục: Sửa chữa, Thay thế')
    assert.equal(rows[3].v, 'Lắp đúng hướng dẫn\nHồ sơ cần có: Ảnh tem serial')
    assert.equal(rows[4].v, 'Sét đánh\nVa đập')
    assert.doesNotMatch(rowsText(rows), /PANEL_CELL_HOTSPOT|LIGHTNING|_CODE/)
  })

  test('INDEPENDENT có thời hạn: thời hạn kể từ mốc bắt đầu, lỗi được đổi, điều kiện, loại trừ (lấy từ bản chụp)', () => {
    const rows = contractReplacementRows(manufacturer())
    assert.deepEqual(rows, [
      { k: 'Thời hạn đổi mới', v: '02 tháng kể từ ngày nghiệm thu công trình' },
      { k: 'Hạng mục đổi mới', v: 'Điểm nóng cell' },
      { k: 'Điều kiện đổi mới', v: 'Lỗi do nhà sản xuất được xác nhận' },
      { k: 'Trường hợp loại trừ', v: 'Thiên tai, ngập nước' },
    ])
    // Không tự đặt 2 tháng: thời hạn là số của bản chụp
    assert.equal(
      contractReplacementRows(manufacturer({ replacementDurationMonths: 6 }))[0].v,
      '06 tháng kể từ ngày nghiệm thu công trình',
    )
  })

  test('INDEPENDENT không thời hạn: "Không áp dụng"', () => {
    assert.deepEqual(contractReplacementRows(manufacturer({ replacementDurationMonths: null })), [
      { k: 'Đổi mới miễn phí', v: 'Không áp dụng' },
    ])
  })

  test('LEGACY_REMEDY_SCOPE (và hợp đồng cũ không có mô hình): không bao giờ có thời hạn đổi mới', () => {
    for (const model of ['LEGACY_REMEDY_SCOPE', undefined]) {
      const withReplacement = contractReplacementRows(
        manufacturer({ replacementTermsModel: model, replacementDurationMonths: 2 }),
      )
      assert.equal(withReplacement.length, 1)
      assert.match(withReplacement[0].v, /Không có thời hạn đổi mới riêng.*"Thay thế"/)
      assert.doesNotMatch(withReplacement[0].v, /\d+ tháng/)
      const without = contractReplacementRows(manufacturer({ replacementTermsModel: model, remedyScope: ['REPAIR'] }))
      assert.match(without[0].v, /^Không áp dụng/)
    }
  })

  test('bảo hành thi công, sửa chữa: không có phần đổi mới miễn phí riêng', () => {
    assert.equal(
      contractReplacementRows(manufacturer({ category: 'INSTALLATION_WORKMANSHIP', provider: 'SMARTSOLAR' })),
      null,
    )
    assert.equal(
      contractReplacementRows(manufacturer({ category: 'REPAIR_WORKMANSHIP', provider: 'SMARTSOLAR' })),
      null,
    )
  })

  test('màn hợp đồng dùng dạng "contract"; trang quản trị giữ dạng có mã lỗi và nguồn điều khoản', () => {
    assert.match(read('src/features/contract-review/WarrantySchedule.tsx'), /variant="contract"/)
    const terms = read('src/features/warranty/PolicyTerms.tsx')
    assert.match(terms, /variant = 'admin'/)
    assert.match(terms, /Nguồn điều khoản/)
    assert.match(terms, /Chính sách đổi mới miễn phí/)
    assert.doesNotMatch(read('src/pages/warranty-policies-page.tsx'), /variant="contract"/)
  })
})

describe('nội dung hợp đồng và ký (§11.1)', () => {
  test('phần các bên chỉ in số định danh / CCCD từ thông tin bổ sung (khoá chuẩn trước, rồi khoá cũ)', () => {
    assert.equal(IDENTITY_NUMBER_LABEL, 'Số định danh cá nhân/CCCD')
    assert.equal(contractIdentityNumber({ identityNumber: ' 012345678901 ', citizenId: '999' }), '012345678901')
    assert.equal(contractIdentityNumber({ CitizenId: '012345678901' }), '012345678901')
    assert.equal(contractIdentityNumber({ representativeName: 'A' }), null)
    assert.equal(contractIdentityNumber(null), null)
    const content = read('src/features/contract-review/ContractContent.tsx')
    assert.doesNotMatch(content, /supplementPresentationRows/)
    assert.match(content, /contractIdentityNumber\(c\.supplement\)/)
  })

  test('bản xem trước không in disclaimer (đoạn cách ký) như một đoạn của hợp đồng', () => {
    const src = read('src/features/contract-review/InAppContract.tsx')
    const preview = src.slice(src.indexOf('export function InAppContractContent'))
    assert.doesNotMatch(preview, /disclaimer\b(?!`)/)
  })

  test('chức danh người ký: tiếng Anh đã biết thành tiếng Việt, chức danh khác giữ nguyên', () => {
    assert.equal(signatoryTitleLabel('Technical Manager'), 'Quản lý kỹ thuật')
    assert.equal(signatoryTitleLabel(' technical  manager '), 'Quản lý kỹ thuật')
    assert.equal(signatoryTitleLabel('Director'), 'Giám đốc')
    assert.equal(signatoryTitleLabel('Trưởng phòng kỹ thuật'), 'Trưởng phòng kỹ thuật')
    assert.equal(signatoryTitleLabel(null), null)
    for (const file of ['InAppContract.tsx', 'SigningStatus.tsx'])
      assert.match(read(`src/features/contract-review/${file}`), /signatoryTitleLabel\(s\.signatoryTitle\)/)
  })

  test('bản in hợp đồng: câu đợt 2 mới không có số giờ, không in hạn vận hành; điều khoản cũ giữ đúng số giờ đã ký', () => {
    const terms = 'Đợt 2 – 70% còn lại: 39.900.000 VND, thanh toán sau khi khách hàng nghiệm thu công trình.'
    assert.equal(balanceAfterAcceptance(terms), true)
    const html = contractPrintHtml({
      contract: {
        contractNumber: 'HD-1',
        version: 1,
        totalAmount: 57_000_000,
        warrantyMonths: 24,
        terms,
        pricingSnapshot: { lines: [] },
        customerSnapshot: {},
        paymentPlan: {
          total: 57_000_000,
          installments: [
            { sequence: 1, kind: 'DEPOSIT', percent: 30, amount: 17_100_000, dueAt: null, allocation: null },
            {
              sequence: 2,
              kind: 'BALANCE',
              percent: 70,
              amount: 39_900_000,
              dueAt: '2026-12-20T10:00:00+07:00',
              allocation: null,
            },
          ],
        },
      },
    })
    assert.match(html, /Đợt 2 \(70%\): <b>39\.900\.000 đồng<\/b>, thanh toán sau khi Bên A nghiệm thu công trình\./)
    assert.doesNotMatch(html, /72 giờ|trễ hạn|\(hạn ngày/)
  })

  test('màn hợp đồng và thanh toán không in "72 giờ" như điều khoản', () => {
    for (const file of [
      'src/pages/customer/contract-page.tsx',
      'src/features/installations/CustomerAcceptancePanel.tsx',
      'src/features/payment-plan/InstallmentPaymentBlock.tsx',
      'src/features/payment-plan/InstallmentPlanPanel.tsx',
      'src/features/payment-plan/paymentPlanDisplay.ts',
    ]) {
      const visible = read(file)
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\*|\/\*\*)/.test(line))
        .join('\n')
      assert.doesNotMatch(visible, /72 giờ/, file)
    }
  })
})

describe('đặt giờ khảo sát (§11.4)', () => {
  test('400 INVALID_BOOKING_TIME: bỏ giờ đã chọn, báo câu chuẩn; giờ trống tải lại khi mutation xong', () => {
    const display = read('src/features/scheduling/schedulingDisplay.ts')
    assert.match(display, /Khung giờ này không còn khả dụng, vui lòng chọn giờ khác/)
    const panel = read('src/features/scheduling/BookingPanel.tsx')
    assert.match(panel, /isSlotNoLongerAvailable\(e\)\) setSlot\(null\)/)
    assert.match(panel, /slotGone \? SLOT_NO_LONGER_AVAILABLE/)
    assert.match(
      read('src/pages/customer/direct-booking-page.tsx'),
      /e\.code === 'INVALID_BOOKING_TIME' \? `\$\{SLOT_NO_LONGER_AVAILABLE\}\.`/,
    )
    assert.match(read('src/hooks/useBooking.ts'), /invalidateQueries\(\{ queryKey: bookingKeys\.slotsAll \}\)/)
  })
})

describe('gói bảo vệ thiên tai: mọi tấm đủ điều kiện (§10)', () => {
  test('mua mới không gửi targetAssets, quantity', () => {
    assert.equal(isFullContractKind('DISASTER_PROTECTION'), true)
    assert.equal(isFullContractKind('WARRANTY_EXTENSION'), false)
    const body = defaultPurchaseBody({
      contractId: 'k',
      kind: 'DISASTER_PROTECTION',
      packageId: 'd',
      paymentMethod: 'ONLINE',
    })
    assert.deepEqual(body, { contractId: 'k', disasterPackageId: 'd', includeContract: false, paymentMethod: 'ONLINE' })
  })

  test('danh sách tấm chỉ đọc là các tấm còn mua được', () => {
    const panels = [
      { assetId: 'A', coverage: [{ kind: 'DISASTER_PROTECTION', heldUnits: 0, availableUnits: 1 }] },
      { assetId: 'B', coverage: [{ kind: 'DISASTER_PROTECTION', heldUnits: 0, availableUnits: 0 }] },
    ]
    assert.deepEqual(
      eligiblePanels(panels, 'DISASTER_PROTECTION').map((p) => p.assetId),
      ['A'],
    )
  })

  test('màn mua: không có chọn tấm cho thiên tai, hiện đơn giá và tổng, lý do chặn lấy từ blocker', () => {
    const src = read('src/features/after-sales/PanelPurchaseDialog.tsx')
    assert.match(src, /const mode: Mode = full \? 'DEFAULT'/)
    assert.match(src, /blockerText\(capacity\?\.blocker, kind\)/)
    assert.match(src, /k: 'Đơn giá'/)
    assert.match(src, /k: 'Tổng tiền dự kiến'/)
    const display = read('src/features/after-sales/servicePackageDisplay.ts')
    for (const pattern of [
      'installation-wide',
      'not provisioned yet',
      'are registered but the contract states',
      'are already covered',
    ])
      assert.ok(display.includes(pattern), pattern)
  })

  test('gia hạn giữ renewsSubscriptionId, không gửi tấm; gia hạn thiên tai phủ mọi tấm hiện tại', () => {
    assert.equal(canRenewKind('DISASTER_PROTECTION'), true)
    const body = renewalBody({
      contractId: 'k',
      kind: 'DISASTER_PROTECTION',
      packageId: 'd',
      renewsSubscriptionId: 's1',
      paymentMethod: 'ONLINE',
    })
    assert.equal(body.renewsSubscriptionId, 's1')
    assert.equal('targetAssets' in body, false)
    assert.equal('quantity' in body, false)
    const dialog = read('src/features/after-sales/RenewalDialog.tsx')
    assert.match(dialog, /full \? view\.panels/)
    assert.doesNotMatch(dialog, /Tấm đã thay không được gia hạn/)
  })
})
