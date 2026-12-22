import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { RELOAD_WINDOW_MS, shouldReload } from '../src/routes/loadFailure.ts'

const NOW = 1_800_000_000_000
const lost = new TypeError(
  'Failed to fetch dynamically imported module: http://localhost:5173/src/pages/tech/job-page.tsx',
)

describe('Không tải được file của trang khi chuyển trang', () => {
  test('tự tải lại với câu lỗi của Chrome, Firefox và Safari', () => {
    assert.equal(shouldReload(lost, 0, NOW, true), true)
    assert.equal(shouldReload(new TypeError('error loading dynamically imported module: /a.js'), 0, NOW, true), true)
    assert.equal(shouldReload(new TypeError('Importing a module script failed.'), 0, NOW, true), true)
  })
  test('vừa tải lại mà vẫn lỗi thì hiện trang lỗi, không lặp', () => {
    assert.equal(shouldReload(lost, NOW - 3000, NOW, true), false)
    assert.equal(shouldReload(lost, NOW - RELOAD_WINDOW_MS - 1, NOW, true), true)
  })
  test('mất mạng, lỗi khác hoặc 404 thì không tự tải lại', () => {
    assert.equal(shouldReload(lost, 0, NOW, false), false)
    assert.equal(shouldReload(new Error('Cannot read properties of null'), 0, NOW, true), false)
    assert.equal(shouldReload(null, 0, NOW, true), false)
  })
})
