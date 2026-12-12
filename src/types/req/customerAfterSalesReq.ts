/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type AfterSalesReasonRequest = {
  reason?: string | null
}

export type CompletionDecisionRequest = {
  accept?: boolean
  reason?: string | null
  evidenceFileIds?: string[] | null
}

export type CreateFaultRequest = {
  /** Format: uuid */
  projectId?: string
  description?: string | null
  /** Format: uuid */
  suspectedAssetId?: string | null
  evidenceFileIds?: string[] | null
  /** Format: uuid */
  warrantySourceRequestId?: string | null
  disasterType?: string | null
  /** Format: date-time */
  incidentOccurredAt?: string | null
}

export type FaultFromMaintenanceRequest = {
  description?: string | null
}

export type OneTimeMaintenanceRequest = {
  /** Format: uuid */
  projectId?: string
  /** Format: date-time */
  preferredStartsAt?: string
  note?: string | null
  inspectionRequired?: boolean | null
}

export type PickupAcknowledgementRequest = {
  note?: string | null
}

export type PreferredTimeRequest = {
  /** Format: date-time */
  preferredStartsAt?: string
  note?: string | null
}

export type PurchaseRequest = {
  /** Format: uuid */
  contractId?: string
  /** Format: uuid */
  maintenancePackageId?: string | null
  /** Format: uuid */
  disasterPackageId?: string | null
  includeContract?: boolean
  paymentMethod?: string | null
  /** Format: int32 */
  quantity?: number | null
  targetAssets?: PurchaseTargetAssetRequest[] | null
  /** Format: uuid */
  renewsSubscriptionId?: string | null
  /** Format: uuid */
  warrantyExtensionPackageId?: string | null
  /** Token của bản công bố tấm pin đang mang đi sửa mà khách đã đọc (backend eaea35b) */
  offSiteDisclosureToken?: string | null
  /** Khách tự tick đồng ý ngay trong lần mua này; không gửi thì backend dùng lần đồng ý còn hiệu lực của đúng các tấm đó */
  offSiteDisclosureAcknowledged?: boolean
}

/** POST …/contracts/{contractId}/package-disclosures: null / rỗng là mọi tấm pin đang hoạt động */
export type PackageDisclosureRequest = {
  assetIds?: string[] | null
}

/** POST …/package-disclosures/acknowledgements: `acknowledged` chỉ true khi chính khách tick (không chọn sẵn) */
export type PackageDisclosureAcknowledgementRequest = {
  assetIds?: string[] | null
  disclosureToken?: string | null
  acknowledged: boolean
}

export type PurchaseTargetAssetRequest = {
  /** Format: uuid */
  assetId?: string
  /** Format: int32 */
  units?: number
}

export type ReconsiderationRequest = {
  note?: string | null
  evidenceFileIds?: string[] | null
}
