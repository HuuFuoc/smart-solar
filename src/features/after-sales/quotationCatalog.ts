import type { ProductResponse } from '@/types/res/adminProductsRes'
import { PRODUCT_TYPES, SOLAR_PANEL_TYPE } from '../../common/product.ts'
import { formatMoney } from '../../utils/format.ts'

// Danh mục sản phẩm cho ô Nội dung của báo giá hậu mãi (kinh doanh lập): chỉ sản phẩm đang bán, tính bằng VND, có mã và tên;
// nhóm theo loại, tấm pin lên đầu. Không import giá trị qua "@/" để chạy được bằng node --test

/** Giá trị "Khác, tự ghi nội dung" của ô chọn, không phải mã sản phẩm */
export const OTHER_PRODUCT = 'other'

type CatalogProduct = Pick<ProductResponse, 'id' | 'name' | 'sku' | 'productType' | 'unitPrice' | 'currency' | 'status'>

export function catalogProducts<T extends CatalogProduct>(items: T[]): T[] {
  return items.filter(
    (p) =>
      p.id &&
      p.name?.trim() &&
      p.status?.trim().toUpperCase() === 'ACTIVE' &&
      (p.currency ?? 'VND').trim().toUpperCase() === 'VND',
  )
}

const typeKey = (p: CatalogProduct) => p.productType?.trim().toUpperCase() || ''

/** Tấm pin trước, rồi các loại theo thứ tự PRODUCT_TYPES, loại lạ sau cùng (giữ tên mã), sản phẩm không có loại vào "Khác" */
export function catalogGroups<T extends CatalogProduct>(products: T[]): { label: string; products: T[] }[] {
  const order: string[] = [SOLAR_PANEL_TYPE, ...PRODUCT_TYPES.map((t) => t.value).filter((v) => v !== SOLAR_PANEL_TYPE)]
  const keys = [...new Set(products.map(typeKey))].sort((a, b) => {
    const ia = order.indexOf(a)
    const ib = order.indexOf(b)
    return (ia < 0 ? order.length + (a ? 0 : 1) : ia) - (ib < 0 ? order.length + (b ? 0 : 1) : ib) || a.localeCompare(b)
  })
  return keys.map((key) => ({
    label: PRODUCT_TYPES.find((t) => t.value === key)?.label ?? (key || 'Khác'),
    products: products.filter((p) => typeKey(p) === key),
  }))
}

/** "Tên (SKU), 3.500.000 ₫"; chưa có giá thì ghi rõ để người lập tự điền */
export function productOptionLabel(p: CatalogProduct) {
  const name = p.sku ? `${p.name} (${p.sku})` : (p.name ?? '')
  return `${name}, ${p.unitPrice ? formatMoney(p.unitPrice, 'VND') : 'chưa có giá'}`
}
