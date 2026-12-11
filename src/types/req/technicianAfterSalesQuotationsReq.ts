/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type OnSiteCompletionRequest = {
  note?: string | null
  evidenceFileIds?: string[] | null
}

export type QuotationComponentRequest = {
  /** Format: uuid */
  productId?: string | null
  /** Format: double */
  quantity?: number | null
}

/** Thành phần kỹ thuật viên tự nhập ngoài danh mục (backend 5c63168): tên, số lượng, đơn giá VND nguyên, PARTS | LABOR */
export type CustomComponentRequest = {
  name?: string | null
  /** Format: double */
  quantity?: number | null
  /** Format: double */
  unitPrice?: number | null
  kind?: string | null
}

export type TechnicianQuotationLineRequest = {
  /** Format: uuid */
  itemId?: string | null
  components?: QuotationComponentRequest[] | null
  description?: string | null
  customComponents?: CustomComponentRequest[] | null
}

export type TechnicianQuotationRequest = {
  lines?: TechnicianQuotationLineRequest[] | null
  /** Format: int32 */
  repairWarrantyMonths?: number | null
  note?: string | null
}
