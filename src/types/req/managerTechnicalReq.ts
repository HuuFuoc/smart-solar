/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type DiagnosisCorrectionDemand = {
  reason?: string | null
}

export type PolicyFactRequest = {
  warrantyType?: string | null
  fact?: string | null
  outcome?: string | null
  evidenceIds?: string[] | null
  reason?: string | null
  /** Format: int32 */
  expectedRevision?: number
}

export type ReadinessDecisionRequest = {
  /** Format: int32 */
  revision?: number
  approve?: boolean
  reason?: string | null
}

export type ReviewDecisionRequest = {
  /** Format: int32 */
  expectedRevision?: number
  reason?: string | null
}
