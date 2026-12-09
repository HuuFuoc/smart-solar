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
  /** AWAITING_REPLACEMENT_DEVICE | FINANCIAL_ELIGIBILITY_UNRESOLVED khi sửa không được mà chưa duyệt thiết bị thay */
  replacementBlocker: string | null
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
