/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type FinancialReviewRequest = {
  /** Format: double */
  refundAmount?: number | null
  reason?: string | null
}

export type SettleRefundRequest = {
  refundReference?: string | null
  /** Format: date-time */
  refundedAt?: string | null
  /** Format: uuid */
  evidenceFileId?: string | null
  note?: string | null
  /** Format: int32 */
  expectedRevision?: number
}
