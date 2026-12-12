/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type AcceptAssignmentRequest = {
  /** Format: int32 */
  expectedRevision?: number | null
}

export type AssetRequest = {
  assetType?: string | null
  /** Format: uuid */
  productId?: string | null
  manufacturer?: string | null
  model?: string | null
  serialNumber?: string | null
  positionCode?: string | null
  /** Format: int32 */
  warrantyMonths?: number | null
  /** Format: int32 */
  quantity?: number | null
}

export type AssetsRequest = {
  assets?: AssetRequest[] | null
}

export type CompletionReportRequest = {
  completionReport?: string | null
  /** Format: int32 */
  expectedRevision?: number | null
}

export type DeclineAssignmentRequest = {
  reason?: string | null
  /** Format: int32 */
  expectedRevision?: number | null
}

export type EvidenceRequest = {
  /** Format: uuid */
  fileId?: string
  caption?: string | null
}

export type InstallationAssetCorrectionRequest = {
  /** Format: int32 */
  revision?: number | null
  assetType?: string | null
  /** Format: uuid */
  productId?: string | null
  manufacturer?: string | null
  model?: string | null
  serialNumber?: string | null
  positionCode?: string | null
  /** Format: int32 */
  quantity?: number | null
  /** Format: int32 */
  warrantyMonths?: number | null
  reason?: string | null
}

export type InstallationEvidenceRequest = {
  /** Format: uuid */
  fileId?: string
  caption?: string | null
}

export type MaterialCorrectionRequest = {
  /** Format: int32 */
  revision?: number | null
  /** Format: double */
  quantity?: number | null
  reason?: string | null
}

export type MaterialUsageRequest = {
  /** Format: int32 */
  revision?: number | null
  /** Format: uuid */
  productId?: string | null
  /** Format: double */
  quantity?: number | null
  note?: string | null
}

export type SerialBatchRequest = {
  assetType?: string | null
  /** Format: uuid */
  productId?: string | null
  manufacturer?: string | null
  model?: string | null
  serialNumbers?: string[] | null
  range?: SerialRangeRequest
  positionCode?: string | null
}

export type SerialRangeRequest = {
  prefix?: string | null
  start?: string | null
  end?: string | null
  suffix?: string | null
}

export type SiteSafetyCheckRequest = {
  siteSafe?: boolean
  matchesSurvey?: boolean
  note?: string | null
  evidenceFileIds?: string[] | null
}
