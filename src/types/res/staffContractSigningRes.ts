/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */

export type AcceptanceStatement = {
  version?: string | null
  text?: string | null
}

export type ApprovedConfiguration = {
  source?: string | null
  /** Format: double */
  panelQuantity?: number
  /** Format: double */
  systemCapacityKwp?: number | null
  lines?: ConfigurationLine[] | null
}

export type CompanyIdentity = {
  legalName?: string | null
  address?: string | null
  taxCode?: string | null
  phone?: string | null
  email?: string | null
}

export type ConfigurationLine = {
  /** Format: int32 */
  lineNumber?: number
  /** Format: uuid */
  productId?: string | null
  name?: string | null
  brand?: string | null
  model?: string | null
  productType?: string | null
  /** Format: double */
  quantity?: number
  /** Format: double */
  ratedPowerW?: number | null
}

export type ContractFinalDocumentView = {
  /** Format: uuid */
  contractId?: string
  status?: string | null
  /** Format: int32 */
  attempts?: number
  lastError?: string | null
  /** Format: date-time */
  requestedAt?: string
  /** Format: date-time */
  lastAttemptAt?: string | null
  /** Format: date-time */
  generatedAt?: string | null
  documentHash?: string | null
  /** Format: int32 */
  approvedRevision?: number
  /** Format: int32 */
  signingSession?: number
  packageSha256?: string | null
  pdfSha256?: string | null
  /** Format: int64 */
  pdfSizeBytes?: number | null
  rendererVersion?: string | null
  /** Format: uuid */
  fileId?: string | null
}

export type ContractReferences = {
  /** Format: uuid */
  quotationId?: string
  /** Format: int32 */
  quotationVersion?: number
  /** Format: uuid */
  surveyRequestId?: string
  /** Format: uuid */
  surveyReportId?: string | null
  /** Format: int32 */
  surveyVersion?: number | null
}

export type ContractReviewActions = {
  canSupplement?: boolean
  canSubmit?: boolean
  canApprove?: boolean
  canReturn?: boolean
  canReject?: boolean
  canCountersign?: boolean
}

export type ContractSigningContent = {
  format?: string | null
  /** Format: uuid */
  contractId?: string
  contractNumber?: string | null
  /** Format: int32 */
  version?: number
  /** Format: int32 */
  approvedRevision?: number
  /** Format: int32 */
  signingSession?: number
  canonicalHash?: string | null
  warrantyScheduleFingerprint?: string | null
  company?: CompanyIdentity
  customer?: unknown
  references?: ContractReferences
  technicalSurvey?: SurveyConclusion
  estimatedProduction?: PreSurveyEstimate
  configuration?: ApprovedConfiguration
  currency?: string | null
  /** Format: double */
  totalAmount?: number
  /** Format: double */
  installationTotal?: number | null
  /** Format: double */
  servicePackagesTotal?: number | null
  pricing?: unknown
  paymentObligations?: PaymentObligation[] | null
  /** Format: int32 */
  installationWarrantyMonths?: number | null
  warrantySchedule?: ContractWarrantyItemView[] | null
  terms?: string | null
  supplement?: unknown
  acceptanceStatementVersion?: string | null
  disclaimer?: string | null
}

export type ContractTechnicalReviewView = {
  /** Format: uuid */
  contractId?: string
  contractNumber?: string | null
  /** Format: int32 */
  version?: number
  status?: string | null
  paymentPlan?: string | null
  currency?: string | null
  /** Format: double */
  totalAmount?: number
  /** Format: double */
  installationTotal?: number | null
  /** Format: double */
  servicePackagesTotal?: number | null
  /** Format: int32 */
  installationWarrantyMonths?: number | null
  customer?: unknown
  pricing?: unknown
  technicalSurvey?: SurveyConclusion
  paymentTerms?: InstallmentSummary[] | null
  warrantySchedule?: ContractWarrantyScheduleView
  terms?: string | null
  supplement?: unknown
  review?: TechnicalReviewState
  allowedActions?: ContractReviewActions
  /** Format: int32 */
  revision?: number
  references?: ContractReferences
  estimatedProduction?: PreSurveyEstimate
  approvedConfiguration?: ApprovedConfiguration
}

export type ContractWarrantyItemView = {
  /** Format: uuid */
  warrantyItemId?: string
  lineKey?: string | null
  /** Format: int32 */
  lineNumber?: number | null
  /** Format: uuid */
  productId?: string | null
  sku?: string | null
  name?: string | null
  manufacturer?: string | null
  model?: string | null
  productType?: string | null
  /** Format: double */
  quantity?: number
  category?: string | null
  status?: string | null
  /** Format: uuid */
  policyId?: string | null
  policyKey?: string | null
  /** Format: int32 */
  policyVersion?: number | null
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
  coveredFaults?: SnapshotFault[] | null
  excludedFaults?: SnapshotFault[] | null
  /** Format: int32 */
  replacementDurationMonths?: number | null
  replacementConditions?: string | null
  replacementExclusions?: string | null
  replacementEligibleFaults?: SnapshotFault[] | null
  replacementTermsModel?: string | null
}

export type ContractWarrantyScheduleView = {
  state?: string | null
  items?: ContractWarrantyItemView[] | null
  missingPolicyLines?: string[] | null
}

export type InAppSignatureView = {
  /** Format: uuid */
  signatureId?: string
  party?: string | null
  signerRole?: string | null
  /** Format: uuid */
  signerUserId?: string | null
  signatoryTitle?: string | null
  method?: string | null
  documentHash?: string | null
  /** Format: int32 */
  approvedRevision?: number
  signatureFileSha256?: string | null
  acceptanceStatementVersion?: string | null
  /** Format: date-time */
  signedAt?: string
  /** Format: int32 */
  signingSession?: number
  status?: string | null
  /** Format: date-time */
  withdrawnAt?: string | null
  withdrawalReason?: string | null
}

export type InstallmentSummary = {
  /** Format: int32 */
  sequence?: number
  kind?: string | null
  /** Format: double */
  amount?: number
  status?: string | null
  /** Format: date-time */
  dueAt?: string | null
}

export type PaymentObligation = {
  /** Format: int32 */
  sequence?: number
  kind?: string | null
  /** Format: double */
  amount?: number
  dueRule?: string | null
  dueText?: string | null
}

export type PreSurveyEstimate = {
  source?: string | null
  /** Format: uuid */
  preSurveyId?: string
  /** Format: uuid */
  simulationId?: string
  /** Format: date-time */
  selectedAt?: string
  algorithmVersion?: string | null
  energyStatus?: string | null
  mountingType?: string | null
  /** Format: uuid */
  productId?: string
  productSku?: string | null
  productName?: string | null
  /** Format: int32 */
  estimatedPanelCount?: number
  /** Format: double */
  estimatedCapacityKwp?: number
  /** Format: double */
  estimatedAnnualEnergyKwh?: number | null
  /** Format: double */
  estimatedSpecificYieldKwhPerKwpYear?: number | null
  /** Format: double */
  panelTiltDegree?: number
  /** Format: double */
  panelAzimuthDegree?: number
  disclaimer?: string | null
}

export type SigningPackageView = {
  /** Format: uuid */
  contractId?: string
  contractNumber?: string | null
  contractStatus?: string | null
  state?: string | null
  documentHash?: string | null
  /** Format: int32 */
  approvedRevision?: number | null
  statement?: AcceptanceStatement
  blockers?: string[] | null
  signatures?: InAppSignatureView[] | null
  contract?: ContractTechnicalReviewView
  disclaimer?: string | null
  /** Format: int32 */
  signingSession?: number
  pendingResetRequest?: SigningResetRequestView
  finalDocument?: ContractFinalDocumentView
  signingContent?: ContractSigningContent
  signingContentFrozen?: boolean
}

export type SigningResetRequestView = {
  /** Format: uuid */
  requestId?: string
  /** Format: int32 */
  signingSession?: number
  /** Format: date-time */
  requestedAt?: string
  reason?: string | null
}

export type SnapshotFault = {
  /** Format: uuid */
  faultId?: string
  code?: string | null
  name?: string | null
  description?: string | null
  treatment?: string | null
  replacementEligible?: boolean
}

export type SurveyConclusion = {
  /** Format: uuid */
  reportId?: string
  /** Format: int32 */
  version?: number
  status?: string | null
  feasibility?: string | null
  /** Format: date-time */
  completedAt?: string | null
  /** Format: uuid */
  technicianUserId?: string
  roofType?: string | null
  roofMaterial?: string | null
  roofCondition?: string | null
  /** Format: double */
  usableAreaM2?: number | null
  /** Format: double */
  tiltDegree?: number | null
  /** Format: double */
  azimuthDegree?: number | null
  electricalConnectionNotes?: string | null
  proposedInverterLocation?: string | null
  proposedPanelLayoutNotes?: string | null
  notes?: string | null
  structuralSuitability?: string | null
  structuralAssessmentNotes?: string | null
  electricalSuitability?: string | null
  safetyRequirements?: string | null
  feasibilityReasons?: string | null
  source?: string | null
  fireSafetySuitability?: string | null
  blocks?: boolean
}

export type TechnicalReviewState = {
  status?: string | null
  /** Format: int32 */
  round?: number
  /** Format: date-time */
  submittedAt?: string | null
  /** Format: date-time */
  reviewedAt?: string | null
  reason?: string | null
  approvalCurrent?: boolean
}
