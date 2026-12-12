/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type ServiceOnSiteDecisionRequest = {
  decision?: string | null
  note?: string | null
}

export type ServicePaymentMethodRequest = {
  method?: string | null
}

export type TechnicianCashConfirmRequest = {
  /** Format: uuid */
  paymentAttemptId?: string | null
  /** Format: double */
  amount?: number | null
  paymentReference?: string | null
  note?: string | null
}
