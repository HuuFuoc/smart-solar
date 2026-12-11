/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type DiagnosisCorrectionRequest = {
  faultCode?: string | null
  unresolved?: boolean
  observedCondition?: string | null
  cause?: string | null
  diagnosis?: string | null
  repairMethod?: string | null
}

export type WarrantyEvaluationRequest = {
  /** Format: uuid */
  assetId?: string | null
  faultCode?: string | null
}
