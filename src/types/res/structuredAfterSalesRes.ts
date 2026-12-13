import type { ContractWarrantyItemView } from '@/types/res/warrantyRes'

// Viết tay vì swagger chỉ khai "200 OK". Theo record C# của backend a36a92c: WarrantyDiagnosis, WarrantyEligibility (phần hoàn
// tiền bỏ từ 41c6517). Mọi kết luận bảo hành do backend tính; web chỉ hiển thị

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
  /** ELIGIBLE | NOT_ELIGIBLE | REQUIRES_REVIEW | null (backend 45e0452) */
  replacementEligibilityResult?: string | null
  replacementEvaluation?: ReplacementEvaluationView | null
  /** Kết quả xét quyền tự động (9b9a1c5): DECIDED | INSUFFICIENT_INFORMATION | DIAGNOSIS_UNRESOLVED | AWAITING_CLAIM_DECISION | LEGACY_DECISION_REQUIRED */
  entitlementOutcome?: string | null
  /** Thông tin còn thiếu, câu của backend ("MANUFACTURER: EVIDENCE: Ảnh thiết bị…") */
  missingInformation?: string[] | null
}

/** POST /api/manager/after-sales/requests/{id}/entitlement-evaluation: kết quả xét lại của từng hạng mục chưa chốt */
export type ItemEntitlementOutcome = {
  itemId: string
  outcome: string
  coverage: string | null
  explanation: string | null
  reasons: string[]
  missingInformation: string[]
}

/**
 * Đánh giá đổi mới miễn phí của backend (ReplacementEligibility). Ngày tính từ ngày bắt đầu bảo hành gốc. Quản lý vẫn phải duyệt
 * thiết bị thay thật; `basis` LEGACY_REMEDY_SCOPE là hợp đồng cũ, INDEPENDENT_REPLACEMENT_POLICY là điều khoản đổi mới riêng
 */
export type ReplacementEvaluationView = {
  result: string
  reasonCodes: string[]
  explanation: string
  policySnapshotId: string | null
  replacementDurationMonths: number | null
  replacementStartsAt: string | null
  replacementEndsAt: string | null
  withinReplacementPeriod: boolean | null
  faultReplacementEligible: boolean | null
  replacementConditions: string | null
  replacementExclusions: string | null
  missingConditions: string[]
  incidentAt: string
  evaluatedAt: string
  basis: string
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
  /** Bản của yêu cầu, gửi lại làm expectedRevision khi kỹ thuật viên ghi thông tin kiểm tra (9b9a1c5) */
  requestRevision?: number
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
