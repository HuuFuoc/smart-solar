// Báo cáo công việc: hạng mục thay thiết bị phải có thiết bị thay thế (backend dc7dc5a, 2.8). Chạy: npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import {
  isReplacementItem,
  replacementDeviceRequiredItems,
  replacementDeviceRequiredText,
  replacementsMissing,
} from '../src/features/after-sales/technicianVisitRules.ts'
import { repairedOffSiteItemIds } from '../src/features/after-sales/pickupRules.ts'

const asset = (over = {}) => ({
  assetId: 'a1',
  status: 'ACTIVE',
  quantity: 1,
  replacesAssetId: null,
  manufacturer: 'JA',
  model: 'M1',
  serialNumber: 'BD003',
  ...over,
})
const item = (over = {}) => ({
  itemId: 'i1',
  assetId: 'a1',
  repairMethod: 'REPLACEMENT',
  repairMethodApproved: true,
  status: 'AUTHORIZED',
  diagnosisState: 'CLASSIFIED',
  ...over,
})

describe('Thiếu thiết bị thay thế trước khi gửi', () => {
  test('báo xong hạng mục thay thiết bị mà chưa có thiết bị mới thì chặn', () => {
    assert.equal(replacementsMissing(['i1'], [item()], [], [asset()]).length, 1)
  })
  test('chưa đánh dấu xong thì không chặn: hạng mục giữ chờ buổi sau', () => {
    assert.equal(replacementsMissing([], [item()], [], [asset()]).length, 0)
  })
  test('đã có dòng thay thế, hoặc thiết bị mới chờ nghiệm thu từ báo cáo trước, thì không chặn', () => {
    assert.equal(replacementsMissing(['i1'], [item()], [{ replacedAssetId: 'a1' }], [asset()]).length, 0)
    const pending = asset({ assetId: 'n1', status: 'PENDING_ACCEPTANCE', replacesAssetId: 'a1' })
    assert.equal(replacementsMissing(['i1'], [item()], [], [asset(), pending]).length, 0)
  })
  test('thiết bị mang đi sửa được và đã lắp lại thì không cần thiết bị mới', () => {
    assert.equal(replacementsMissing(['i1'], [item()], [], [asset()], new Set(['i1'])).length, 0)
    const receipts = [
      {
        items: [
          { serviceItemId: 'i1', status: 'RETURNED', repairOutcome: 'REPAIRED', reinstalledAt: '2026-12-21T01:00:00Z' },
          { serviceItemId: 'i2', status: 'RETURNED', repairOutcome: 'NOT_REPAIRED', reinstalledAt: null },
          { serviceItemId: 'i3', status: 'RETURNED', repairOutcome: 'REPAIRED', reinstalledAt: null },
        ],
      },
    ]
    assert.deepEqual([...repairedOffSiteItemIds(receipts)], ['i1'])
  })
  test('hạng mục cũ chưa có chẩn đoán giữ luật cũ, không chặn', () => {
    assert.equal(replacementsMissing(['i1'], [item({ diagnosisState: null })], [], [asset()]).length, 0)
    assert.equal(isReplacementItem(item({ diagnosisState: null })), false)
    assert.equal(isReplacementItem(item()), true)
    assert.equal(isReplacementItem(item({ repairMethod: 'ON_SITE' })), false)
  })
})

describe('409 AFTER_SALES_REPLACEMENT_DEVICE_REQUIRED', () => {
  test('đọc details.items, dữ liệu lạ thì bỏ qua', () => {
    assert.deepEqual(
      replacementDeviceRequiredItems({
        items: [{ itemId: 'i1', assetId: 'a1', serialNumber: 'BD003' }, { itemId: 'i2', assetId: 'a2' }, 'x'],
      }),
      [
        { itemId: 'i1', assetId: 'a1', serialNumber: 'BD003' },
        { itemId: 'i2', assetId: 'a2', serialNumber: null },
      ],
    )
    assert.deepEqual(replacementDeviceRequiredItems(null), [])
    assert.deepEqual(replacementDeviceRequiredItems({ items: 'x' }), [])
  })
  test('câu báo nêu serial, cách sửa và chưa có gì được ghi', () => {
    const text = replacementDeviceRequiredText([{ serialNumber: 'BD003' }])
    assert.match(text, /BD003/)
    assert.match(text, /bỏ đánh dấu Đã làm xong/)
    assert.match(text, /Chưa có gì được ghi/)
  })
  test('form giữ bản nháp khi lỗi và đánh dấu hạng mục thiếu thiết bị', () => {
    const src = readFileSync(new URL('../src/features/after-sales/VisitReportForms.tsx', import.meta.url), 'utf8')
    assert.match(src, /e\.code === 'AFTER_SALES_REPLACEMENT_DEVICE_REQUIRED'/)
    assert.match(src, /setNeedsDevice\(new Set\(missing\.map\(\(m\) => m\.itemId\)\)\)/)
    assert.match(src, /formatError=\{formatSubmitError\}/)
    assert.doesNotMatch(src, /REPLACEMENT_LEAVE_WARNING|leavesReplacementSale/)
  })
})
