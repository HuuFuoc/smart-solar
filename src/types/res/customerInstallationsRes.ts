// Viết tay vì swagger của tag CustomerInstallations chỉ khai "200 OK". Theo record C# của Modules.Installations
// (InstallationCustomerView, InstallationEvidenceFileView, InstallationEvidenceUrlView, HandoverView)
// Giờ trả về kèm +07:00. Khách không bao giờ thấy checklist, nhật ký hay id của kỹ thuật viên
import type { IotMeasuredMonitoringView } from '@/types/res/iotMonitoringRes'

export type InstallationStatus =
  | 'PENDING_ASSIGNMENT'
  | 'PENDING_TECHNICIAN_ACCEPTANCE'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'PENDING_CUSTOMER_ACCEPTANCE'
  | 'REWORK_REQUIRED'
  | 'COMPLETED'
  | 'CANCELLED'
  | (string & {})

/** Kết quả của một lần nghiệm thu (khác giá trị `decision` gửi lên: ACCEPT / REQUEST_REWORK) */
export type AcceptanceDecision = 'PENDING' | 'ACCEPTED' | 'REWORK_REQUESTED' | (string & {})

export type AssetType = 'PANEL' | 'INVERTER' | 'BATTERY' | 'METER' | 'OTHER' | (string & {})

/** Ảnh thi công trong view dự án, chỉ có id. Muốn xem ảnh thì gọi .../evidence và .../evidence/{id}/url */
export type EvidenceView = {
  evidenceId: string
  fileId: string
  round: number
  caption: string | null
  /** Format: date-time */
  addedAt: string
}

export type AcceptanceView = {
  round: number
  /** Format: date-time, lúc kỹ thuật viên gửi báo cáo hoàn thành */
  requestedAt: string
  completionReport: string
  decision: AcceptanceDecision
  decidedAt: string | null
  reason: string | null
  /** CUSTOMER, STAFF (quản lý trả lại để sửa) hoặc null khi còn chờ */
  decidedBy: 'CUSTOMER' | 'STAFF' | (string & {}) | null
}

export type AssetView = {
  assetId: string
  assetType: AssetType
  productId: string | null
  manufacturer: string
  model: string
  /** null khi dòng là một lô ghi theo số lượng */
  serialNumber: string | null
  positionCode: string | null
  warrantyMonths: number | null
  /** Số thiết bị của dòng: 1 với thiết bị có serial, số đã đếm với lô */
  quantity: number
  registeredAt: string | null
}

/** Chênh lệch giữa thiết bị trong hợp đồng và thiết bị đã lắp (EquipmentDifference) */
export type EquipmentDifference = {
  productId: string
  productType: string
  name: string | null
  contractedQuantity: number
  installedQuantity: number
}

export type InstallationApprovalStep = {
  actorUserId: string | null
  reason: string | null
  at: string
}

export type EquipmentComparisonView = {
  status:
    | 'MATCHES'
    | 'NOT_COMPARABLE'
    /** 9b9a1c5: công trình đang mở mà thiết bị khác hợp đồng; không duyệt thay được */
    | 'CONTRACT_MISMATCH'
    /** Chỉ công trình đã bàn giao theo lần duyệt trước 14/12 */
    | 'SUBSTITUTION_APPROVED'
    | 'NOT_CHECKED_AT_HANDOVER'
    | (string & {})
  differences: EquipmentDifference[]
  fingerprint: string
  managerApproval: InstallationApprovalStep | null
  customerApproval: InstallationApprovalStep | null
}

/** EQUIPMENT: tấm pin, inverter, pin lưu trữ, đồng hồ (ghi thành thiết bị). MATERIAL: cáp, đầu nối, khung... (ghi số đã dùng) */
export type TrackingKind = 'EQUIPMENT' | 'MATERIAL' | (string & {})

/** Một sản phẩm của báo giá đã ký, so với số đã lắp (thiết bị) hoặc số đã dùng (vật tư). Số lượng có tới 3 số lẻ */
export type ContractedEquipmentItemView = {
  lineNumbers: number[]
  productId: string
  sku: string | null
  name: string
  brand: string | null
  model: string | null
  productType: string
  assetType: string
  unit: string
  contractedQuantity: number
  installedQuantity: number
  remainingQuantity: number
  excessQuantity: number
  warrantyMonths: number | null
  inCatalog: boolean
  registrable: boolean
  /** PRODUCT_NOT_IN_CATALOG, FRACTIONAL_QUANTITY hoặc RECORDED_AS_MATERIAL; null khi ghi được thành thiết bị */
  registrationLimitation: string | null
  /** Tên giữ để tương thích; từ 9b9a1c5 là "lệch hợp đồng thì chặn báo cáo hoàn thành" (tấm pin, inverter, pin lưu trữ, đồng hồ) */
  approvalRelevant: boolean
  trackingKind: TrackingKind
  /** Vật tư: 0 là đã ghi không dùng, null là chưa ghi */
  actualQuantity: number | null
  quantityDifference: number | null
  /** Bản ghi vật tư để sửa / bỏ; null với thiết bị và vật tư chưa ghi */
  materialUsageId: string | null
  actualRecordedAt: string | null
}

/** Thiết bị đã lắp không có trong hợp đồng, gộp theo sản phẩm */
export type UncontractedAssetView = {
  productId: string | null
  assetType: string
  manufacturer: string
  model: string
  installedQuantity: number
  assetIds: string[]
}

/** Vật tư phát sinh ngoài hợp đồng đã ghi */
export type UncontractedMaterialView = {
  materialUsageId: string
  productId: string
  sku: string | null
  name: string
  productType: string
  unit: string
  actualQuantity: number
  recordedAt: string
  updatedAt: string
}

/** Dòng báo giá không phải thiết bị hay vật tư: dịch vụ (SERVICE) hoặc dòng gõ tay (NO_CATALOG_PRODUCT) */
export type ExcludedQuotationLineView = {
  lineNumber: number
  name: string
  unit: string
  quantity: number
  reason: string
}

/**
 * GET .../contracted-equipment (kỹ thuật viên phụ trách, hoặc quản lý / quản trị chỉ đọc) và kết quả của lệnh ghi vật tư.
 * `modifyBlockedReason` là mã lỗi một lệnh ghi sẽ nhận lúc này (FORBIDDEN với quản lý / quản trị)
 */
export type ContractedEquipmentView = {
  projectId: string
  contractId: string
  contractNumber: string
  quotationId: string
  quotationVersion: number
  quoteNumber: string
  projectStatus: InstallationStatus
  revision: number
  canModifyAssets: boolean
  modifyBlockedReason: string | null
  items: ContractedEquipmentItemView[]
  uncontracted: UncontractedAssetView[]
  excludedLines: ExcludedQuotationLineView[]
  comparison: EquipmentComparisonView
  uncontractedMaterials?: UncontractedMaterialView[] | null
}

/** GET /api/customers/me/installation-projects(/{projectId}) và kết quả của POST .../acceptance */
export type InstallationCustomerView = {
  projectId: string
  contractId: string
  status: InstallationStatus
  /** null khi chưa xếp kỹ thuật viên hoặc đã huỷ */
  scheduledStartsAt: string | null
  scheduledEndsAt: string | null
  /** Chỉ có khi kỹ thuật viên đã nhận việc */
  technicianName: string | null
  startedAt: string | null
  acceptanceRequestedAt: string | null
  completedAt: string | null
  handoverAt: string | null
  cancelledAt: string | null
  currentRound: number
  revision: number
  evidence: EvidenceView[]
  assets: AssetView[]
  acceptances: AcceptanceView[]
  /** Thiết bị đã lắp so với hợp đồng; null với dự án cũ */
  equipment: EquipmentComparisonView | null
}

/** Sản lượng dự kiến theo mô phỏng khách chọn trước khi lắp, không phải số đo */
export type SimulatedProductionView = {
  simulationId: string
  selectedAt: string
  algorithmVersion: string
  energyStatus: string
  panelCount: number
  installedCapacityKwp: number
  annualEnergyKwh: number | null
  specificYieldKwhPerKwpYear: number | null
}

/**
 * GET .../energy-monitoring (khách: công trình của mình; quản lý, quản trị: mọi công trình). `dataSource` luôn SIMULATED: nguồn của
 * khối `simulated` (null khi không có mô phỏng đã chọn). Từ backend 7d27054 có thêm số đo của thiết bị IoT đang gắn: `measured`
 * (null khi công trình không có thiết bị), `measuredDataAvailable` true khi thiết bị đang gắn đã có số đo và không bị khoá.
 * Hai trường mới để tuỳ chọn vì backend cũ không trả
 */
export type EnergyMonitoringView = {
  projectId: string
  projectStatus: string
  handoverAt: string | null
  dataSource: string
  measuredDataAvailable: boolean
  /** MEASURED_DATA_AVAILABLE | NO_MEASURED_DATA | SIMULATION_UNAVAILABLE */
  status: string
  simulated: SimulatedProductionView | null
  alerts: string[]
  alertsStatus: string
  notice: string
  /** IOT_DEVICE khi công trình có thiết bị đang gắn */
  measuredDataSource?: string | null
  measured?: IotMeasuredMonitoringView | null
}

/** GET .../evidence. downloadable=false: tệp không còn VERIFIED, không được xin URL (contentType, sizeBytes, sha256 null) */
export type InstallationEvidenceFileView = {
  evidenceId: string
  round: number
  caption: string | null
  addedAt: string
  contentType: string | null
  sizeBytes: number | null
  fileName: string
  sha256: string | null
  downloadable: boolean
}

export type EvidenceDisposition = 'inline' | 'attachment'

/** GET .../evidence/{evidenceId}/url. URL ký sẵn sống mặc định 300 giây: dùng ngay, không lưu lại */
export type InstallationEvidenceUrlView = {
  evidenceId: string
  url: string
  /** Format: date-time (UTC) */
  expiresAt: string
  disposition: EvidenceDisposition
  contentType: string
  fileName: string
}

export type HandoverAssetView = {
  assetType: AssetType
  productId: string | null
  manufacturer: string
  model: string
  serialNumber: string | null
  positionCode: string | null
  warrantyMonths: number | null
  /** Format: date (YYYY-MM-DD), tính từ ngày bàn giao theo giờ Việt Nam */
  warrantyEndsOn: string | null
  quantity: number
}

/** GET .../handover, chỉ khi dự án COMPLETED (trước đó 409 INSTALLATION_NOT_HANDED_OVER) */
export type HandoverView = {
  projectId: string
  contractId: string
  handoverAt: string
  technicianName: string | null
  assets: HandoverAssetView[]
  evidence: EvidenceView[]
  acceptances: AcceptanceView[]
}
