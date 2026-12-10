// Luật tra cứu thiết bị cho nhân viên (src/features/equipment-lookup/equipmentLookupRules.ts), bám EquipmentLookupHandlers,
// EquipmentFilter.IsEmpty và PageRequest của backend 0ff75df. Chạy: npm test
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  EQUIPMENT_ASSET_TYPES,
  buildEquipmentParams,
  equipmentLookupErrorText,
  equipmentStatusLabel,
  normalizePaging,
} from '../src/features/equipment-lookup/equipmentLookupRules.ts'

const base = { scope: {}, serial: '', assetType: '', page: 1 }

describe('buildEquipmentParams', () => {
  test('cần ít nhất một tiêu chí chính', () => {
    const r = buildEquipmentParams(base)
    assert.equal(r.params, null)
    assert.equal(r.error?.field, 'filter')
  })

  test('loại thiết bị một mình không đủ', () => {
    const r = buildEquipmentParams({ ...base, assetType: 'PANEL' })
    assert.equal(r.error?.field, 'filter')
  })

  test('serial 1–2 ký tự bị chặn, 3 ký tự được', () => {
    assert.equal(buildEquipmentParams({ ...base, serial: 'ab' }).error?.field, 'serial')
    assert.equal(buildEquipmentParams({ ...base, serial: '  ab  ' }).error?.field, 'serial')
    const ok = buildEquipmentParams({ ...base, serial: ' abc ' })
    assert.deepEqual(ok.params, { serial: 'abc', page: 1, pageSize: 20 })
  })

  test('serial chỉ khoảng trắng coi như trống, có công trình thì vẫn tra được', () => {
    const r = buildEquipmentParams({ ...base, serial: '   ', scope: { projectId: 'p1' } })
    assert.deepEqual(r.params, { projectId: 'p1', page: 1, pageSize: 20 })
  })

  test('serial dài quá 100 ký tự được cắt như backend', () => {
    const r = buildEquipmentParams({ ...base, serial: 'X'.repeat(150) })
    assert.equal(r.params?.serial?.length, 100)
  })

  test('phạm vi theo ngữ cảnh và loại thiết bị đi kèm', () => {
    const r = buildEquipmentParams({
      ...base,
      scope: { contractId: 'c1', projectId: null, requestId: '' },
      assetType: 'inverter',
      page: 3,
    })
    assert.deepEqual(r.params, { contractId: 'c1', assetType: 'INVERTER', page: 3, pageSize: 20 })
  })

  test('loại thiết bị ngoài danh sách bị chặn', () => {
    const r = buildEquipmentParams({ ...base, scope: { projectId: 'p1' }, assetType: 'CABLE' })
    assert.equal(r.error?.field, 'assetType')
  })

  test('đủ năm loại của backend', () => {
    assert.deepEqual([...EQUIPMENT_ASSET_TYPES], ['PANEL', 'INVERTER', 'BATTERY', 'METER', 'OTHER'])
  })
})

describe('normalizePaging', () => {
  test('mặc định 20, tối đa 100, trang từ 1 tới 10 000', () => {
    assert.deepEqual(normalizePaging(1), { page: 1, pageSize: 20 })
    assert.deepEqual(normalizePaging(0, 500), { page: 1, pageSize: 100 })
    assert.deepEqual(normalizePaging(20000, 0), { page: 10000, pageSize: 1 })
    assert.deepEqual(normalizePaging(Number.NaN, Number.NaN), { page: 1, pageSize: 20 })
    assert.deepEqual(normalizePaging(2.7, 10.9), { page: 2, pageSize: 10 })
  })
})

describe('lỗi backend và nhãn', () => {
  test('lỗi theo khoá trường', () => {
    assert.match(equipmentLookupErrorText({ serial: ['x'] }), /ít nhất 3 ký tự/)
    assert.match(equipmentLookupErrorText({ assetType: ['x'] }), /Loại thiết bị/)
    assert.match(equipmentLookupErrorText({ filter: ['x'] }), /tiêu chí/)
    assert.match(equipmentLookupErrorText({ pageSize: ['x'] }), /Trang/)
    assert.equal(equipmentLookupErrorText({}), null)
  })

  test('trạng thái chưa biết giữ mã gốc', () => {
    assert.equal(equipmentStatusLabel('ACTIVE'), 'Đang dùng')
    assert.equal(equipmentStatusLabel('REPLACED'), 'Đã thay thế')
    assert.equal(equipmentStatusLabel('SOMETHING_NEW'), 'SOMETHING_NEW')
  })
})
