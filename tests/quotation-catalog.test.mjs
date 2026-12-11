// Ô Nội dung của báo giá hậu mãi (kinh doanh lập): chọn sản phẩm danh mục, tấm pin lên đầu, nhãn có giá. Chạy: npm test
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { catalogGroups, catalogProducts, productOptionLabel } from '../src/features/after-sales/quotationCatalog.ts'

const product = (over = {}) => ({
  id: 'p1',
  name: 'Tấm pin A',
  sku: 'PANEL-A',
  productType: 'SOLAR_PANEL',
  unitPrice: 3_500_000,
  currency: 'VND',
  status: 'ACTIVE',
  ...over,
})

describe('Danh mục cho báo giá hậu mãi', () => {
  test('chỉ giữ sản phẩm đang bán, tính bằng VND, có mã và tên', () => {
    const kept = catalogProducts([
      product(),
      product({ id: 'p2', status: 'INACTIVE' }),
      product({ id: 'p3', currency: 'USD' }),
      product({ id: null }),
      product({ id: 'p5', name: '  ' }),
      product({ id: 'p6', currency: null }),
    ])
    assert.deepEqual(
      kept.map((p) => p.id),
      ['p1', 'p6'],
    )
  })

  test('tấm pin lên đầu, rồi theo thứ tự loại, loại lạ và không có loại ở cuối', () => {
    const groups = catalogGroups([
      product({ id: 'x', productType: 'ZZZ' }),
      product({ id: 'n', productType: null }),
      product({ id: 'l', productType: 'INSTALLATION_LABOR' }),
      product({ id: 'i', productType: 'inverter' }),
      product({ id: 'a' }),
      product({ id: 'b' }),
    ])
    assert.deepEqual(
      groups.map((g) => [g.label, g.products.map((p) => p.id)]),
      [
        ['Tấm pin', ['a', 'b']],
        ['Inverter', ['i']],
        ['Nhân công lắp đặt', ['l']],
        ['ZZZ', ['x']],
        ['Khác', ['n']],
      ],
    )
  })

  test('nhãn có mã và giá; chưa có giá thì ghi rõ', () => {
    assert.match(productOptionLabel(product()), /^Tấm pin A \(PANEL-A\), 3\.500\.000/)
    assert.equal(productOptionLabel(product({ sku: null, unitPrice: 0 })), 'Tấm pin A, chưa có giá')
  })
})
