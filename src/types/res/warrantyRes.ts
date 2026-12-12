// Viết tay vì swagger chỉ khai "200 OK". Theo record C# của backend a36a92c (Modules.Warranty, CustomerContracts): cấu hình
// Business V3, uỷ quyền ký, danh mục lỗi, chính sách bảo hành, bảng bảo hành chụp vào hợp đồng

/** Một mục kiểm tra; `detail` là câu tiếng Anh của backend */
export type ReadinessCheckView = { code: string; ready: boolean; detail: string | null }

/** GET /api/admin/business-v3/readiness (quản trị, quản lý) */
export type BusinessV3ReadinessView = {
  configurationReady: boolean
  checks: ReadinessCheckView[]
  /** Đã từng ghi được kho tệp / tạo được PDF chưa; không tính vào configurationReady */
  operational: ReadinessCheckView[]
  activeSignatories: number
  activeFaultCodes: number
  activeFaultCodesByScope: Record<string, number>
  productsWithoutActivePolicy: { productId: string; sku: string | null; name: string; productType: string }[]
  /** "KEY vN" */
  policiesWithoutActiveCoveredFault: string[]
}

export type SignatoryView = {
  signatoryId: string
  userId: string
  title: string
  mandateReference: string | null
  authorizedByUserId: string
  authorizedAt: string
  revokedAt: string | null
  revokeReason: string | null
}

/** PANEL | INVERTER | BATTERY | METER | INSTALLATION */
export type DiagnosticFaultView = {
  faultId: string
  code: string
  name: string
  description: string | null
  appliesTo: string[]
  diagnosticConditions: string | null
  isActive: boolean
  revision: number
  createdAt: string
  updatedAt: string
}

export type PolicyFaultView = {
  faultId: string
  code: string
  name: string
  description: string | null
  /** COVERED | EXCLUDED */
  treatment: string
  faultIsActive: boolean
  /** Lỗi được bảo hành mà hãng đổi mới trong thời hạn đổi mới */
  replacementEligible?: boolean
}

export type WarrantyPolicyView = {
  policyId: string
  policyKey: string
  version: number
  /** MANUFACTURER | INSTALLATION_WORKMANSHIP | REPAIR_WORKMANSHIP */
  category: string
  productId: string | null
  provider: string
  providerName: string | null
  durationMonths: number
  startRule: string
  conditions: string | null
  exclusions: string | null
  requiredEvidence: string | null
  remedyScope: string[]
  sourceReference: string
  /** DRAFT | ACTIVE | RETIRED */
  status: string
  faults: PolicyFaultView[]
  createdAt: string
  updatedAt: string
  activatedAt: string | null
  retiredAt: string | null
  revision: number
  /**
   * LEGACY_REMEDY_SCOPE: bản trước 12/12/2026, đổi mới theo phạm vi miễn phí cũ, không có thời hạn riêng; INDEPENDENT: có thời hạn
   * và lỗi được đổi ghi rõ. null thời hạn = không đổi mới miễn phí
   */
  replacementTermsModel?: string | null
  replacementDurationMonths?: number | null
  replacementConditions?: string | null
  replacementExclusions?: string | null
}

export type SnapshotFaultView = {
  faultId: string
  code: string
  name: string
  description: string | null
  treatment: string
  replacementEligible?: boolean
}

/** Điều khoản bảo hành của một dòng, chụp vào hợp đồng lúc gửi duyệt kỹ thuật; không đổi theo danh mục về sau */
export type ContractWarrantyItemView = {
  warrantyItemId: string
  lineKey: string
  lineNumber: number | null
  productId: string | null
  sku: string | null
  name: string
  manufacturer: string | null
  model: string | null
  productType: string | null
  quantity: number
  category: string
  /** SNAPSHOTTED | POLICY_MISSING */
  status: string
  policyId: string | null
  policyKey: string | null
  policyVersion: number | null
  provider: string | null
  providerName: string | null
  durationMonths: number | null
  startRule: string | null
  conditions: string | null
  exclusions: string | null
  requiredEvidence: string | null
  remedyScope: string[]
  sourceReference: string | null
  coveredFaults: SnapshotFaultView[]
  excludedFaults: SnapshotFaultView[]
  /** Hợp đồng ký trước 12/12/2026 không có các ô này */
  replacementTermsModel?: string | null
  replacementDurationMonths?: number | null
  replacementConditions?: string | null
  replacementExclusions?: string | null
  replacementEligibleFaults?: SnapshotFaultView[] | null
}

/** NOT_RECORDED: hợp đồng cũ hoặc chưa gửi duyệt; INCOMPLETE: có dòng thiếu chính sách; COMPLETE */
export type ContractWarrantyScheduleView = {
  state: string
  items: ContractWarrantyItemView[]
  missingPolicyLines: string[]
}
