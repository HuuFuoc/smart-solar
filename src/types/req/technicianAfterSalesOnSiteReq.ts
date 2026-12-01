/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type CashReceiptRequest = {
  /** Format: uuid */
  paymentAttemptId?: string | null
  receiptNumber?: string | null
  /** Format: uuid */
  evidenceFileId?: string | null
  /** Format: date-time */
  collectedAt?: string | null
  note?: string | null
}

export type ServiceOnSiteDecisionRequest = {
  decision?: string | null
  note?: string | null
}

export type ServicePaymentMethodRequest = {
  method?: string | null
}
