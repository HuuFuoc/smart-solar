import type { InstalledAssetView } from '@/types/res/customerAfterSalesRes'

// Viết tay theo record C# của backend 0ff75df (AfterSalesViews.cs, EquipmentPickupHandlers.cs): phiếu nhận thiết bị mang đi
// sửa / bảo hành, kiểm serial, tách một thiết bị khỏi lô, tra cứu thiết bị của nhân viên

/** PENDING_ACKNOWLEDGEMENT: chờ khách xác nhận; CONFIRMED: khách đã xác nhận, thiết bị đã rời công trình; CANCELLED: kỹ thuật viên rút phiếu */
export type PickupReceiptStatus = 'PENDING_ACKNOWLEDGEMENT' | 'CONFIRMED' | 'CANCELLED' | (string & {})

/** UNDER_REPAIR: đang ở nơi sửa; RETURNED: thiết bị cũ đã lắp lại; REPLACED: đã lắp thiết bị thay thế; CANCELLED: phiếu bị rút */
export type PickupItemStatus = 'UNDER_REPAIR' | 'RETURNED' | 'REPLACED' | 'CANCELLED' | (string & {})

/** REPAIRED | NOT_REPAIRED | REPLACED_BY_MANUFACTURER (đặt khi quản lý duyệt thiết bị thay thế) */
export type RepairOutcome = 'REPAIRED' | 'NOT_REPAIRED' | 'REPLACED_BY_MANUFACTURER' | (string & {})

/** COMPANY_WORKSHOP | MANUFACTURER | SERVICE_CENTER */
export type RepairDestination = 'COMPANY_WORKSHOP' | 'MANUFACTURER' | 'SERVICE_CENTER' | (string & {})

/** Thiết bị thay thế quản lý đã duyệt; `approvedByUserId` null ở bản của khách */
export type PickupReplacementView = {
  manufacturer: string
  model: string
  serialNumber: string
  specifications: string | null
  reason: string
  evidenceId: string
  approvedByUserId: string | null
  approvedAt: string
}

export type PickupItemView = {
  pickupItemId: string
  assetId: string
  serviceItemId: string
  manufacturer: string
  model: string
  originalSerialNumber: string
  physicalCondition: string
  reportedFault: string
  equipmentPhotoEvidenceId: string
  serialLabelEvidenceId: string
  status: PickupItemStatus
  /** "Đang bảo hành" / "Đang sửa chữa" khi thiết bị đang ở nơi sửa (khách đã xác nhận phiếu), không thì null */
  label: string | null
  coverage: string
  repairOutcome: RepairOutcome | null
  receivedBackAt: string | null
  progressNote: string | null
  replacement: PickupReplacementView | null
  returnedSerialNumber: string | null
  returnPhotoEvidenceId: string | null
  returnSerialLabelEvidenceId: string | null
  reinstalledAt: string | null
  replacementAssetId: string | null
  replacementRequiredAt: string | null
  outcomeEvidenceId: string | null
  originalDisposition: string | null
  /**
   * AWAITING_REPLACEMENT_DEVICE (được đổi, chờ thiết bị) | FINANCIAL_ELIGIBILITY_UNRESOLVED (thay có tính tiền, chờ khách đồng ý / trả)
   * | RESOLUTION_REQUIRED (chờ quản lý quyết định)
   */
  replacementBlocker: string | null
  // Trả thiết bị về công trình (backend 45e0452). replacementRequiredAt ở trên chỉ còn là lịch sử
  /** WARRANTY | PURCHASED */
  replacementFunding?: string | null
  replacementEligibilityResult?: string | null
  /** LEGACY_REMEDY_SCOPE | INDEPENDENT_REPLACEMENT_POLICY */
  replacementBasis?: string | null
  unrepairedReturnAuthorizedAt?: string | null
  unrepairedReturnReason?: string | null
  /** Thiết bị (đã sửa, thay thế hoặc trả nguyên trạng) đã về công ty, sẵn sàng trả */
  returnReadyAt?: string | null
  returnBookedAt?: string | null
  returnPreferredStartsAt?: string | null
  /** Nhiều thiết bị cùng một lần hẹn trả có chung mã này */
  returnBookingId?: string | null
  /** Đã giao lại thiết bị không sửa được (không lắp lại: reinstalledAt vẫn null) */
  handedBackAt?: string | null
  returnAcknowledgedAt?: string | null
  /** REPAIRED_ORIGINAL | REPLACEMENT | UNREPAIRED_ORIGINAL | null */
  returnKind?: string | null
  canBookReturn?: boolean
  /** Khách phải xác nhận đã nhận lại thiết bị không sửa được */
  returnReceiptConfirmationRequired?: boolean
  /** Lần mua thiết bị thay thế mới nhất của thiết bị này (hợp đồng mới, backend eaea35b); null khi chưa mở */
  replacementPurchase?: ReplacementPurchaseFact | null
}

/**
 * Theo dõi mua thiết bị thay thế (ReplacementPurchaseFact): kỹ thuật viên mở từ buổi trả thiết bị không sửa được, đi theo quy trình hợp
 * đồng lắp đặt mới (hợp đồng B). Bước chưa tới thì null. Hợp đồng gốc (A) giữ nguyên
 */
export type ReplacementPurchaseFact = {
  surveyRequestId: string
  /** null khi mở tại công trình (backend 9bff5a9); không dùng làm khoá hay tham số đường dẫn */
  pickupItemId: string | null
  serviceRequestId: string
  /** Trạng thái yêu cầu khảo sát, viết như backend (vd. Scheduled) */
  surveyRequestStatus: string | null
  appointmentId: string | null
  appointmentTechnicianUserId: string | null
  appointmentStatus: string | null
  quotationId: string | null
  quotationStatus: string | null
  contractId: string | null
  contractNumber: string | null
  contractStatus: string | null
  openedAt: string
  /** Thiết bị và hạng mục của lần mua (backend 9bff5a9); bản cũ không có */
  assetId?: string | null
  serviceItemId?: string | null
  /** Lần mua còn mở (chưa rút, chưa đóng); bản cũ không có */
  isOpen?: boolean
  /** Biên bản khảo sát riêng của lần mua (backend dc7dc5a: kế thừa biên bản gốc lúc mở) và trạng thái của nó */
  surveyReportId?: string | null
  surveyReportStatus?: string | null
  /**
   * Lần mua mở trước backend dc7dc5a mà biên bản còn chờ lịch khảo sát cũ: kỹ thuật viên của lịch đó dùng lại biên bản gốc
   * (replacement-compatibility). false với mọi lần mua mới: sang báo giá bằng `surveyRequestId`
   */
  awaitsSurvey?: boolean
}

/**
 * POST …/visits/{visitId}/pickup-items/{pickupItemId}/replacement-purchase (ReplacementPurchaseView): lần mua mở từ buổi trả thiết bị.
 * `created` false khi thiết bị đã có lần mua đang mở (từ đây hoặc tại công trình). `appointmentId` null với lần mua mới (backend dc7dc5a)
 */
export type PickupReplacementPurchaseView = {
  surveyRequestId: string
  appointmentId: string | null
  created: boolean
  originServiceRequestId: string
  originPickupItemId: string | null
  originalAssetId: string
  originalSerialNumber: string | null
  originalContractId: string
  propertySiteId: string
  surveyReportId?: string | null
  surveyRequestStatus?: string | null
}

/** Phiếu nhận thiết bị: GET của khách / kỹ thuật viên / quản lý và mọi lệnh ghi trên phiếu đều trả view này */
export type PickupReceiptView = {
  receiptId: string
  receiptNumber: string
  requestId: string
  requestNumber: string
  visitId: string
  customerUserId: string
  projectId: string
  propertySiteId: string
  siteAddress: string | null
  technicianUserId: string
  technicianName: string | null
  /** WARRANTY khi mọi hạng mục là bảo hành, không thì REPAIR */
  purpose: string
  destinationType: RepairDestination
  destinationName: string
  manufacturerReference: string | null
  expectedReturnAt: string | null
  notes: string | null
  status: PickupReceiptStatus
  pickedUpAt: string
  technicianAcknowledgedAt: string
  customerAcknowledgedAt: string | null
  customerAcknowledgementNote: string | null
  cancelledAt: string | null
  cancellationReason: string | null
  itemCount: number
  /** Gửi lại khi quản lý cập nhật theo dõi (expectedRevision) */
  revision: number
  items: PickupItemView[]
}

/** MATCH: thiết bị của công trình này; OTHER_INSTALLATION: của công trình khác; NOT_REGISTERED: chưa có trong hệ thống */
export type SerialCheckResult = 'MATCH' | 'OTHER_INSTALLATION' | 'NOT_REGISTERED' | (string & {})

export type SerialCheckView = {
  result: SerialCheckResult
  serialNumber: string
  asset: InstalledAssetView | null
}

/** Thiết bị vừa tách khỏi lô và phần còn lại của lô (null khi đã tách tới chiếc cuối) */
export type IdentifiedDeviceView = {
  device: InstalledAssetView
  remainingLot: InstalledAssetView | null
}

/** GET /api/staff/equipment: một dòng thiết bị đã lắp (chỉ đọc) */
export type EquipmentRecordView = {
  assetId: string
  productId: string | null
  productName: string | null
  assetType: string
  manufacturer: string
  model: string
  serialNumber: string | null
  quantity: number
  positionCode: string | null
  projectId: string
  contractId: string
  contractNumber: string
  customerUserId: string
  customerName: string | null
  propertySiteId: string
  registeredAt: string
  handoverAt: string | null
  warrantyMonths: number | null
  warrantySource: string | null
  warrantyStartsAt: string | null
  warrantyEndsAt: string | null
  status: string
  offSiteStatus: string | null
  replacesAssetId: string | null
  replacedByAssetId: string | null
  serviceRequestId: string | null
}

export type EquipmentPage = {
  items: EquipmentRecordView[]
  page: number
  pageSize: number
  totalItems: number
  totalPages: number
}
