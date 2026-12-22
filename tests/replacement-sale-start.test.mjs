import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  REPLACEMENT_SALE_START_BLOCKED,
  onlyReplacementSaleLeft,
} from '../src/features/after-sales/technicianVisitRules.ts'
import { canWorkOnDamage, isReportedInspection } from '../src/features/after-sales/damagedDeviceRules.ts'

const item = (itemId, status, coverage = 'CHARGEABLE') => ({ itemId, status, coverage, payableRemedies: null })
const visit = (items, purpose = 'REPAIR') => ({ purpose, items })

describe('Thay thiết bị khách tự trả: buổi sửa riêng không bắt đầu được', () => {
  test('nhận ra khi chỉ còn thay thiết bị khách trả, không còn việc nào được làm', () => {
    const methods = { a: 'REPLACEMENT', b: 'ON_SITE' }
    assert.equal(onlyReplacementSaleLeft(visit([item('a', 'OPEN')]), methods), true)
    assert.equal(onlyReplacementSaleLeft(visit([item('a', 'OPEN'), item('b', 'AUTHORIZED')]), methods), false)
    assert.equal(onlyReplacementSaleLeft(visit([item('b', 'OPEN')]), methods), false)
    assert.equal(onlyReplacementSaleLeft(visit([item('a', 'OPEN')], 'INSPECTION'), methods), false)
  })

  test('câu giải thích chỉ tới buổi kiểm tra đã gửi kết quả, không còn bắt ở lại công trình', () => {
    assert.match(REPLACEMENT_SALE_START_BLOCKED, /buổi kiểm tra đã gửi kết quả/)
    assert.doesNotMatch(REPLACEMENT_SALE_START_BLOCKED, /tick/)
  })
})

describe('Buổi kiểm tra đã gửi kết quả (backend dc7dc5a)', () => {
  const v = (change) => ({
    purpose: 'INSPECTION',
    status: 'REPORTED',
    assignmentStatus: 'COMPLETED',
    waitingOnSite: false,
    ...change,
  })
  test('không ở lại vẫn ghi hư và mời mua được', () => {
    assert.equal(isReportedInspection(v()), true)
    assert.equal(canWorkOnDamage(v()), true)
    assert.equal(canWorkOnDamage(v({ assignmentStatus: 'ACCEPTED' })), true)
    // Máy chủ thật: phân công COMPLETED không có trong view buổi hẹn nên assignmentStatus là null
    assert.equal(canWorkOnDamage(v({ assignmentStatus: null })), true)
  })
  test('buổi của người khác, buổi sửa đã báo cáo hoặc buổi kiểm tra chưa gửi kết quả thì không', () => {
    assert.equal(canWorkOnDamage(v({ assignmentStatus: 'DECLINED' })), false)
    assert.equal(canWorkOnDamage(v({ purpose: 'REPAIR' })), false)
    assert.equal(canWorkOnDamage(v({ status: 'IN_PROGRESS', assignmentStatus: 'ACCEPTED' })), false)
    assert.equal(canWorkOnDamage(v({ status: 'IN_PROGRESS', assignmentStatus: 'ACCEPTED', waitingOnSite: true })), true)
  })
})
