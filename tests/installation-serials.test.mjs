// Luật ghi serial thiết bị lắp đặt (src/features/installations/serialRules.ts), bám SerialBatchRules.Expand,
// AuthorizedQuantityProblemAsync và kiểm serial khi báo hoàn thành của backend 0ff75df. Chạy: npm test
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  SERIAL_LIMITS,
  alreadyRegistered,
  authorizedByType,
  batchErrorField,
  duplicateSerialFrom,
  duplicateSerials,
  emptyRange,
  expandRange,
  lotConversionPlan,
  normalizeSerial,
  outcomeUnknown,
  assetFieldErrorsFrom,
  contractDifferencesFrom,
  contractDifferencesText,
  quantityExceededFrom,
  quantityExceededText,
  quantityLimitText,
  remainingFor,
  serialBatchBody,
  serialCoverage,
  serialPreviewText,
  singleSerialAsset,
  splitSerialList,
  unidentifiedAssets,
  unidentifiedFromDetails,
  unidentifiedText,
  validateSerialList,
  validateSingleSerial,
} from '../src/features/installations/serialRules.ts'

const LABELS = { PANEL: 'Tấm pin', INVERTER: 'Inverter' }
const labelOf = (t) => LABELS[t] ?? t
const range = (r) => ({ ...emptyRange(), ...r })
const product = { assetType: 'PANEL', productId: 'p-1', manufacturer: ' Jinko ', model: 'Tiger Neo 550 ' }

describe('danh sách serial', () => {
  test('tách theo dòng, dấu phẩy, chấm phẩy; cắt khoảng trắng; đổi chữ hoa; bỏ dòng trống', () => {
    assert.deepEqual(splitSerialList(' jk000001\n\nJK000002 , jk000003;\r\n  '), ['JK000001', 'JK000002', 'JK000003'])
    assert.equal(normalizeSerial('  ab-01 '), 'AB-01')
  })

  test('khoảng trắng giữa serial giữ nguyên (không tách)', () => {
    assert.deepEqual(splitSerialList('SN 0001\nSN 0002'), ['SN 0001', 'SN 0002'])
  })

  test('trống thì báo lỗi', () => {
    assert.equal(validateSerialList(' \n ').error, 'Nhập ít nhất một serial.')
  })

  test('trùng sau khi chuẩn hoá bị chặn, liệt kê serial trùng', () => {
    assert.deepEqual(duplicateSerials(['A', 'B', 'A', 'C', 'B']), ['A', 'B'])
    const r = validateSerialList('jk1\nJK1 \nJK2')
    assert.match(r.error, /Serial bị lặp: JK1/)
  })

  test('tối đa 500 serial một lần', () => {
    const ok = Array.from({ length: 500 }, (_, i) => `S${i}`).join('\n')
    assert.equal(validateSerialList(ok).error, null)
    const tooMany = Array.from({ length: 501 }, (_, i) => `S${i}`).join('\n')
    assert.match(validateSerialList(tooMany).error, /tối đa 500 serial/)
  })

  test('mỗi serial tối đa 100 ký tự', () => {
    assert.equal(validateSerialList('A'.repeat(100)).error, null)
    assert.match(validateSerialList('A'.repeat(101)).error, /dài quá 100 ký tự/)
  })

  test('ô một serial chỉ nhận đúng một giá trị', () => {
    assert.equal(validateSingleSerial('jk000001').error, null)
    assert.deepEqual(validateSingleSerial('jk000001').serials, ['JK000001'])
    assert.match(validateSingleSerial('A\nB').error, /chỉ nhận một serial/)
    assert.match(validateSingleSerial('').error, /Nhập serial/)
  })
})

describe('dãy serial liên tiếp', () => {
  test('giữ số 0 đứng đầu, ghép tiền tố / hậu tố, đổi chữ hoa', () => {
    const r = expandRange(range({ prefix: 'jk', start: '000001', end: '000012', suffix: '-a' }))
    assert.deepEqual(r.errors, {})
    assert.equal(r.serials.length, 12)
    assert.equal(r.first, 'JK000001-A')
    assert.equal(r.last, 'JK000012-A')
    assert.equal(r.serials[9], 'JK000010-A')
  })

  test('một phần tử khi start = end', () => {
    const r = expandRange(range({ prefix: 'X', start: '0099', end: '0099' }))
    assert.deepEqual(r.serials, ['X0099'])
  })

  test('18 chữ số tính bằng BigInt, không mất chính xác', () => {
    const r = expandRange(range({ start: '999999999999999990', end: '999999999999999999' }))
    assert.deepEqual(r.errors, {})
    assert.equal(r.count, 10n)
    assert.equal(r.first, '999999999999999990')
    assert.equal(r.last, '999999999999999999')
    // Number sẽ làm tròn 999999999999999999 thành 1000000000000000000
    assert.notEqual(String(Number('999999999999999999')), '999999999999999999')
  })

  test('19 chữ số, chữ trong phần số, ô trống bị chặn', () => {
    assert.ok(expandRange(range({ start: '1'.repeat(19), end: '1'.repeat(19) })).errors.start)
    assert.ok(expandRange(range({ start: '00A1', end: '0002' })).errors.start)
    assert.equal(expandRange(range({ start: '', end: '1' })).errors.start, 'Nhập số đầu dãy.')
    assert.equal(expandRange(range({ start: '1', end: '' })).errors.end, 'Nhập số cuối dãy.')
  })

  test('số chữ số của đầu và cuối phải bằng nhau', () => {
    const r = expandRange(range({ start: '001', end: '0100' }))
    assert.match(r.errors.end, /đúng 3 chữ số/)
    assert.equal(r.serials, null)
  })

  test('cuối nhỏ hơn đầu bị chặn', () => {
    assert.match(expandRange(range({ start: '010', end: '009' })).errors.end, /không được nhỏ hơn/)
  })

  test('dãy quá 500 serial: báo số lượng, không sinh danh sách', () => {
    const r = expandRange(range({ prefix: 'P', start: '000001', end: '000501' }))
    assert.equal(r.count, 501n)
    assert.equal(r.serials, null)
    assert.match(r.errors.range, /tối đa 500/)
    assert.equal(expandRange(range({ start: '000001', end: '000500' })).serials.length, SERIAL_LIMITS.perRequest)
  })

  test('tiền tố / hậu tố: tối đa 40 ký tự chữ, số, - _ / .', () => {
    assert.equal(expandRange(range({ prefix: 'A-B_C/D.E', start: '1', end: '1' })).errors.prefix, undefined)
    assert.ok(expandRange(range({ prefix: 'A'.repeat(41), start: '1', end: '1' })).errors.prefix)
    assert.ok(expandRange(range({ prefix: 'AB CD', start: '1', end: '1' })).errors.prefix)
    assert.ok(expandRange(range({ suffix: 'Đ', start: '1', end: '1' })).errors.suffix)
  })

  test('chữ xem trước số lượng, serial đầu và cuối', () => {
    assert.equal(serialPreviewText(100n, 'JK000001', 'JK000100'), '100 serial: JK000001 … JK000100')
    assert.equal(serialPreviewText(1, 'JK1', 'JK1'), '1 serial: JK1')
  })
})

describe('thân lệnh gửi backend', () => {
  test('danh sách: chỉ có serialNumbers, không có range', () => {
    const body = serialBatchBody(product, { kind: 'list', serials: ['A1', 'A2'] }, ' Mái A ')
    assert.deepEqual(body, {
      assetType: 'PANEL',
      productId: 'p-1',
      manufacturer: 'Jinko',
      model: 'Tiger Neo 550',
      positionCode: 'Mái A',
      serialNumbers: ['A1', 'A2'],
    })
    assert.equal('range' in body, false)
  })

  test('dãy: giữ nguyên chuỗi số (số 0 đứng đầu), tiền / hậu tố trống gửi null', () => {
    const body = serialBatchBody(product, { kind: 'range', range: range({ start: ' 000001', end: '000012 ' }) }, '')
    assert.deepEqual(body.range, { prefix: null, start: '000001', end: '000012', suffix: null })
    assert.equal(body.positionCode, null)
    assert.equal('serialNumbers' in body, false)
  })

  test('một serial: số lượng để backend hiểu là 1, serial đã chuẩn hoá, không gửi bảo hành', () => {
    assert.deepEqual(singleSerialAsset(product, ' jk000025 ', ''), {
      assetType: 'PANEL',
      productId: 'p-1',
      manufacturer: 'Jinko',
      model: 'Tiger Neo 550',
      serialNumber: 'JK000025',
      positionCode: null,
      warrantyMonths: null,
      quantity: null,
    })
  })
})

describe('số được phép theo loại thiết bị', () => {
  const items = [
    { assetType: 'PANEL', contractedQuantity: 8, trackingKind: 'EQUIPMENT' },
    { assetType: 'PANEL', contractedQuantity: 4, trackingKind: 'EQUIPMENT' },
    { assetType: 'INVERTER', contractedQuantity: 1, trackingKind: 'EQUIPMENT' },
    { assetType: 'OTHER', contractedQuantity: 30.5, trackingKind: 'MATERIAL' },
  ]

  test('gộp theo loại (không theo sản phẩm), bỏ vật tư, làm tròn xuống', () => {
    const map = authorizedByType([...items, { assetType: 'PANEL', contractedQuantity: 0.5 }])
    assert.equal(map.get('PANEL'), 12)
    assert.equal(map.get('INVERTER'), 1)
    assert.equal(map.has('OTHER'), false)
  })

  test('bảng tóm tắt: đã lắp, có serial, thiếu serial, còn được ghi', () => {
    const assets = [
      ...Array.from({ length: 8 }, (_, i) => ({
        assetId: `s${i}`,
        assetType: 'PANEL',
        serialNumber: `JK${i}`,
        quantity: 1,
      })),
      { assetId: 'lot', assetType: 'PANEL', serialNumber: null, quantity: 4 },
      { assetId: 'inv', assetType: 'INVERTER', serialNumber: 'INV1', quantity: 1 },
    ]
    assert.deepEqual(serialCoverage(items, assets), [
      { assetType: 'PANEL', contracted: 12, registered: 12, withSerial: 8, withoutSerial: 4, remaining: 0, over: 0 },
      { assetType: 'INVERTER', contracted: 1, registered: 1, withSerial: 1, withoutSerial: 0, remaining: 0, over: 0 },
    ])
  })

  test('thay sản phẩm khác vẫn tính chung số của loại: tấm pin thứ 13 không được ghi', () => {
    const assets = Array.from({ length: 12 }, (_, i) => ({
      assetId: `a${i}`,
      assetType: 'PANEL',
      serialNumber: `X${i}`,
      quantity: 1,
    }))
    const coverage = serialCoverage(items, assets)
    assert.equal(remainingFor('PANEL', coverage), 0)
    assert.match(quantityLimitText(1, 0, 'Tấm pin'), /Đã ghi đủ tấm pin/)
    assert.match(quantityLimitText(5, 3, 'Tấm pin'), /chỉ còn được ghi 3 tấm pin, lần này có 5/)
    assert.equal(quantityLimitText(3, 3, 'Tấm pin'), null)
  })

  test('dữ liệu cũ ghi vượt: hiện số vượt, còn được ghi là 0', () => {
    const assets = [{ assetId: 'lot', assetType: 'PANEL', serialNumber: null, quantity: 15 }]
    const [panel] = serialCoverage(items, assets)
    assert.equal(panel.over, 3)
    assert.equal(panel.remaining, 0)
  })

  test('hợp đồng cũ không có tấm pin / inverter trong danh mục: không giới hạn', () => {
    const assets = [{ assetId: 'lot', assetType: 'PANEL', serialNumber: null, quantity: 20 }]
    const coverage = serialCoverage([], assets)
    assert.deepEqual(coverage, [
      {
        assetType: 'PANEL',
        contracted: null,
        registered: 20,
        withSerial: 0,
        withoutSerial: 20,
        remaining: null,
        over: 0,
      },
    ])
    assert.equal(remainingFor('PANEL', coverage), null)
    assert.equal(quantityLimitText(500, null, 'Tấm pin'), null)
    assert.equal(remainingFor('BATTERY', coverage), null)
  })
})

describe('lô tạm và báo hoàn thành', () => {
  const assets = [
    { assetId: 'a', assetType: 'PANEL', serialNumber: 'JK1', quantity: 1 },
    { assetId: 'b', assetType: 'PANEL', serialNumber: null, quantity: 4 },
    { assetId: 'c', assetType: 'INVERTER', serialNumber: null, quantity: 1 },
    { assetId: 'd', assetType: 'METER', serialNumber: null, quantity: 2 },
  ]

  test('chỉ lô tấm pin / inverter là chưa định danh; đồng hồ, cáp đếm theo số lượng vẫn được', () => {
    assert.deepEqual(unidentifiedAssets(assets), [
      { assetId: 'b', assetType: 'PANEL', quantity: 4 },
      { assetId: 'c', assetType: 'INVERTER', quantity: 1 },
    ])
    assert.equal(unidentifiedText(unidentifiedAssets(assets), labelOf), '4 tấm pin và 1 inverter chưa có serial')
    assert.equal(unidentifiedText([], labelOf), null)
  })

  test('đọc details.unidentified[] của INSTALLATION_SERIALS_REQUIRED, bỏ mục sai dạng', () => {
    const details = {
      unidentified: [
        { assetId: 'b', assetType: 'PANEL', quantity: 4 },
        { assetId: 'c', assetType: 'INVERTER' },
        { nope: true },
        'x',
      ],
    }
    assert.deepEqual(unidentifiedFromDetails(details), [
      { assetId: 'b', assetType: 'PANEL', quantity: 4 },
      { assetId: 'c', assetType: 'INVERTER', quantity: 1 },
    ])
    assert.deepEqual(unidentifiedFromDetails(null), [])
    assert.deepEqual(unidentifiedFromDetails({ unidentified: 'x' }), [])
  })
})

describe('đổi lô tạm sang serial', () => {
  const items = [{ assetType: 'PANEL', contractedQuantity: 12 }]
  const lotOf = (quantity) => ({ assetId: 'lot', assetType: 'PANEL', serialNumber: null, quantity })
  const serials = (n) =>
    Array.from({ length: n }, (_, i) => ({ assetId: `s${i}`, assetType: 'PANEL', serialNumber: `S${i}`, quantity: 1 }))

  test('đủ số của lô: xoá lô rồi ghi serial', () => {
    const coverage = serialCoverage(items, [...serials(8), lotOf(4)])
    assert.deepEqual(lotConversionPlan(lotOf(4), 4, coverage, 'Tấm pin'), {
      step: 'remove',
      keep: 0,
      error: null,
      note: null,
    })
  })

  test('ít hơn số của lô: sửa giảm lô, phần còn lại vẫn chờ serial', () => {
    const coverage = serialCoverage(items, [...serials(8), lotOf(4)])
    const plan = lotConversionPlan(lotOf(4), 3, coverage, 'Tấm pin')
    assert.equal(plan.step, 'reduce')
    assert.equal(plan.keep, 1)
    assert.equal(plan.error, null)
    assert.match(plan.note, /Lô còn 1 tấm pin/)
  })

  test('nhiều hơn lô nhưng trong số hợp đồng: được, kèm câu nhắc', () => {
    const coverage = serialCoverage(items, [...serials(6), lotOf(4)])
    const plan = lotConversionPlan(lotOf(4), 6, coverage, 'Tấm pin')
    assert.equal(plan.step, 'remove')
    assert.equal(plan.error, null)
    assert.match(plan.note, /Ghi thêm 2 tấm pin/)
  })

  test('vượt số hợp đồng sau khi đổi: chặn trước khi xoá lô', () => {
    const coverage = serialCoverage(items, [...serials(8), lotOf(4)])
    assert.match(lotConversionPlan(lotOf(4), 5, coverage, 'Tấm pin').error, /sẽ có 13 tấm pin, hợp đồng cho phép 12/)
  })

  test('lô cũ ghi vượt (15 trên hợp đồng 12): xoá cả lô, chỉ ghi tối đa 12 serial', () => {
    const coverage = serialCoverage(items, [lotOf(15)])
    // Giữ phần dư của lô thì tổng vẫn 15 nên backend sẽ chặn lúc ghi serial: phải xoá cả lô
    const twelve = lotConversionPlan(lotOf(15), 12, coverage, 'Tấm pin')
    assert.equal(twelve.step, 'remove')
    assert.equal(twelve.error, null)
    assert.match(twelve.note, /xoá cả lô 15 tấm pin, chỉ ghi 12 serial/)
    assert.equal(lotConversionPlan(lotOf(15), 10, coverage, 'Tấm pin').step, 'remove')
    assert.match(lotConversionPlan(lotOf(15), 15, coverage, 'Tấm pin').error, /sẽ có 15 tấm pin, hợp đồng cho phép 12/)
  })

  test('hợp đồng cũ không giới hạn: không chặn', () => {
    assert.equal(lotConversionPlan(lotOf(4), 40, serialCoverage([], [lotOf(4)]), 'Tấm pin').error, null)
  })
})

describe('lỗi của backend', () => {
  test('INSTALLATION_ASSET_QUANTITY_EXCEEDED khi ghi thêm', () => {
    const details = { 'type:PANEL': ['Authorized 100, already registered 98, requested 5.'] }
    assert.deepEqual(quantityExceededFrom(details), [{ assetType: 'PANEL', numbers: [100, 98, 5] }])
    assert.match(quantityExceededText(details, labelOf), /tấm pin: hợp đồng 100, đã ghi 98, lần này 5/)
  })

  test('INSTALLATION_ASSET_QUANTITY_EXCEEDED khi sửa (ba số: cho phép, đang ghi, sau khi sửa)', () => {
    const details = { 'type:INVERTER': ['Authorized 1, registered 1, after the correction 2.'] }
    assert.match(quantityExceededText(details, labelOf), /inverter: hợp đồng 1, đã ghi 1, lần này 2/)
  })

  test('INSTALLATION_ASSET_QUANTITY_EXCEEDED theo sản phẩm của hợp đồng (9b9a1c5), bỏ số trong tên', () => {
    const details = { 'product:p1': ['Tấm pin 450W: contracted 10, already registered 9, requested 2.'] }
    assert.deepEqual(quantityExceededFrom(details), [{ name: 'Tấm pin 450W', numbers: [10, 9, 2] }])
    assert.match(quantityExceededText(details, labelOf), /Tấm pin 450W: hợp đồng 10, đã ghi 9, lần này 2/)
  })

  test('INSTALLATION_CONTRACTED_EQUIPMENT_MISMATCH liệt kê chênh lệch', () => {
    const details = {
      differences: [
        {
          productId: 'p1',
          productType: 'SOLAR_PANEL',
          name: 'Tấm pin A',
          contractedQuantity: 10,
          installedQuantity: 9,
        },
        { productId: 'p2', productType: 'INVERTER', name: null, contractedQuantity: 0, installedQuantity: 1 },
      ],
    }
    assert.equal(contractDifferencesFrom(details).length, 2)
    const text = contractDifferencesText(details, () => 'Inverter')
    assert.match(text, /Tấm pin A hợp đồng 10, đã ghi 9/)
    assert.match(text, /Inverter không có trong hợp đồng, đã ghi 1/)
    assert.equal(contractDifferencesText({}, labelOf), null)
  })

  test('ô lỗi của thiết bị không khớp hợp đồng / danh mục', () => {
    assert.deepEqual([...assetFieldErrorsFrom({ 'assets[0].productId': ['x'], manufacturer: ['y'] })].sort(), [
      'manufacturer',
      'productId',
    ])
  })

  test('không có chi tiết thì trả null để dùng câu chung', () => {
    assert.equal(quantityExceededText(null, labelOf), null)
    assert.equal(quantityExceededText({ other: ['x'] }, labelOf), null)
  })

  test('lấy serial trùng từ câu gốc của backend', () => {
    assert.equal(duplicateSerialFrom('Serial JK000003 from JINKO is already registered.'), 'JK000003')
    assert.equal(duplicateSerialFrom('Something else'), null)
    assert.equal(duplicateSerialFrom(null), null)
  })

  test('khoá lỗi của serial-batch về đúng ô', () => {
    assert.equal(batchErrorField('serialNumbers'), 'serials')
    assert.equal(batchErrorField('serialNumbers[3]'), 'serials')
    assert.equal(batchErrorField('range.end'), 'end')
    assert.equal(batchErrorField('range.prefix'), 'prefix')
    assert.equal(batchErrorField('range'), 'range')
    assert.equal(batchErrorField('assets[0].quantity'), null)
  })
})

describe('outcomeUnknown', () => {
  test('mất kết nối và 5xx: không biết đã lưu chưa; 4xx: chắc chắn chưa lưu', () => {
    for (const status of [0, 500, 502, 503, 504]) assert.equal(outcomeUnknown(status), true, String(status))
    for (const status of [400, 403, 404, 409, 429]) assert.equal(outcomeUnknown(status), false, String(status))
  })
})

describe('alreadyRegistered', () => {
  const assets = [
    { productId: 'p1', serialNumber: 'JK-001' },
    { productId: 'p1', serialNumber: 'JK-002' },
    { productId: 'p2', serialNumber: 'JK-003' },
    { productId: 'p1', serialNumber: null },
  ]
  test('mọi serial đã có ở đúng sản phẩm: lần trước đã lưu', () => {
    assert.equal(alreadyRegistered(['JK-001', 'JK-002'], 'p1', assets), true)
  })
  test('thiếu một serial, khác sản phẩm hoặc danh sách rỗng: chưa lưu', () => {
    assert.equal(alreadyRegistered(['JK-001', 'JK-009'], 'p1', assets), false)
    assert.equal(alreadyRegistered(['JK-003'], 'p1', assets), false)
    assert.equal(alreadyRegistered([], 'p1', assets), false)
  })
})
