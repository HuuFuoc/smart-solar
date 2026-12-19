/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type BillOfMaterialsItemRequest = {
  /** Format: uuid */
  productId?: string
  /** Format: double */
  quantity?: number
}

export type BillOfMaterialsRequest = {
  materials?: BillOfMaterialsItemRequest[] | null
  serviceItems?: BillOfMaterialsItemRequest[] | null
  installationNotes?: string | null
}

export type OnSiteSurveyAmendmentRequest = {
  /** Format: int32 */
  revision?: number
  reason?: string | null
  changes?: OnSiteSurveyRequest
  additionalFileIds?: string[] | null
}

export type OnSiteSurveyAttachmentRequest = {
  /** Format: uuid */
  fileId?: string
  category?: string | null
  caption?: string | null
}

export type OnSiteSurveyObstacleRequest = {
  kind?: string | null
  description?: string | null
  /** Format: double */
  heightM?: number | null
  /** Format: double */
  areaM2?: number | null
}

export type OnSiteSurveyRequest = {
  /** Format: int32 */
  revision?: number | null
  roofType?: string | null
  roofMaterial?: string | null
  /** Format: double */
  roofLengthM?: number | null
  /** Format: double */
  roofWidthM?: number | null
  /** Format: double */
  usableAreaM2?: number | null
  /** Format: double */
  tiltDegree?: number | null
  /** Format: double */
  azimuthDegree?: number | null
  roofCondition?: string | null
  electricalCabinetNotes?: string | null
  electricalConnectionNotes?: string | null
  installationFeasibility?: string | null
  proposedInverterLocation?: string | null
  proposedPanelLayoutNotes?: string | null
  /** Format: double */
  measuredLatitude?: number | null
  /** Format: double */
  measuredLongitude?: number | null
  notes?: string | null
  obstacles?: OnSiteSurveyObstacleRequest[] | null
  billOfMaterials?: BillOfMaterialsRequest
  structuralSuitability?: string | null
  structuralAssessmentNotes?: string | null
  electricalSuitability?: string | null
  safetyRequirements?: string | null
  feasibilityReasons?: string | null
  fireSafetySuitability?: string | null
}

export type OnSiteSurveyRevisionRequest = {
  /** Format: int32 */
  revision?: number
}

export type ReplacementCompatibilityRequest = {
  changesRequired?: string[] | null
  fireSafetySuitability?: string | null
  structuralSuitability?: string | null
  electricalSuitability?: string | null
  feasibilityReasons?: string | null
  /** Format: uuid */
  evidenceFileId?: string | null
  evidenceCategory?: string | null
  notes?: string | null
  /** Format: int32 */
  revision?: number | null
}
