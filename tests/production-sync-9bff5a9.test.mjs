// Đồng bộ backend 9bff5a9 (mua thiết bị thay thế tại công trình): báo giá kinh doanh chỉ công và vận chuyển, vật tư kỹ thuật viên chọn
// từ danh mục (bỏ thiết bị nguyên chiếc), hạng mục thay thiết bị mới khách tự trả không vào báo giá, dòng cũ không gửi lại được,
// thông báo REPLACEMENT_PURCHASE_OPENED, câu lỗi mới. Chạy: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CUSTOM_COMPONENT_KINDS,
  canQuoteRepair,
  catalogComponentKind,
  customComponentError,
  isHistoricalOnlyComponent,
  isReplacementSale,
  isWholeDeviceType,
  quotableItems,
  readiness,
  repairCatalogProducts,
  repairMethodsOf,
  repairQuoteServerError,
  replacementSaleItems,
} from '../src/features/after-sales/technicianVisitRules.ts'
import { messageForCode } from '../src/services/api/errors.ts'
import { familiesFor } from '../src/services/realtime/routing.ts'
import { parseEnvelope } from '../src/services/realtime/contract.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const item = (itemId, coverage, status = 'OPEN', payableRemedies = null) => ({
  itemId,
  coverage,
  status,
  payableRemedies,
})

test('hạng mục thay thiết bị mới khách tự trả: theo cách sửa, hoặc bảo hành một phần để lại tiền thiết bị', () => {
  assert.equal(isReplacementSale(item('a', 'CHARGEABLE'), 'REPLACEMENT'), true)
  assert.equal(isReplacementSale(item('a', 'DISASTER_PROTECTION'), 'REPLACEMENT'), true)
  assert.equal(isReplacementSale(item('a', 'CHARGEABLE'), 'ON_SITE'), false)
  // Không đọc được cách sửa (kinh doanh): chỉ nhận ra bảo hành một phần
  assert.equal(isReplacementSale(item('a', 'CHARGEABLE')), false)
  assert.equal(isReplacementSale(item('a', 'MANUFACTURER_WARRANTY', 'OPEN', ['REPLACEMENT'])), true)
  // Bảo hành đổi thiết bị miễn phí, khách chỉ trả công: vẫn báo giá
  assert.equal(isReplacementSale(item('a', 'MANUFACTURER_WARRANTY', 'OPEN', ['LABOR']), 'REPLACEMENT'), false)
})

test('báo giá bỏ hạng mục mua thiết bị đang mở, giữ hạng mục sửa thường và bản đã báo giá từ trước', () => {
  const items = [
    item('repair', 'CHARGEABLE'),
    item('device', 'CHARGEABLE'),
    item('old', 'CHARGEABLE', 'QUOTED'),
    item('partial', 'MANUFACTURER_WARRANTY', 'OPEN', ['REPLACEMENT']),
  ]
  const methods = repairMethodsOf([
    { itemId: 'device', repairMethod: 'REPLACEMENT' },
    { itemId: 'old', repairMethod: 'REPLACEMENT' },
    { itemId: 'repair', repairMethod: 'ON_SITE' },
  ])
  assert.deepEqual(
    quotableItems(items, methods).map((i) => i.itemId),
    ['repair', 'old'],
  )
  assert.deepEqual(
    replacementSaleItems(items, methods).map((i) => i.itemId),
    ['device', 'partial'],
  )
})

test('chỉ còn hạng mục mua thiết bị: không chờ báo giá, kỹ thuật viên mời khách mua (READY_FOR_WORK)', () => {
  const items = [item('device', 'CHARGEABLE')]
  const methods = { device: 'REPLACEMENT' }
  assert.deepEqual(readiness(items, methods), { state: 'purchase', count: 1 })
  assert.equal(readiness(items).state, 'quotation')
  const visit = { requestKind: 'FAULT', status: 'IN_PROGRESS', items }
  assert.equal(canQuoteRepair(visit, methods), false)
  assert.equal(canQuoteRepair(visit), true)
})

test('dòng tự nhập chỉ là nhân công hoặc vận chuyển', () => {
  assert.deepEqual([...CUSTOM_COMPONENT_KINDS], ['LABOR', 'TRANSPORT'])
  const row = { key: 'k', name: 'Dây cáp', kind: 'PARTS', quantity: '1', unitPrice: '100000' }
  assert.match(customComponentError(row), /nhân công hoặc vận chuyển/)
  assert.equal(customComponentError({ ...row, kind: 'LABOR' }), null)
})

test('thiết bị nguyên chiếc theo mã loại sản phẩm, không theo tên', () => {
  for (const type of ['SOLAR_PANEL', 'INVERTER', 'BATTERY', 'METER', ' inverter '])
    assert.equal(isWholeDeviceType(type), true)
  assert.equal(isWholeDeviceType('CABLE'), false)
  assert.equal(isWholeDeviceType(null), false)
  const products = [
    { id: '1', name: 'Inverter dự phòng', productType: 'CABLE' },
    { id: '2', name: 'Cáp DC', productType: 'INVERTER' },
    { id: '3', name: 'Đồng hồ', productType: 'METER' },
    { id: '4', name: 'Công sửa', productType: 'INSTALLATION_LABOR' },
  ]
  assert.deepEqual(
    repairCatalogProducts(products).map((p) => p.id),
    ['1', '4'],
  )
  assert.equal(catalogComponentKind('TRANSPORT'), 'TRANSPORT')
  assert.equal(catalogComponentKind('OTHER_SERVICE'), 'LABOR')
  assert.equal(catalogComponentKind('BREAKER'), 'PARTS')
})

test('dòng của bản cũ không gửi lại: vật tư tự nhập và thiết bị nguyên chiếc', () => {
  assert.equal(isHistoricalOnlyComponent({ source: 'CUSTOM', kind: 'PARTS', productType: null }), true)
  assert.equal(isHistoricalOnlyComponent({ source: 'CUSTOM', kind: 'LABOR', productType: null }), false)
  assert.equal(isHistoricalOnlyComponent({ source: 'CATALOG', kind: 'PARTS', productType: 'INVERTER' }), true)
  assert.equal(isHistoricalOnlyComponent({ kind: 'PARTS', productType: 'CONNECTOR' }), false)
})

test('lỗi 400 customComponents và các mã 409 mới có câu tiếng Việt', () => {
  assert.match(
    repairQuoteServerError({ code: 'AFTER_SALES_VALIDATION_FAILED', fieldErrors: { customComponents: 'x' } }),
    /chọn từ danh mục/,
  )
  assert.equal(repairQuoteServerError({ code: 'AFTER_SALES_INVALID_STATE', fieldErrors: {} }), null)
  for (const code of [
    'AFTER_SALES_PARTS_REQUIRE_CATALOG_PRICING',
    'AFTER_SALES_REPLACEMENT_REQUIRES_PURCHASE',
    'AFTER_SALES_DISASTER_REPLACEMENT_EXCLUDED',
  ])
    assert.ok(messageForCode(code), code)
})

test('REPLACEMENT_PURCHASE_OPENED tải lại yêu cầu, lịch khảo sát và thiết bị của khách', () => {
  const envelope = parseEnvelope({
    version: 1,
    eventId: '11111111-1111-4111-8111-111111111111',
    eventType: 'NotificationCreated',
    source: 'IN_APP',
    notificationType: 'REPLACEMENT_PURCHASE_OPENED',
    resourceType: 'Notification',
    resourceId: '11111111-1111-4111-8111-111111111111',
    occurredAt: '2026-12-18T06:45:00+00:00',
  })
  const families = familiesFor('customer', envelope)
  for (const family of ['customer.bookings', 'customer.dispatch', 'customer.serviceRequests'])
    assert.ok(families.includes(family), family)
  assert.match(read('src/services/realtime/queryFamilies.ts'), /'customer\.serviceRequests': \[[^\]]*'warranty'\]/)
  assert.match(read('src/common/afterSales.ts'), /REPLACEMENT_PURCHASE_OPENED:/)
  assert.match(read('src/common/afterSales.ts'), /REPLACEMENT_PURCHASE: 'Không sửa/)
})

test('báo giá kinh doanh gửi vật tư 0, không có ô vật tư', () => {
  const form = read('src/features/after-sales/QuotationForm.tsx')
  assert.match(form, /partsAmount: 0,/)
  assert.doesNotMatch(form, /Vật tư \(VND\)/)
  assert.doesNotMatch(form, /unitPrice && charges/)
})

test('hộp báo giá kỹ thuật viên: dòng tự nhập mặc định nhân công, vật tư chọn từ danh mục đã lọc', () => {
  const dialog = read('src/features/after-sales/RepairQuotationDialog.tsx')
  assert.doesNotMatch(dialog, /kind: 'PARTS'/)
  assert.match(dialog, /repairCatalogProducts\(/)
  assert.match(dialog, /isHistoricalOnlyComponent/)
})

test('quản lý không chọn được gói thiên tai cho hạng mục thay thiết bị', () => {
  const form = read('src/features/after-sales/ManagerDecisionForms.tsx')
  assert.match(form, /coverage === 'DISASTER_PROTECTION' && repairMethod === 'REPLACEMENT'/)
})
