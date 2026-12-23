import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { claimReasonVi } from '../src/features/after-sales/claimReasonRules.ts'

const LABELS = { STORM: 'Bão', FLOOD: 'Lũ lụt', LIGHTNING: 'Sét' }
const vi = (reason) => claimReasonVi(reason, (code) => LABELS[code] ?? code)
const PACKAGE = '[TEST] Gói bảo vệ thiên tai – Giảm chi phí sau bão lũ'

// Câu nguyên văn của backend dc7dc5a (AutomaticEntitlement.cs, AfterSalesRules.cs, ServiceCustomerHandlers.cs)
describe('Lý do xét hỗ trợ thiên tai hiện bằng tiếng Việt', () => {
  test('đủ điều kiện khi hệ thống tự xét', () => {
    assert.equal(
      vi(`Eligible automatically: ${PACKAGE} term in force at the incident, STORM covered, waiting period passed.`),
      `Hệ thống tự xét đủ điều kiện: lúc xảy ra sự cố, ${PACKAGE} đang còn hiệu lực, có bảo vệ bão và đã qua thời gian chờ.`,
    )
  })

  test('loại thiên tai gói không bảo vệ', () => {
    assert.equal(vi(`LIGHTNING is not covered by the package ${PACKAGE}.`), `${PACKAGE} không bảo vệ loại thiên tai sét.`)
  })

  test('mọi câu không đủ điều kiện đều có bản tiếng Việt', () => {
    for (const reason of [
      'No disaster-protection term of this customer covered the incident.',
      'No disaster-protection term covered the incident date.',
      'The disaster-protection term is not a paid term that has started.',
      'The protection term has not started.',
      'The incident happened before coverage started (waiting period or before the term).',
      'The incident happened after the protection term ended.',
      'The claim was submitted after the protection term ended.',
      'Per-panel protection: identify the damaged panel (suspectedAssetId) so the claim is assessed under the term that covers it.',
      'The damaged panel is not covered by any per-panel disaster-protection term at the incident date.',
    ]) {
      const text = vi(reason)
      assert.ok(text, reason)
      assert.doesNotMatch(text, /\b(the|term|incident|covered|claim)\b/i, reason)
    }
  })

  test('câu lạ (quyết định cũ của quản lý) trả null để hiện nguyên văn', () => {
    assert.equal(vi('Khách tự lắp thêm tấm pin, không thuộc hợp đồng.'), null)
    assert.equal(vi(null), null)
  })
})
