/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type ExpectedRevisionRequest = {
  /** Format: int32 */
  expectedRevision?: number
}

export type FaultRequest = {
  code?: string | null
  name?: string | null
  description?: string | null
  appliesTo?: string[] | null
  diagnosticConditions?: string | null
  isActive?: boolean | null
  /** Format: int32 */
  expectedRevision?: number | null
}

export type PolicyFaultRequest = {
  faultCode?: string | null
  treatment?: string | null
  replacementEligible?: boolean | null
}

export type PolicyRequest = {
  category?: string | null
  /** Format: uuid */
  productId?: string | null
  provider?: string | null
  providerName?: string | null
  /** Format: int32 */
  durationMonths?: number | null
  startRule?: string | null
  conditions?: string | null
  exclusions?: string | null
  requiredEvidence?: string | null
  remedyScope?: string[] | null
  sourceReference?: string | null
  faults?: PolicyFaultRequest[] | null
  /** Format: int32 */
  expectedRevision?: number | null
  /** Format: int32 */
  replacementDurationMonths?: number | null
  replacementConditions?: string | null
  replacementExclusions?: string | null
}
