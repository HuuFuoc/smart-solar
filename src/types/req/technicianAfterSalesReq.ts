/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type AbsenceRequest = {
  note?: string | null
}

export type ContinueRepairRequest = {
  /** Format: int32 */
  estimatedMinutes?: number | null
  partsAvailable?: boolean
}

export type CreatePickupRequest = {
  destinationType?: string | null
  destinationName?: string | null
  /** Format: date-time */
  expectedReturnAt?: string | null
  notes?: string | null
  technicianAcknowledged?: boolean
  items?: PickupItemRequest[] | null
}

export type DamagedDeviceRequest = {
  serialNumber?: string | null
  /** Format: uuid */
  itemId?: string | null
  physicalCondition?: string | null
  reason?: string | null
  evidenceIds?: string[] | null
}

export type DeviceIdentificationRequest = {
  /** Format: uuid */
  lotAssetId?: string
  serialNumber?: string | null
  /** Format: uuid */
  devicePhotoFileId?: string | null
  /** Format: uuid */
  serialLabelPhotoFileId?: string | null
}

export type DiagnosedItemRequest = {
  /** Format: uuid */
  assetId?: string | null
  description?: string | null
  diagnosis?: string | null
  requiredParts?: string | null
  faultCode?: string | null
  unresolved?: boolean
  observedCondition?: string | null
  cause?: string | null
  repairMethod?: string | null
}

export type FinishOnSiteRequest = {
  note?: string | null
}

export type InspectionReportRequest = {
  report?: string | null
  noFaultFound?: boolean
  items?: DiagnosedItemRequest[] | null
  stayOnSite?: boolean
}

export type ItemResultRequest = {
  /** Format: uuid */
  itemId?: string
  workResult?: string | null
  partsUsed?: string | null
}

export type OnSiteReplacementPurchaseRequest = {
  /** Format: uuid */
  itemId?: string | null
  customerAgreed?: boolean
  note?: string | null
  changesRequired?: string[] | null
}

export type PickupItemRequest = {
  /** Format: uuid */
  assetId?: string
  /** Format: uuid */
  serviceItemId?: string
  physicalCondition?: string | null
  reportedFault?: string | null
  /** Format: uuid */
  equipmentPhotoFileId?: string | null
  /** Format: uuid */
  serialLabelPhotoFileId?: string | null
}

export type ReplacementPurchaseDeclineRequest = {
  /** Format: uuid */
  itemId?: string | null
  reason?: string | null
}

export type ReplacementPurchaseRequest = {
  changesRequired?: string[] | null
}

export type ReplacementRequest = {
  /** Format: uuid */
  replacedAssetId?: string
  manufacturer?: string | null
  model?: string | null
  serialNumber?: string | null
  specifications?: string | null
  /** Format: uuid */
  productId?: string | null
}

export type ReturnVerificationRequest = {
  returnedSerialNumber?: string | null
  /** Format: uuid */
  returnPhotoFileId?: string | null
  /** Format: uuid */
  serialLabelPhotoFileId?: string | null
  note?: string | null
}

export type SerialCheckRequest = {
  serialNumber?: string | null
  manufacturer?: string | null
}

export type VisitResponseRequest = {
  accept?: boolean
  reason?: string | null
}

export type WorkReportRequest = {
  report?: string | null
  results?: ItemResultRequest[] | null
  replacements?: ReplacementRequest[] | null
  findingNote?: string | null
}
