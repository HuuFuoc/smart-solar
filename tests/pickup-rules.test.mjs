// Thiết bị mang đi sửa / bảo hành của hãng (backend 0ff75df, PR #27). Mỗi luật: đường chính, kiểm đầu vào, trường hợp sai /
// ngoại lệ
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { ENDPOINTS } from '../src/services/api/endpoints.ts'
import { messageForCode } from '../src/services/api/errors.ts'
import {
  canApproveReplacement,
  canRecordOutcome,
  canTrack,
  expectedReturnSerial,
  failedBody,
  failedError,
  hasEquipmentAway,
  identifiableLots,
  managerPickupTodo,
  manufacturerWarrantyEnd,
  offSiteAssetIds,
  offSiteItemIds,
  onSite,
  pickupAwaitingCustomer,
  pickupBody,
  pickupCandidates,
  pickupErrors,
  pickupItemState,
  receivedBackError,
  replacementBody,
  replacementErrors,
  returnableItems,
  returnBody,
  serialPhotosError,
  trackingError,
} from '../src/features/after-sales/pickupRules.ts'

const PHOTO = { name: 'a.jpg' }

const asset = (id, extra = {}) => ({
  assetId: id,
  assetType: 'INVERTER',
  manufacturer: 'Sungrow',
  model: 'SG10',
  serialNumber: `SN-${id}`,
  status: 'ACTIVE',
  ...extra,
})

const item = (id, extra = {}) => ({
  itemId: id,
  assetId: null,
  status: 'AUTHORIZED',
  diagnosis: 'Không lên nguồn',
  ...extra,
})

const pickupItem = (id, extra = {}) => ({
  pickupItemId: id,
  serviceItemId: `item-${id}`,
  assetId: `asset-${id}`,
  manufacturer: 'Sungrow',
  model: 'SG10',
  originalSerialNumber: `SN-${id}`,
  coverage: 'INSTALLATION_WARRANTY',
  status: 'UNDER_REPAIR',
  repairOutcome: null,
  replacement: null,
  replacementBlocker: null,
  label: null,
  ...extra,
})

const receipt = (id, items, extra = {}) => ({
  receiptId: id,
  receiptNumber: `EP-20261209-${id}`,
  visitId: 'visit-1',
  status: 'CONFIRMED',
  pickedUpAt: '2026-12-09T02:00:00Z',
  revision: 1,
  items,
  ...extra,
})

const repairVisit = (extra = {}) => ({
  purpose: 'REPAIR',
  status: 'IN_PROGRESS',
  assignmentStatus: 'ACCEPTED',
  items: [],
  assets: [],
  ...extra,
})

describe('thiết bị đang ở nơi sửa', () => {
  test('chỉ đếm thiết bị chưa lắp lại của phiếu còn hiệu lực', () => {
    const receipts = [
      receipt('A', [pickupItem('1'), pickupItem('2', { status: 'RETURNED' })]),
      receipt('B', [pickupItem('3')], { status: 'CANCELLED' }),
    ]
    assert.deepEqual([...offSiteItemIds(receipts)], ['item-1'])
    assert.deepEqual([...offSiteAssetIds(receipts)], ['asset-1'])
    assert.equal(hasEquipmentAway({ equipmentPickups: receipts }), true)
  })

  test('đã lắp lại hết, hoặc chưa có phiếu: không còn thiết bị đi sửa', () => {
    assert.equal(
      hasEquipmentAway({ equipmentPickups: [receipt('A', [pickupItem('1', { status: 'REPLACED' })])] }),
      false,
    )
    assert.equal(hasEquipmentAway({ equipmentPickups: null }), false)
  })

  test('phiếu chờ khách xác nhận chặn báo cáo của đúng buổi đó', () => {
    const receipts = [receipt('A', [pickupItem('1')], { status: 'PENDING_ACKNOWLEDGEMENT' })]
    assert.equal(pickupAwaitingCustomer(receipts, 'visit-1'), true)
    assert.equal(pickupAwaitingCustomer(receipts, 'visit-2'), false)
  })

  test('tình trạng thiết bị cùng câu cho mọi vai trò', () => {
    const pending = receipt('A', [], { status: 'PENDING_ACKNOWLEDGEMENT' })
    assert.equal(pickupItemState(pickupItem('1'), pending).label, 'Chờ khách xác nhận giao')
    assert.equal(pickupItemState(pickupItem('1', { repairOutcome: 'REPAIRED' }), receipt('A', [])).tone, 'info')
    assert.equal(pickupItemState(pickupItem('1', { status: 'RETURNED' }), receipt('A', [])).label, 'Đã lắp lại')
    assert.equal(pickupItemState(pickupItem('1'), { status: 'CANCELLED' }).label, 'Không mang đi')
  })
})

describe('kỹ thuật viên lập phiếu nhận', () => {
  test('chỉ trong buổi sửa đã bắt đầu', () => {
    const v = repairVisit({ items: [item('i1')], assets: [asset('a1')] })
    assert.equal(pickupCandidates(v, []).length, 1)
    assert.deepEqual(pickupCandidates({ ...v, purpose: 'INSPECTION' }, []), [])
    assert.deepEqual(pickupCandidates({ ...v, status: 'SCHEDULED' }, []), [])
    assert.deepEqual(pickupCandidates({ ...v, assignmentStatus: 'PENDING' }, []), [])
  })

  test('thiết bị theo hạng mục: gắn thiết bị có serial, gắn lô, không gắn', () => {
    const lot = asset('lot', { serialNumber: null })
    const panel = asset('p1', { assetType: 'PV_MODULE', manufacturer: 'Jinko', model: 'Tiger' })
    const v = repairVisit({
      items: [item('one', { assetId: 'a1' }), item('lot', { assetId: 'lot' }), item('any')],
      assets: [asset('a1'), asset('a2'), lot, panel],
    })
    const [one, fromLot, any] = pickupCandidates(v, [])
    assert.deepEqual(
      one.devices.map((d) => d.assetId),
      ['a1'],
    )
    assert.deepEqual(
      fromLot.devices.map((d) => d.assetId),
      ['a1', 'a2'],
    )
    assert.deepEqual(
      any.devices.map((d) => d.assetId),
      ['a1', 'a2', 'p1'],
    )
  })

  test('hạng mục chưa được phép làm, hoặc thiết bị đã đi sửa thì không chọn lại', () => {
    const v = repairVisit({
      items: [item('i1', { status: 'OPEN' }), item('item-1'), item('i3')],
      assets: [asset('asset-1'), asset('a2')],
    })
    const away = [receipt('A', [pickupItem('1')])]
    const candidates = pickupCandidates(v, away)
    assert.deepEqual(
      candidates.map((c) => c.item.itemId),
      ['i3'],
    )
    assert.deepEqual(
      candidates[0].devices.map((d) => d.assetId),
      ['a2'],
    )
  })

  const device = (extra = {}) => ({
    itemId: 'i1',
    assetId: 'a1',
    physicalCondition: 'Vỏ trầy nhẹ',
    reportedFault: 'Không lên nguồn',
    devicePhoto: PHOTO,
    labelPhoto: PHOTO,
    ...extra,
  })
  const draft = (extra = {}) => ({
    destinationType: 'MANUFACTURER',
    destinationName: 'Sungrow Việt Nam',
    expectedReturnDate: '2026-12-20',
    notes: '',
    acknowledged: true,
    devices: [device()],
    ...extra,
  })

  test('phiếu đủ thông tin thì gửi đúng thân lệnh', () => {
    assert.deepEqual(pickupErrors(draft()), {})
    const body = pickupBody(draft(), [['f1', 'f2']], (d) => `${d}T10:00:00Z`)
    assert.equal(body.expectedReturnAt, '2026-12-20T10:00:00Z')
    assert.equal(body.notes, null)
    assert.equal(body.technicianAcknowledged, true)
    assert.deepEqual(body.items[0], {
      assetId: 'a1',
      serviceItemId: 'i1',
      physicalCondition: 'Vỏ trầy nhẹ',
      reportedFault: 'Không lên nguồn',
      equipmentPhotoFileId: 'f1',
      serialLabelPhotoFileId: 'f2',
    })
    assert.equal(pickupBody(draft({ expectedReturnDate: '' }), [['f1', 'f2']], String).expectedReturnAt, null)
  })

  test('thiếu nơi gửi, ảnh, xác nhận nhận thiết bị, hoặc chọn trùng thiết bị thì chặn', () => {
    const errors = pickupErrors(
      draft({
        destinationType: 'OTHER',
        destinationName: ' ',
        acknowledged: false,
        devices: [device({ labelPhoto: null })],
      }),
    )
    assert.ok(errors.destinationType)
    assert.ok(errors.destinationName)
    assert.ok(errors.acknowledged)
    assert.match(errors.device[0], /ảnh/)
    assert.ok(pickupErrors(draft({ devices: [] })).devices)
    assert.match(pickupErrors(draft({ devices: [device(), device({ itemId: 'i2' })] })).devices, /hai lần/)
    assert.ok(pickupErrors(draft({ devices: [device({ physicalCondition: 'x'.repeat(501) })] })).device[0])
  })

  test('thiếu id ảnh của một thiết bị thì không gửi thân lệnh hỏng', () => {
    assert.throws(() => pickupBody(draft(), [], String))
  })
})

describe('kỹ thuật viên lắp lại, tách khỏi lô', () => {
  const visit = repairVisit()

  test('chỉ thiết bị đã sửa xong hoặc có thiết bị thay thế mới lắp lại được', () => {
    const receipts = [
      receipt('A', [
        pickupItem('1', { repairOutcome: 'REPAIRED' }),
        pickupItem('2'),
        pickupItem('3', { repairOutcome: 'NOT_REPAIRED' }),
        pickupItem('4', { repairOutcome: 'REPLACED_BY_MANUFACTURER', replacement: { serialNumber: 'NEW-4' } }),
      ]),
      receipt('B', [pickupItem('5', { repairOutcome: 'REPAIRED' })], { status: 'PENDING_ACKNOWLEDGEMENT' }),
    ]
    assert.deepEqual(
      returnableItems(visit, receipts).map((x) => x.item.pickupItemId),
      ['1', '4'],
    )
    assert.deepEqual(returnableItems({ ...visit, purpose: 'INSPECTION' }, receipts), [])
  })

  test('serial phải khớp: serial cũ, hoặc serial thiết bị thay thế đã duyệt', () => {
    assert.equal(expectedReturnSerial(pickupItem('1', { repairOutcome: 'REPAIRED' })), 'SN-1')
    assert.equal(
      expectedReturnSerial(
        pickupItem('1', { repairOutcome: 'REPLACED_BY_MANUFACTURER', replacement: { serialNumber: 'NEW' } }),
      ),
      'NEW',
    )
  })

  test('serial và 2 ảnh bắt buộc, gửi serial đã bỏ khoảng trắng', () => {
    const ok = { serial: ' SN-1 ', devicePhoto: PHOTO, labelPhoto: PHOTO, note: '' }
    assert.equal(serialPhotosError(ok), null)
    assert.deepEqual(returnBody(ok, ['f1', 'f2']), {
      returnedSerialNumber: 'SN-1',
      returnPhotoFileId: 'f1',
      serialLabelPhotoFileId: 'f2',
      note: null,
    })
    assert.ok(serialPhotosError({ ...ok, serial: '  ' }))
    assert.ok(serialPhotosError({ ...ok, devicePhoto: null }))
    assert.ok(serialPhotosError({ ...ok, serial: 'x'.repeat(101) }))
  })

  test('tách khỏi lô: mọi loại buổi đã bắt đầu, chỉ lô còn dùng', () => {
    assert.equal(onSite({ purpose: 'INSPECTION', status: 'IN_PROGRESS', assignmentStatus: 'ACCEPTED' }), true)
    assert.equal(onSite({ purpose: 'REPAIR', status: 'SCHEDULED', assignmentStatus: 'ACCEPTED' }), false)
    const lots = identifiableLots([
      asset('a1'),
      asset('lot', { serialNumber: null }),
      asset('old', { serialNumber: null, status: 'REPLACED' }),
    ])
    assert.deepEqual(
      lots.map((a) => a.assetId),
      ['lot'],
    )
  })
})

describe('quản lý theo dõi, ghi kết quả, duyệt thiết bị thay thế', () => {
  test('ghi kết quả một lần, khi khách đã xác nhận giao', () => {
    const r = receipt('A', [])
    assert.equal(canRecordOutcome(r, pickupItem('1')), true)
    assert.equal(canRecordOutcome(r, pickupItem('1', { repairOutcome: 'REPAIRED' })), false)
    assert.equal(canRecordOutcome({ ...r, status: 'PENDING_ACKNOWLEDGEMENT' }, pickupItem('1')), false)
    assert.equal(canTrack(receipt('A', [pickupItem('1')])), true)
    assert.equal(canTrack(receipt('A', [pickupItem('1', { status: 'RETURNED' })])), false)
  })

  test('thiết bị thay thế chỉ cho hạng mục bảo hành, kể cả sau khi ghi không sửa được', () => {
    const r = receipt('A', [])
    assert.equal(canApproveReplacement(r, pickupItem('1')), true)
    assert.equal(canApproveReplacement(r, pickupItem('1', { repairOutcome: 'NOT_REPAIRED' })), true)
    assert.equal(canApproveReplacement(r, pickupItem('1', { coverage: 'MANUFACTURER_WARRANTY' })), true)
    assert.equal(canApproveReplacement(r, pickupItem('1', { coverage: 'CHARGEABLE' })), false)
    assert.equal(canApproveReplacement(r, pickupItem('1', { repairOutcome: 'REPAIRED' })), false)
    assert.equal(canApproveReplacement(r, pickupItem('1', { replacement: { serialNumber: 'X' } })), false)
  })

  test('ngày nhận về và ngày dự kiến trả nằm sau ngày mang đi', () => {
    const picked = '2026-12-09T02:00:00Z'
    const now = Date.parse('2026-12-12T00:00:00Z')
    assert.equal(receivedBackError(null, picked, now), null)
    assert.equal(receivedBackError('2026-12-10T10:00:00Z', picked, now), null)
    assert.match(receivedBackError('2026-12-13T10:00:00Z', picked, now), /chưa tới/)
    assert.match(receivedBackError('2026-12-08T10:00:00Z', picked, now), /trước ngày mang đi/)
    assert.equal(trackingError('RMA-1', '2026-12-20T10:00:00Z', picked), null)
    assert.ok(trackingError('RMA-1', '2026-12-09T01:00:00Z', picked))
    assert.ok(trackingError('x'.repeat(101), null, picked))
  })

  test('không sửa được: cần giấy xác nhận và nơi giữ thiết bị cũ', () => {
    const ok = { note: ' ', disposition: ' Hãng giữ ', evidence: PHOTO }
    assert.equal(failedError(ok), null)
    assert.deepEqual(failedBody(ok, 'f9'), {
      repairOutcome: 'NOT_REPAIRED',
      note: null,
      evidenceFileId: 'f9',
      originalDisposition: 'Hãng giữ',
    })
    assert.ok(failedError({ ...ok, evidence: null }))
    assert.ok(failedError({ ...ok, disposition: '' }))
  })

  test('thiết bị thay thế: đủ ô, không trùng serial thiết bị cũ cùng hãng', () => {
    const ok = {
      manufacturer: 'Sungrow',
      model: 'SG10',
      serialNumber: 'NEW-1',
      specifications: '10 kW',
      reason: 'Hãng đổi mới',
      evidence: PHOTO,
    }
    const original = { manufacturer: 'Sungrow', originalSerialNumber: 'SN-1' }
    assert.deepEqual(replacementErrors(ok, original), {})
    assert.equal(replacementBody(ok, 'f9').evidenceFileId, 'f9')
    assert.match(replacementErrors({ ...ok, serialNumber: 'sn-1' }, original).serialNumber, /Trùng serial/)
    // Lý do không bắt buộc (9b9a1c5)
    assert.deepEqual(
      Object.keys(replacementErrors({ ...ok, model: '', reason: '', evidence: null }, original)).sort(),
      ['evidence', 'model'],
    )
  })

  test('đổi mới miễn phí (9b9a1c5): không gõ hãng / model, không gửi sản phẩm, backend lấy sản phẩm gốc', () => {
    const free = {
      free: true,
      manufacturer: '',
      model: '',
      serialNumber: 'NEW-2',
      specifications: '5 kW',
      reason: '',
      evidence: PHOTO,
      productId: 'p9',
    }
    const original = { manufacturer: 'Sungrow', originalSerialNumber: 'SN-1' }
    assert.deepEqual(replacementErrors(free, original), {})
    const body = replacementBody(free, 'f1')
    assert.equal(body.manufacturer, null)
    assert.equal(body.model, null)
    assert.equal(body.reason, null)
    assert.equal('productId' in body, false)
    assert.match(replacementErrors({ ...free, serialNumber: 'sn-1' }, original).serialNumber, /Trùng serial/)
  })

  test('việc cần làm trước: thay thế bị chặn, rồi ghi kết quả, rồi chờ khách', () => {
    const blocked = receipt('A', [pickupItem('1', { replacementBlocker: 'AWAITING_REPLACEMENT_DEVICE' })])
    const away = receipt('B', [pickupItem('2')])
    const pending = receipt('C', [pickupItem('3')], { status: 'PENDING_ACKNOWLEDGEMENT' })
    assert.equal(managerPickupTodo([pending, away, blocked]), 'replacement')
    assert.equal(managerPickupTodo([pending, away]), 'outcome')
    assert.equal(managerPickupTodo([pending]), 'acknowledge')
    assert.equal(managerPickupTodo([{ ...blocked, status: 'CANCELLED' }]), null)
    assert.equal(managerPickupTodo([receipt('D', [pickupItem('4', { repairOutcome: 'REPAIRED' })])]), null)
  })
})

describe('bảo hành của hãng', () => {
  const equipment = [
    { assetId: 'a1', warrantySource: 'CATALOG_PRODUCT', warrantyEndsAt: '2036-12-01T00:00:00Z' },
    { assetId: 'a2', warrantySource: 'LEGACY_UNVERIFIED', warrantyEndsAt: '2036-12-01T00:00:00Z' },
    { assetId: 'a3', warrantySource: 'CATALOG_PRODUCT', warrantyEndsAt: null },
  ]
  test('chọn được khi thiết bị có hạn theo danh mục và còn hạn lúc báo lỗi', () => {
    assert.equal(manufacturerWarrantyEnd({ assetId: 'a1' }, equipment, '2026-12-09T00:00:00Z'), '2036-12-01T00:00:00Z')
  })
  test('hạn chưa xác nhận, không có hạn, hết hạn lúc báo, hoặc hạng mục không gắn thiết bị thì không chọn được', () => {
    assert.equal(manufacturerWarrantyEnd({ assetId: 'a2' }, equipment, '2026-12-09T00:00:00Z'), null)
    assert.equal(manufacturerWarrantyEnd({ assetId: 'a3' }, equipment, '2026-12-09T00:00:00Z'), null)
    assert.equal(manufacturerWarrantyEnd({ assetId: 'a1' }, equipment, '2036-12-01T00:00:00Z'), null)
    assert.equal(manufacturerWarrantyEnd({ assetId: null }, equipment, '2026-12-09T00:00:00Z'), null)
  })
})

describe('đường dẫn và câu lỗi', () => {
  test('đường dẫn theo backend', () => {
    assert.equal(
      ENDPOINTS.technicianAfterSales.pickupReceipts('v1'),
      '/technicians/me/after-sales/visits/v1/pickup-receipts',
    )
    assert.equal(ENDPOINTS.managerAfterSales.pickupOutcome('p1'), '/manager/after-sales/pickup-items/p1/outcome')
    assert.equal(ENDPOINTS.staffEquipment.list, '/staff/equipment')
  })
  test('lỗi của phiếu nhận có câu tiếng Việt', () => {
    for (const code of [
      'AFTER_SALES_SERIAL_MISMATCH',
      'AFTER_SALES_PICKUP_ACKNOWLEDGEMENT_REQUIRED',
      'AFTER_SALES_EQUIPMENT_OFF_SITE',
      'AFTER_SALES_EQUIPMENT_ALREADY_OFF_SITE',
      'AFTER_SALES_REPLACEMENT_FUNDING_UNRESOLVED',
      'AFTER_SALES_LOT_IDENTIFICATION_INVALID',
    ])
      assert.ok(messageForCode(code), code)
  })
})
