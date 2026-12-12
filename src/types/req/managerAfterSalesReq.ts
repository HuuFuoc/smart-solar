/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type AssetCorrectionRequest = {
  manufacturer?: string | null
  model?: string | null
  serialNumber?: string | null
  positionCode?: string | null
  specifications?: string | null
  reason?: string | null
}

export type AssignTaskRequest = {
  /** Format: uuid */
  salesUserId?: string
  reason?: string | null
}

export type CancellationDecisionRequest = {
  approve?: boolean
  note?: string | null
}

export type CoverageDecisionRequest = {
  /** Format: uuid */
  itemId?: string
  coverage?: string | null
  reason?: string | null
  repairMethod?: string | null
}

export type CoverageRequest = {
  decisions?: CoverageDecisionRequest[] | null
  /** Format: int32 */
  expectedRevision?: number | null
}

export type DecisionRequest = {
  approve?: boolean
  reason?: string | null
}

export type DisputeReviewRequest = {
  requireRework?: boolean
  note?: string | null
}

export type DuplicateRequest = {
  /** Format: uuid */
  originalRequestId?: string
  reason?: string | null
}

export type OffSiteOutcomeRequest = {
  repairOutcome?: string | null
  /** Format: date-time */
  receivedBackAt?: string | null
  note?: string | null
  /** Format: uuid */
  evidenceFileId?: string | null
  originalDisposition?: string | null
}

export type OffSiteTrackingRequest = {
  manufacturerReference?: string | null
  /** Format: date-time */
  expectedReturnAt?: string | null
  /** Format: int32 */
  expectedRevision?: number
}

export type PackageCancellationDecisionRequest = {
  approve?: boolean
  note?: string | null
}

export type ReplacementApprovalRequest = {
  manufacturer?: string | null
  model?: string | null
  serialNumber?: string | null
  specifications?: string | null
  reason?: string | null
  /** Format: uuid */
  evidenceFileId?: string | null
  /** Format: uuid */
  productId?: string | null
  readyForReturn?: boolean | null
}

export type ScheduleVisitRequest = {
  /** Format: uuid */
  technicianUserId?: string
  /** Format: date-time */
  startsAt?: string
  /** Format: date-time */
  endsAt?: string | null
  reason?: string | null
  /** Format: int32 */
  expectedRevision?: number
  crossZoneAuthorized?: boolean
  companyCaused?: boolean
  afterHoursAuthorized?: boolean
}

export type StopWorkRequest = {
  reason?: string | null
}

export type WarrantyActivationRequest = {
  activatedAt?: string | null
  /** Format: uuid */
  evidenceFileId?: string | null
  reason?: string | null
}
