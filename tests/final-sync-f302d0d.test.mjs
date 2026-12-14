// Đồng bộ backend f302d0d (guides/SMARTSOLAR_AFTER_SALES_SIMPLIFICATION_WEB_HANDOFF.md §19): bỏ quản lý duyệt hỗ trợ thiên tai
// (claim-decision 404), bỏ tra địa chỉ cũ (legacy-lookup 404), hỗ trợ thiên tai tự xét theo ảnh hiện trạng. Chạy: npm test
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { entitlementOutcomeMeta, missingInformationText } from '../src/features/after-sales/structuredRules.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

describe('đường đã bỏ ở backend f302d0d', () => {
  test('không còn gọi claim-decision hay legacy-lookup', () => {
    const endpoints = read('src/services/api/endpoints.ts')
    assert.doesNotMatch(endpoints, /claim-decision/)
    assert.doesNotMatch(endpoints, /legacy-lookup/)
    assert.doesNotMatch(read('src/services/managerAfterSalesService.ts'), /decideClaim/)
    assert.doesNotMatch(read('src/hooks/useManagerAfterSales.ts'), /useDecideClaimMutation/)
    assert.doesNotMatch(read('src/services/administrativeUnitService.ts'), /legacy/i)
    for (const file of ['src/features/pre-surveys/LegacyWardLookup.tsx', 'src/features/pre-surveys/legacyLookup.ts'])
      assert.equal(existsSync(new URL(`../${file}`, import.meta.url)), false, file)
  })
})

describe('hỗ trợ thiên tai tự xét', () => {
  test('khối hỗ trợ của quản lý chỉ để xem: không nút duyệt / từ chối, không prop canDecide', () => {
    const panel = read('src/features/after-sales/ClaimDecisionPanel.tsx')
    assert.doesNotMatch(panel, /Duyệt hỗ trợ|canDecide|useDecideClaimMutation/)
    assert.match(read('src/pages/after-sales-request-page.tsx'), /<ClaimDecisionPanel request=\{r\} \/>/)
  })
  test('chờ ảnh hiện trạng thiệt hại: dịch dòng thiếu thông tin của backend', () => {
    assert.equal(
      missingInformationText('DISASTER_PROTECTION: visit evidence (photos) of the damage'),
      'Gói thiên tai: Chưa có ảnh hiện trạng thiệt hại của buổi kiểm tra',
    )
    assert.match(
      read('src/features/warranty/warrantyDisplay.ts'),
      /DISASTER_CLAIM_PENDING: 'Chờ ảnh hiện trạng thiệt hại/,
    )
  })
  test('AWAITING_CLAIM_DECISION chỉ còn là kết quả cũ, không nhắc quản lý xét', () => {
    const meta = entitlementOutcomeMeta('AWAITING_CLAIM_DECISION')
    assert.match(meta.label, /kết quả cũ/)
    assert.doesNotMatch(meta.who, /Quản lý xét/)
  })
})
