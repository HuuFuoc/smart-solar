import type { ContractWarrantyItemView } from '@/types/res/warrantyRes'

// Viết tay vì swagger chỉ khai "200 OK". Theo record C# của backend a36a92c: WarrantyDiagnosis, WarrantyEligibility,
// FailedRepairRefunds. Mọi kết luận bảo hành do backend tính; web chỉ hiển thị

/** MANUFACTURER | WARRANTY_EXTENSION | INSTALLATION_WORKMANSHIP | REPAIR_WORKMANSHIP | DISASTER_PROTECTION */
export type WarrantyCandidateView = {
  warrantyType: string
  /** ELIGIBLE | NOT_ELIGIBLE | REQUIRES_REVIEW */
  result: string
  policySnapshotId: string | null
  policyKey: string | null
  policyVersion: number | null
  warrantyStartsAt: string | null
  warrantyEndsAt: string | null
  withinPeriod: boolean | null
  faultCovered: boolean | null
  faultExcluded: boolean | null
  conditionsSatisfied: boolean | null
  reasonCodes: string[]
  explanation: string
  remedyScope: string[]
  missingConditions: string[]
  conditions: string | null
  exclusions: string | null
  sourceId: string | null
}

export type WarrantyEvaluationView = {
  assetId: string | null
  faultId: string
  faultCode: string
  faultName: string
  result: string
  warrantyType: string | null
  policySnapshotId: string | null
  warrantyStartsAt: string | null
  warrantyEndsAt: string | null
  withinPeriod: boolean | null
  faultCovered: boolean | null
  conditionsSatisfied: boolean | null
  reasonCodes: string[]
  explanation: string
  remedyScope: string[]
  missingConditions: string[]
  candidates: WarrantyCandidateView[]
  incidentAt: string
  evaluatedAt: string
}

export type ServiceItemDiagnosisView = {
  itemId: string
  assetId: string | null
  description: string
  faultCode: string | null
  /** CLASSIFIED | UNRESOLVED | CORRECTION_REQUIRED; null là hạng mục ghi trước quy trình này */
  diagnosisState: string | null
  diagnosisReviewNote: string | null
  observedCondition: string | null
  diagnosedCause: string | null
  coverage: string
  status: string
  /** ON_SITE | OFF_SITE | REPLACEMENT */
  repairMethod: string | null
  repairMethodApproved: boolean
  eligibilityResult: string | null
  eligibilityWarrantyType: string | null
  evaluation: WarrantyEvaluationView | null
  repairWarrantyMonths: number | null
  repairWarrantyStartsAt: string | null
  repairWarrantyEndsAt: string | null
  requiredRemedies: string[] | null
  payableRemedies: string[] | null
}

export type AssetWarrantyContextView = {
  assetId: string
  assetType: string
  manufacturer: string
  model: string
  serialNumber: string | null
  quantity: number
  status: string
  positionCode: string | null
  replacesAssetId: string | null
  replacedByAssetId: string | null
  warrantyMonths: number | null
  warrantyStartsAt: string | null
  warrantyEndsAt: string | null
  contractWarrantyState: string
  contractWarranty: ContractWarrantyItemView | null
  warrantyExtensions: { subscriptionId: string; startsAt: string; endsAt: string }[]
  repairWarranties: {
    requestId: string
    itemId: string
    assetId: string | null
    faultCode: string | null
    startsAt: string
    endsAt: string
    policySnapshotId: string | null
    completedScope: string | null
  }[]
  offSiteStatus: string | null
}

export type VisitWarrantyContextView = {
  visitId: string
  requestId: string
  requestNumber: string
  requestKind: string
  requestStatus: string
  incidentAt: string
  projectId: string
  contractId: string
  handoverAt: string | null
  installationWarrantyEndsAt: string | null
  withinInstallationWarranty: boolean
  warrantyScheduleState: string
  installationWarranty: ContractWarrantyItemView | null
  assets: AssetWarrantyContextView[]
  disasterClaim: { claimId: string; status: string; disasterType: string } | null
  items: ServiceItemDiagnosisView[]
}

export type RepairWarrantyView = {
  itemId: string
  assetId: string | null
  faultCode: string | null
  description: string
  completedScope: string | null
  months: number | null
  startsAt: string | null
  endsAt: string | null
  policy: ContractWarrantyItemView | null
}

export type RefundView = {
  refundId: string
  /** APPROVED (chờ chuyển tiền) | PENDING_APPROVAL | REFUNDED | REJECTED */
  status: string
  serviceItemId: string | null
  quotationId: string | null
  requestId: string | null
  paymentAttemptId: string | null
  paidAmount: number
  refundAmount: number | null
  reason: string
  createdAt: string
  refundedAt: string | null
  refundReference: string | null
  evidenceFileId: string | null
  revision: number
}
