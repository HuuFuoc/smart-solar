import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import {
  climateDegraded,
  climateMissingText,
  energyMissingText,
  hasRainfall,
  isRegionalClimate,
  rainfallBars,
  simulationStatusMeta,
} from '../src/features/pre-surveys/simulationOutcome.ts'
import { regionReasonText } from '../src/features/pre-surveys/regionalEstimate.ts'
import {
  allowsReplacement,
  approvedReplacements,
  evaluationSignature,
  faultDraftForAssets,
  groupPreviews,
  inspectionBody,
  mixedAssetTypes,
  PREVIEW_ASSET_MAX,
  previewAssetIds,
  replacementsMissing,
  replacementsWithoutWork,
  reportedItemIds,
} from '../src/features/after-sales/technicianVisitRules.ts'
import {
  canRecordDamage,
  declineBody,
  declineError,
  deviceConditionMeta,
  nextActionInfo,
  purchaseBody,
} from '../src/features/after-sales/damagedDeviceRules.ts'

// Đồng bộ web theo backend release/final-coding 5774ff4 (PVGIS / NASA POWER theo vùng, thử lại điểm mẫu) và sửa lỗi chọn tấm pin hư.
// Mỗi nhóm test gắn với một lỗi đã tái hiện hoặc một luật backend cụ thể

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const REGIONAL = 'HCMC_2025_REGIONAL_AREA_WEIGHTED'
const LEGACY = 'SITE_POINT_PVGIS_LEGACY'

const energy = (over = {}) => ({
  status: 'SUCCEEDED',
  reason: null,
  scenarios: [],
  estimateBasis: REGIONAL,
  ...over,
})
const climate = (over = {}) => ({
  status: 'SUCCEEDED',
  reason: null,
  failure: null,
  context: null,
  estimateBasis: REGIONAL,
  regional: null,
  ...over,
})

describe('Mô phỏng: PVGIS và NASA POWER độc lập', () => {
  test('chỉ PVGIS thiếu điểm mẫu: câu chỉ nói sản lượng, không nói mất khí hậu', () => {
    const text = energyMissingText(energy({ status: 'FAILED', reason: 'REGIONAL_COVERAGE_INSUFFICIENT' }), REGIONAL)
    assert.match(text, /PVGIS/)
    assert.match(text, /sản lượng/)
    assert.doesNotMatch(text, /khí hậu/)
  })
  test('chỉ NASA POWER thiếu điểm mẫu: câu chỉ nói khí hậu, không nói mất sản lượng', () => {
    const text = climateMissingText(
      climate({
        status: 'FAILED',
        reason: 'REGIONAL_COVERAGE_INSUFFICIENT',
        failure: { code: 'REGIONAL_COVERAGE_INSUFFICIENT', message: 'x' },
      }),
      true,
      REGIONAL,
    )
    assert.match(text, /NASA POWER/)
    assert.doesNotMatch(text, /sản lượng/)
  })
  test('lý do địa điểm (ngoài vùng, chưa rõ vùng, tạm tắt) vẫn áp cho cả hai thành phần', () => {
    for (const component of ['energy', 'climate', undefined]) {
      assert.match(regionReasonText('REGION_NOT_SUPPORTED', component), /sản lượng và khí hậu/)
    }
    assert.match(regionReasonText('REGIONAL_COVERAGE_INSUFFICIENT'), /Chưa đủ điểm mẫu/)
    assert.doesNotMatch(regionReasonText('REGIONAL_COVERAGE_INSUFFICIENT'), /sản lượng và khí hậu/)
  })
  test('PVGIS quá giờ: lấy mã lỗi của kịch bản; lỗi nguồn không gọi là "dữ liệu nắng" cho NASA POWER', () => {
    const failed = energy({
      status: 'FAILED',
      reason: 'PROVIDER_TIMEOUT',
      scenarios: [{ failure: { code: 'PROVIDER_TIMEOUT', message: 'x' } }],
    })
    assert.match(energyMissingText(failed, REGIONAL), /PVGIS: nguồn dữ liệu phản hồi quá chậm/)
    const nasa = climateMissingText(
      climate({
        status: 'FAILED',
        reason: 'PROVIDER_UNAVAILABLE',
        failure: { code: 'PROVIDER_UNAVAILABLE', message: 'x' },
      }),
      true,
      REGIONAL,
    )
    assert.match(nasa, /NASA POWER: không kết nối được nguồn dữ liệu/)
    assert.doesNotMatch(nasa, /nắng/)
  })
  test('nhãn trạng thái nói đúng thành phần thiếu', () => {
    assert.equal(simulationStatusMeta('COMPLETED', 'SUCCEEDED', 'SUCCEEDED').label, 'Hoàn tất')
    assert.equal(simulationStatusMeta('PARTIALLY_COMPLETED', 'SUCCEEDED', 'FAILED').label, 'Thiếu số liệu khí hậu')
    assert.equal(simulationStatusMeta('PARTIALLY_COMPLETED', 'FAILED', 'SUCCEEDED').label, 'Thiếu số liệu sản lượng')
    assert.equal(simulationStatusMeta('PARTIALLY_COMPLETED', 'FAILED', 'FAILED').label, 'Thiếu sản lượng và khí hậu')
    // Không xếp được tấm (NOT_APPLICABLE) mà NASA lỗi: thiếu là khí hậu, không phải "không có sản lượng"
    assert.equal(simulationStatusMeta('PARTIALLY_COMPLETED', 'NOT_APPLICABLE', 'FAILED').label, 'Thiếu số liệu khí hậu')
    assert.equal(
      simulationStatusMeta('PARTIALLY_COMPLETED', 'UNAVAILABLE', 'UNAVAILABLE').label,
      'Thiếu sản lượng và khí hậu',
    )
    // Bản tóm tắt của mô phỏng chính không có climateStatus: không đoán thêm
    assert.equal(simulationStatusMeta('PARTIALLY_COMPLETED', 'FAILED').label, 'Thiếu số liệu sản lượng')
    assert.equal(simulationStatusMeta('PARTIALLY_COMPLETED', 'NOT_APPLICABLE').label, 'Không có sản lượng')
  })
})

describe('Mô phỏng: kết quả theo vùng không báo lỗi của toạ độ công trình', () => {
  test('khí hậu theo vùng lỗi (khối regional null) vẫn là khí hậu khu vực, không báo "chưa có toạ độ"', () => {
    const failed = climate({
      status: 'FAILED',
      reason: 'PROVIDER_TIMEOUT',
      failure: { code: 'PROVIDER_TIMEOUT', message: 'x' },
    })
    assert.equal(isRegionalClimate(failed, REGIONAL), true)
    assert.doesNotMatch(climateMissingText(failed, false, REGIONAL), /toạ độ/)
    assert.doesNotMatch(energyMissingText(energy({ status: 'FAILED', reason: 'LOCATION_MISSING' }), REGIONAL), /toạ độ/)
  })
  test('kết quả cũ tính tại toạ độ công trình: thiếu toạ độ vẫn là lý do thật', () => {
    const legacy = climate({ status: 'UNAVAILABLE', reason: 'LOCATION_MISSING', estimateBasis: LEGACY })
    assert.equal(isRegionalClimate(legacy, LEGACY), false)
    assert.match(climateMissingText(legacy, false, LEGACY), /chưa có toạ độ/)
    assert.match(
      energyMissingText(energy({ status: 'UNAVAILABLE', reason: 'LOCATION_MISSING', estimateBasis: LEGACY }), LEGACY),
      /chưa có toạ độ/,
    )
  })
  test('khí hậu DEGRADED được đánh dấu, COMPLETE thì không', () => {
    assert.equal(climateDegraded(climate({ regional: { quality: 'DEGRADED' } })), true)
    assert.equal(climateDegraded(climate({ regional: { quality: 'COMPLETE' } })), false)
    assert.equal(climateDegraded(climate({ status: 'FAILED', regional: null })), false)
  })
  test('khung khí hậu dùng cách tính của kết quả, mục DEGRADED có câu riêng', () => {
    const src = read('../src/features/pre-surveys/SimulationDetails.tsx')
    assert.match(src, /isRegionalClimate\(climate, detail\.estimateBasis\)/)
    assert.match(src, /Một phần điểm mẫu chưa có số liệu/)
  })
})

describe('Mô phỏng: biểu đồ lượng mưa', () => {
  test('12 tháng T1 đến T12 theo month của backend; null là chưa có số liệu, 0 mm là 0 thật', () => {
    const bars = rainfallBars([
      { month: 2, precipitationMm: 0 },
      { month: 1, precipitationMm: 14.6 },
      { month: 3, precipitationMm: null },
    ])
    assert.equal(bars.length, 12)
    assert.deepEqual(
      bars.slice(0, 4).map((b) => [b.label, b.mm]),
      [
        ['T1', 14.6],
        ['T2', 0],
        ['T3', null],
        ['T4', null],
      ],
    )
    assert.equal(hasRainfall(bars), true)
  })
  test('không tháng nào có số thì không vẽ, không bịa 0', () => {
    const bars = rainfallBars([{ month: 1, precipitationMm: null }])
    assert.equal(hasRainfall(bars), false)
    assert.ok(bars.every((b) => b.mm === null))
    assert.equal(hasRainfall(rainfallBars([])), false)
  })
  test('biểu đồ nằm trong mục khí hậu, giữ bảng khí hậu và dòng nguồn; không vẽ cột cho tháng thiếu số', () => {
    const details = read('../src/features/pre-surveys/SimulationDetails.tsx')
    assert.match(details, /hasRainfall\(rainfall\) && <RainfallChart bars=\{rainfall\} \/>/)
    assert.match(details, /Mưa \(mm\)/)
    assert.match(details, /NASA POWER, trung bình các năm/)
    const chart = read('../src/features/pre-surveys/RainfallChart.tsx')
    assert.match(chart, /bar\.mm !== null && bar\.mm > 0/)
    assert.match(chart, /chưa có số liệu/)
    assert.match(chart, /aria-live="polite"/)
    // Dùng chung hình học với biểu đồ sản lượng
    assert.match(chart, /from '@\/features\/pre-surveys\/chartGeometry'/)
    assert.match(read('../src/features/pre-surveys/EnergyChart.tsx'), /from '@\/features\/pre-surveys\/chartGeometry'/)
  })
})

describe('Mô phỏng: thời gian chờ và bấm trùng', () => {
  test('lệnh chạy có timeout theo ngân sách 25 giây của backend cộng phần xếp tấm', () => {
    const service = read('../src/services/simulationService.ts')
    const match = /SIMULATION_TIMEOUT_MS = (\d[\d_]*)/.exec(service)
    assert.ok(match)
    const ms = Number(match[1].replaceAll('_', ''))
    assert.ok(ms > 25_000 && ms < 60_000, `${ms}`)
    assert.match(service, /timeout: SIMULATION_TIMEOUT_MS/)
  })
  test('hết giờ thành mã REQUEST_TIMEOUT (không phải mất mạng); màn hình tải lại danh sách lần chạy', () => {
    assert.match(read('../src/services/api/client.ts'), /ECONNABORTED[\s\S]*REQUEST_TIMEOUT/)
    const workspace = read('../src/features/pre-surveys/SimulationWorkspace.tsx')
    assert.match(
      workspace,
      /error\.code === REQUEST_TIMEOUT[\s\S]*invalidateQueries\(\{ queryKey: simulationKeys\.list\(preSurveyId\) \}\)/,
    )
  })
  test('một lệnh mỗi lúc: chặn bằng ref trước khi isPending kịp vẽ lại, mở lại trong finally', () => {
    const workspace = read('../src/features/pre-surveys/SimulationWorkspace.tsx')
    assert.match(workspace, /if \(inFlight\.current \|\| running/)
    assert.match(workspace, /finally \{\s*inFlight\.current = false/)
  })
})

describe('Chọn tấm pin hư: chọn thiết bị không tự quyết cách sửa', () => {
  const faults = [
    { code: 'PANEL_GLASS', appliesTo: ['PANEL'] },
    { code: 'INV_FAN', appliesTo: ['INVERTER'] },
    { code: 'WIRING', appliesTo: ['INSTALLATION'] },
  ]
  test('đổi sang thiết bị không hợp mã lỗi: bỏ mã lỗi và cách sửa đã chọn cho mã đó', () => {
    assert.deepEqual(
      faultDraftForAssets({ faultCode: 'PANEL_GLASS', repairMethod: 'REPLACEMENT' }, ['INVERTER'], faults),
      {
        faultCode: '',
        repairMethod: '',
      },
    )
  })
  test('thêm tấm pin cùng loại: giữ mã lỗi và cách sửa hợp lệ', () => {
    assert.deepEqual(
      faultDraftForAssets({ faultCode: 'PANEL_GLASS', repairMethod: 'ON_SITE' }, ['PANEL', 'PANEL'], faults),
      { faultCode: 'PANEL_GLASS', repairMethod: 'ON_SITE' },
    )
  })
  test('bỏ hết thiết bị: bỏ cách sửa cần thiết bị, giữ lỗi thi công và sửa tại chỗ', () => {
    assert.deepEqual(faultDraftForAssets({ faultCode: 'WIRING', repairMethod: 'REPLACEMENT' }, [], faults), {
      faultCode: 'WIRING',
      repairMethod: '',
    })
    assert.deepEqual(faultDraftForAssets({ faultCode: 'WIRING', repairMethod: 'ON_SITE' }, [], faults), {
      faultCode: 'WIRING',
      repairMethod: 'ON_SITE',
    })
  })
  test('chưa chọn mã lỗi thì đổi thiết bị không xoá cách sửa', () => {
    assert.deepEqual(faultDraftForAssets({ faultCode: '', repairMethod: 'OFF_SITE' }, ['PANEL'], faults), {
      faultCode: '',
      repairMethod: 'OFF_SITE',
    })
  })
  test('thiết bị khác loại trong một hạng mục được nhận ra để nhắc tách hạng mục', () => {
    assert.equal(mixedAssetTypes(['PANEL', 'INVERTER']), true)
    assert.equal(mixedAssetTypes(['PANEL', 'PANEL']), false)
  })
  test('FaultFields không còn khoá hay tự đổi cách sửa; báo vướng bảo hành bằng câu', () => {
    const src = read('../src/features/after-sales/FaultFields.tsx')
    assert.doesNotMatch(src, /useEffect/)
    assert.doesNotMatch(src, /blockedRepairMethods|allowedRepairMethod|Đã đổi từ/)
    assert.match(src, /evaluationRemedyConflicts\(group\.evaluation, draft\.repairMethod, hasParts\)/)
    assert.match(src, /useEvaluationPreviewsQuery\(visitId, previewIds, previewCode\)/)
    assert.doesNotMatch(read('../src/features/warranty/warrantyDisplay.ts'), /allowedRepairMethod/)
  })
})

describe('Chọn tấm pin hư: xem thử bảo hành riêng từng thiết bị', () => {
  const evaluation = (over = {}) => ({
    result: 'ELIGIBLE',
    warrantyType: 'MANUFACTURER',
    candidates: [
      { warrantyType: 'MANUFACTURER', result: 'ELIGIBLE', remedyScope: ['REPLACEMENT', 'LABOR'], reasonCodes: [] },
    ],
    ...over,
  })
  test('mỗi thiết bị một lần xem thử, tối đa PREVIEW_ASSET_MAX; không gắn thiết bị thì xem phần thi công', () => {
    assert.deepEqual(previewAssetIds([]), [null])
    assert.deepEqual(previewAssetIds(['a', 'b']), ['a', 'b'])
    const many = Array.from({ length: PREVIEW_ASSET_MAX + 3 }, (_, i) => `p${i}`)
    assert.equal(previewAssetIds(many).length, PREVIEW_ASSET_MAX)
  })
  test('cùng kết luận chung một khối; khác kết luận (hết hạn bảo hành) tách khối, không mượn quyền lợi', () => {
    const expired = evaluation({
      result: 'NOT_ELIGIBLE',
      candidates: [
        { warrantyType: 'MANUFACTURER', result: 'NOT_ELIGIBLE', remedyScope: [], reasonCodes: ['WARRANTY_EXPIRED'] },
      ],
    })
    const groups = groupPreviews([
      { assetId: 'a', evaluation: evaluation() },
      { assetId: 'b', evaluation: expired },
      { assetId: 'c', evaluation: evaluation() },
      { assetId: 'd', evaluation: undefined },
    ])
    assert.deepEqual(
      groups.map((g) => g.assetIds),
      [['a', 'c'], ['b']],
    )
    assert.equal(groups[1].evaluation.result, 'NOT_ELIGIBLE')
  })
  test('dấu kết luận không phụ thuộc thứ tự mảng của backend', () => {
    const a = evaluation({
      candidates: [
        {
          warrantyType: 'MANUFACTURER',
          result: 'ELIGIBLE',
          remedyScope: ['LABOR', 'REPLACEMENT'],
          reasonCodes: ['X', 'Y'],
        },
      ],
    })
    const b = evaluation({
      candidates: [
        {
          warrantyType: 'MANUFACTURER',
          result: 'ELIGIBLE',
          remedyScope: ['REPLACEMENT', 'LABOR'],
          reasonCodes: ['Y', 'X'],
        },
      ],
    })
    assert.equal(evaluationSignature(a), evaluationSignature(b))
  })
  test('truy vấn xem thử theo khoá thiết bị + mã lỗi (không lẫn kết quả của lựa chọn trước)', () => {
    const hook = read('../src/hooks/useStructuredAfterSales.ts')
    assert.match(
      hook,
      /useQueries\(\{\s*queries: assetIds\.map\(\(assetId\) => \(\{\s*queryKey: structuredKeys\.preview\(visitId, assetId, faultCode\)/,
    )
  })
  test('gửi đi: mỗi thiết bị một hạng mục, giữ assetId và đúng cách sửa kỹ thuật viên chọn', () => {
    const body = inspectionBody({
      report: 'Kiểm tra',
      noFault: false,
      stayOnSite: true,
      items: [
        {
          assetId: '',
          assetIds: ['p1', 'p2'],
          description: 'Kính vỡ',
          diagnosis: 'Vỡ kính',
          requiredParts: '',
          faultCode: 'PANEL_GLASS',
          unresolved: false,
          observedCondition: '',
          cause: '',
          repairMethod: 'ON_SITE',
        },
      ],
    })
    assert.deepEqual(
      body.items.map((i) => [i.assetId, i.faultCode, i.repairMethod]),
      [
        ['p1', 'PANEL_GLASS', 'ON_SITE'],
        ['p2', 'PANEL_GLASS', 'ON_SITE'],
      ],
    )
  })
})

describe('Báo cáo công việc: thay thiết bị và hạng mục chưa xong', () => {
  const assets = [{ assetId: 'a' }, { assetId: 'b' }, { assetId: 'c' }]
  const diagnosed = {
    itemId: 'i1',
    assetId: 'a',
    diagnosisState: 'CLASSIFIED',
    repairMethod: 'REPLACEMENT',
    repairMethodApproved: true,
    status: 'AUTHORIZED',
    coverage: 'MANUFACTURER_WARRANTY',
  }
  test('hạng mục có chẩn đoán: chỉ cách thay thiết bị đã chốt và đã được làm', () => {
    assert.equal(allowsReplacement(diagnosed), true)
    assert.equal(allowsReplacement({ ...diagnosed, repairMethod: 'ON_SITE' }), false)
    assert.equal(allowsReplacement({ ...diagnosed, repairMethodApproved: false }), false)
    assert.equal(allowsReplacement({ ...diagnosed, status: 'OPEN' }), false)
    assert.equal(allowsReplacement({ ...diagnosed, status: 'DECLINED' }), false)
  })
  test('hạng mục cũ (chưa chẩn đoán): đã được làm và đã quyết định bảo hành hoặc đã trả; chưa quyết định thì không', () => {
    const legacy = { ...diagnosed, diagnosisState: null, repairMethod: null, repairMethodApproved: false }
    assert.equal(allowsReplacement(legacy), true)
    assert.equal(allowsReplacement({ ...legacy, coverage: 'CHARGEABLE' }), true)
    assert.equal(allowsReplacement({ ...legacy, coverage: 'PENDING' }), false)
    assert.equal(allowsReplacement({ ...legacy, status: 'OPEN' }), false)
  })
  test('yêu cầu không có hạng mục cho thay thì không thay được thiết bị nào (backend 2026-12-18)', () => {
    assert.deepEqual(approvedReplacements(assets, []), [])
    assert.deepEqual(
      approvedReplacements(assets, [diagnosed, { ...diagnosed, itemId: 'i2', assetId: 'b', repairMethod: 'ON_SITE' }]),
      [assets[0]],
    )
  })
  test('chỉ gửi hạng mục đã đánh dấu làm xong', () => {
    assert.deepEqual(reportedItemIds(['i1', 'i2', 'i3'], { i1: true, i2: false }), ['i1'])
    assert.deepEqual(reportedItemIds(['i1'], {}), [])
  })
  test('dòng thay thiết bị phải thuộc hạng mục đã làm xong (lần này hoặc trước đó)', () => {
    const drafts = [
      { key: 'r1', replacedAssetId: 'a' },
      { key: 'r2', replacedAssetId: 'b' },
      { key: 'r3', replacedAssetId: '' },
    ]
    const items = [
      { ...diagnosed, itemId: 'i1', assetId: 'a', status: 'AUTHORIZED' },
      { ...diagnosed, itemId: 'i2', assetId: 'b', status: 'DONE' },
    ]
    assert.deepEqual(replacementsWithoutWork(drafts, items, []), ['r1'])
    assert.deepEqual(replacementsWithoutWork(drafts, items, ['i1']), [])
  })
  test('hạng mục sửa tại chỗ của cùng thiết bị đã xong không thay cho hạng mục thay thiết bị chưa xong', () => {
    const drafts = [{ key: 'r1', replacedAssetId: 'a' }]
    const items = [
      { ...diagnosed, itemId: 'swap', assetId: 'a', status: 'AUTHORIZED' },
      { ...diagnosed, itemId: 'fix', assetId: 'a', status: 'AUTHORIZED', repairMethod: 'ON_SITE' },
    ]
    assert.deepEqual(replacementsWithoutWork(drafts, items, ['fix']), ['r1'])
    assert.deepEqual(replacementsWithoutWork(drafts, items, ['swap']), [])
  })
  test('hạng mục thay thiết bị chưa đánh dấu xong thì không bắt ghi thiết bị mới', () => {
    const old = {
      assetId: 'a',
      status: 'ACTIVE',
      quantity: 1,
      replacesAssetId: null,
      serialNumber: 'A',
      offSiteStatus: null,
    }
    assert.equal(replacementsMissing([], [diagnosed], [], [old]).length, 0)
    assert.equal(replacementsMissing(['i1'], [diagnosed], [], [old]).length, 1)
  })
  test('form báo cáo chỉ gửi hạng mục đã xong và báo số hạng mục còn lại', () => {
    const src = read('../src/features/after-sales/VisitReportForms.tsx')
    assert.match(src, /Đã làm xong hạng mục này/)
    assert.match(src, /\.filter\(\(item\) => reported\.includes\(item\.itemId\)\)/)
    assert.match(src, /replacementsMissing\(\s*reported,/)
    assert.match(src, /chưa xong giữ nguyên chờ buổi sau/)
  })
})

describe('Hậu mãi: thay miễn phí, mua thiết bị, từ chối, bảo hành một phần, thiên tai', () => {
  test('việc tiếp theo theo backend: bảo hành thay không bán; được mua thì mời mua; thiên tai không còn là việc riêng', () => {
    assert.match(nextActionInfo('FREE_REPLACEMENT').detail, /không bán/)
    assert.match(nextActionInfo('OFFER_REPLACEMENT_PURCHASE').detail, /hợp đồng mới/)
    assert.equal(nextActionInfo('DISASTER_SUPPORTED_WORK').label, nextActionInfo('NONE').label)
  })
  test('đồng ý mua luôn gửi customerAgreed true kèm hạng mục; từ chối phải có lý do', () => {
    assert.deepEqual(purchaseBody({ itemId: 'i1' }, '', { answer: 'none', kinds: [] }), {
      itemId: 'i1',
      customerAgreed: true,
      note: null,
      changesRequired: [],
    })
    assert.ok(declineError('   '))
    assert.deepEqual(declineBody({ itemId: 'i1' }, ' Đắt quá '), { itemId: 'i1', reason: 'Đắt quá' })
  })
  test('thiết bị chỉ là Đã thay thế khi backend trả REPLACED; ACTIVE có nonOperationalSince là hư nhưng chưa thay', () => {
    assert.equal(deviceConditionMeta({ status: 'REPLACED' }).label, 'Đã thay thế')
    assert.match(
      deviceConditionMeta({ status: 'ACTIVE', nonOperationalSince: '2026-12-19T00:00:00Z' }).label,
      /Hư hỏng/,
    )
    assert.notEqual(deviceConditionMeta({ status: 'PENDING_ACCEPTANCE' }).label, 'Đã thay thế')
    assert.notEqual(deviceConditionMeta({ status: 'ACTIVE' }).label, 'Đã thay thế')
  })
  test('đang mua dở thì không ghi hư hỏng lại (không mở mua hai lần)', () => {
    const device = {
      assetId: 'a',
      serialNumber: 'S1',
      itemId: 'i1',
      diagnosisState: 'CLASSIFIED',
      status: 'ACTIVE',
      nextAction: 'CONTINUE_PURCHASE',
    }
    assert.equal(canRecordDamage(device), false)
  })
  test('báo giá sửa chữa không bán thiết bị nguyên chiếc; dòng tự nhập chỉ nhân công và vận chuyển', () => {
    const rules = read('../src/features/after-sales/technicianVisitRules.ts')
    assert.match(rules, /WHOLE_DEVICE_TYPES = \['SOLAR_PANEL', 'INVERTER', 'BATTERY', 'METER'\]/)
    assert.match(rules, /CUSTOM_COMPONENT_KINDS = \['LABOR', 'TRANSPORT'\]/)
    assert.match(read('../src/features/after-sales/RepairQuotationDialog.tsx'), /repairCatalogProducts\(/)
  })
})
