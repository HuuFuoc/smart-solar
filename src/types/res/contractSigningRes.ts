import type { ContractWarrantyItemView, ContractWarrantyScheduleView } from '@/types/res/warrantyRes'

// Viết tay vì swagger chỉ khai "200 OK". Theo record C# của backend a36a92c (cập nhật Business V4 20f05cf):
// ContractTechnicalReviewHandlers, ContractSigningHandlers, ContractSigningSnapshots, InstallationViews, PreSurveyEstimates

/** Kết luận khảo sát dùng để duyệt hợp đồng (bản biên bản mới nhất lúc đọc) */
export type SurveyConclusionView = {
  reportId: string
  version: number
  status: string
  feasibility: string | null
  completedAt: string | null
  technicianUserId: string | null
  roofType: string | null
  roofMaterial: string | null
  roofCondition: string | null
  usableAreaM2: number | null
  tiltDegree: number | null
  azimuthDegree: number | null
  electricalConnectionNotes: string | null
  proposedInverterLocation: string | null
  proposedPanelLayoutNotes: string | null
  notes: string | null
  structuralSuitability: string | null
  structuralAssessmentNotes: string | null
  electricalSuitability: string | null
  safetyRequirements: string | null
  feasibilityReasons: string | null
  source: string | null
  /** Tiêu chí PCCC (từ 12/12/2026); biên bản cũ thì null */
  fireSafetySuitability?: string | null
}

/** Số ước tính lúc đánh giá sơ bộ, chỉ để đối chiếu với số đo thật */
export type PreSurveyEstimateView = {
  source: string
  preSurveyId: string
  simulationId: string
  selectedAt: string
  algorithmVersion: string
  energyStatus: string
  mountingType: string
  productId: string
  productSku: string
  productName: string
  estimatedPanelCount: number
  estimatedCapacityKwp: number
  estimatedAnnualEnergyKwh: number | null
  estimatedSpecificYieldKwhPerKwpYear: number | null
  panelTiltDegree: number
  panelAzimuthDegree: number
  disclaimer: string
}

export type ApprovedConfigurationView = {
  source: string
  panelQuantity: number
  systemCapacityKwp: number | null
  lines: {
    lineNumber: number
    productId: string | null
    name: string
    brand: string | null
    model: string | null
    productType: string | null
    quantity: number
    ratedPowerW: number | null
  }[]
}

/** DRAFT | PENDING_REVIEW | APPROVED | RETURNED; null là hợp đồng lập trước quy trình này */
export type TechnicalReviewStateView = {
  status: string | null
  round: number
  submittedAt: string | null
  reviewedAt: string | null
  reason: string | null
  /** Bản đã duyệt vẫn đúng với nội dung hiện tại */
  approvalCurrent: boolean
}

export type ContractTechnicalReviewView = {
  contractId: string
  contractNumber: string
  version: number
  status: string
  paymentPlan: string | null
  currency: string
  totalAmount: number
  installationTotal: number | null
  servicePackagesTotal: number | null
  installationWarrantyMonths: number | null
  /** JSON lưu sẵn, hình dạng không cố định */
  customer: unknown
  pricing: unknown
  technicalSurvey: SurveyConclusionView | null
  paymentTerms: { sequence: number; kind: string; amount: number; status: string; dueAt: string | null }[]
  warrantySchedule: ContractWarrantyScheduleView
  terms: string | null
  supplement: unknown
  review: TechnicalReviewStateView
  allowedActions: ContractReviewActionsView
  revision: number
  references: {
    quotationId: string
    quotationVersion: number
    surveyRequestId: string
    surveyReportId: string | null
    surveyVersion: number | null
  } | null
  estimatedProduction: PreSurveyEstimateView | null
  approvedConfiguration: ApprovedConfigurationView | null
}

/**
 * Quyền theo người đọc (kỹ thuật viên hay quản lý). Business V4: `canApprove` / `canReturn` luôn false (giữ cho bản cũ); nút lấy từ
 * `canSubmit` (hoàn tất để ký), `canReject`, `canCountersign`. Backend cũ không trả hai trường mới thì coi như false
 */
export type ContractReviewActionsView = {
  canSupplement: boolean
  canSubmit: boolean
  canApprove: boolean
  canReturn: boolean
  canReject?: boolean
  canCountersign?: boolean
}

/** GET /api/manager/contracts/technical-reviews */
export type TechnicalReviewSummaryView = {
  contractId: string
  contractNumber: string
  status: string
  technicalReviewStatus: string
  round: number
  submittedAt: string | null
  totalAmount: number
  currency: string
  revision: number
}

export type InAppSignatureView = {
  signatureId: string
  /** CUSTOMER | COMPANY */
  party: string
  signerRole: string
  signerUserId: string | null
  signatoryTitle: string | null
  method: string
  documentHash: string
  approvedRevision: number
  signatureFileSha256: string
  acceptanceStatementVersion: string
  signedAt: string
  signingSession: number
  /** VALID | WITHDRAWN */
  status: string
  withdrawnAt: string | null
  withdrawalReason: string | null
}

export type FinalDocumentView = {
  contractId: string
  /** PENDING | GENERATING | GENERATED | FAILED */
  status: string
  attempts: number
  lastError: string | null
  requestedAt: string
  lastAttemptAt: string | null
  generatedAt: string | null
  documentHash: string
  approvedRevision: number
  signingSession: number
  packageSha256: string | null
  pdfSha256: string | null
  pdfSizeBytes: number | null
  rendererVersion: string | null
  fileId: string | null
}

/** Nội dung được băm và ký; khoá lại khi khách ký. Web chỉ vẽ lại, không tự dựng hay tự băm */
export type SigningContentView = {
  format: string
  contractId: string
  contractNumber: string
  version: number
  approvedRevision: number
  signingSession: number
  canonicalHash: string | null
  warrantyScheduleFingerprint: string | null
  company: {
    legalName: string | null
    address: string | null
    taxCode: string | null
    phone: string | null
    email: string | null
  } | null
  customer: unknown
  technicalSurvey: SurveyConclusionView | null
  estimatedProduction: PreSurveyEstimateView | null
  configuration: ApprovedConfigurationView | null
  currency: string
  totalAmount: number
  installationTotal: number | null
  servicePackagesTotal: number | null
  pricing: unknown
  paymentObligations: { sequence: number; kind: string; amount: number }[]
  installationWarrantyMonths: number | null
  warrantySchedule: ContractWarrantyItemView[]
  terms: string | null
  supplement: unknown
  acceptanceStatementVersion: string
  disclaimer: string
}

/** GET .../signing của khách và nhân viên. Mọi lệnh ghi trả lại gói mới nhất */
export type SigningPackageView = {
  contractId: string
  contractNumber: string
  contractStatus: string
  /** NOT_READY | AWAITING_CUSTOMER_SIGNATURE | AWAITING_COMPANY_SIGNATURE | SIGNED_IN_APP | SIGNED_ON_PAPER */
  state: string
  documentHash: string | null
  approvedRevision: number | null
  statement: { version: string; text: string }
  blockers: string[]
  signatures: InAppSignatureView[]
  contract: ContractTechnicalReviewView
  disclaimer: string
  signingSession: number
  pendingResetRequest: { requestId: string; signingSession: number; requestedAt: string; reason: string } | null
  finalDocument: FinalDocumentView | null
  signingContent: SigningContentView | null
  signingContentFrozen: boolean
}

export type InstallationReadinessView = {
  projectId: string
  /** PENDING | APPROVED | REJECTED; null là công trình trước quy trình này */
  readinessStatus: string | null
  round: number
  decidedAt: string | null
  reason: string | null
  contractReady: boolean
  blockingItems: string[]
  checklist: {
    itemId: string
    code: string
    title: string
    isRequired: boolean
    status: string
    evidenceFileId: string | null
    note: string | null
    verifiedAt: string | null
  }[]
  revision: number
  contractTechnicalReviewStatus: string | null
  technicalSurvey: SurveyConclusionView | null
  missingAssessment: string[] | null
  reusableSurveyEvidence: { fileId: string; category: string; caption: string | null; addedAt: string }[] | null
  /** false: công trình cũ, không bị chặn bởi bước duyệt này */
  gated: boolean
}
