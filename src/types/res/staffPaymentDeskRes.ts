/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */
export type PaymentLineView = {
  itemType?: string | null
  /** Format: double */
  amount?: number
  status?: string | null
  /** Format: uuid */
  contractId?: string | null
  /** Format: uuid */
  subscriptionId?: string | null
  /** Format: uuid */
  quotationId?: string | null
  /** Format: uuid */
  installationQuotationId?: string | null
  /** Format: uuid */
  contractInstallmentId?: string | null
}
