// Số định danh cá nhân/CCCD của khách trước khi kỹ thuật viên hoàn tất hợp đồng 30/70 (backend ContractCustomerIdentity). Chạy: npm test
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  hasIdentityNumber,
  identityError,
  identityFailureText,
  normalizeIdentity,
  supplementBody,
  supplementErrors,
  supplementIdentity,
  supplementRows,
} from '../src/features/contract-review/reviewDisplay.ts'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

describe('Số định danh', () => {
  test('đúng 12 chữ số, bỏ khoảng trắng, giữ số 0 đầu', () => {
    assert.equal(normalizeIdentity('0792 0400 1234'), '079204001234')
    assert.equal(normalizeIdentity('07920400123'), null)
    assert.equal(normalizeIdentity('07920400123a'), null)
    assert.equal(normalizeIdentity(null), null)
  })
  test('để trống chỉ lỗi khi sắp hoàn tất', () => {
    assert.equal(identityError(''), undefined)
    assert.match(identityError('', true), /12 chữ số/)
    assert.match(identityError('123'), /đúng 12 chữ số/)
    assert.equal(identityError('079204001234'), undefined)
  })
  test('đọc khoá chuẩn và khoá cũ như backend', () => {
    assert.equal(hasIdentityNumber({ identityNumber: '079204001234' }), true)
    assert.equal(hasIdentityNumber({ citizenId: '079204001234' }), true)
    assert.equal(hasIdentityNumber({ identityNumber: '123' }), false)
    assert.equal(hasIdentityNumber(null), false)
    assert.equal(supplementIdentity({ idNumber: '079204001234', siteAccess: 'Cổng sau' }), '079204001234')
  })
})

describe('Thông tin bổ sung', () => {
  test('ô riêng cho số định danh: không lặp trong mục khác, họ tên không gửi', () => {
    const rows = supplementRows({ citizenId: '079204001234', fullName: 'A', siteAccess: 'Cổng sau' })
    assert.deepEqual(rows, [{ label: 'Lối vào công trình', value: 'Cổng sau' }])
    assert.deepEqual(
      Object.keys(
        supplementErrors(
          [
            { label: 'Số CCCD', value: '079204001234' },
            { label: 'customerName', value: 'B' },
          ],
          {},
        ),
      ),
      ['0', '1'],
    )
  })
  test('gửi số định danh chuẩn dưới identityNumber, số sai thì không gửi', () => {
    const rows = [{ label: 'Lối vào công trình', value: ' Cổng sau ' }]
    assert.deepEqual(supplementBody(rows, '0792 0400 1234'), {
      identityNumber: '079204001234',
      siteAccess: 'Cổng sau',
    })
    assert.deepEqual(supplementBody(rows, ''), { siteAccess: 'Cổng sau' })
  })
  test('lỗi hoàn tất nói rõ thiếu gì, không hiện số định danh', () => {
    assert.match(identityFailureText({ identityNumber: ['x'] }), /12 chữ số/)
    assert.match(identityFailureText({ customerName: ['x'] }), /họ tên/)
  })
})

describe('Nối dây', () => {
  test('trang hợp đồng của kỹ thuật viên dẫn thẳng tới trang hoàn tất khi chưa hoàn tất', () => {
    const src = read('src/features/contract-review/InAppContract.tsx')
    assert.match(src, /viewer === 'technician' && blockers\.includes\('CONTRACT_NOT_FINALIZED'\)/)
    assert.match(src, /ROUTES\.tech\.contractReview/)
  })
  test('nút hoàn tất chờ số định danh, form có ô riêng', () => {
    const page = read('src/pages/contract-review-page.tsx')
    assert.match(page, /disabled=\{noIdentity\}/)
    assert.match(page, /formatError=\{submitErrorText\}/)
    const form = read('src/features/contract-review/SupplementForm.tsx')
    assert.match(form, /id="supplement-identity"/)
    assert.match(form, /supplementBody\(rows, identity\)/)
  })
})
