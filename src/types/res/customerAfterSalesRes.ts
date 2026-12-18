import type { PickupReceiptView } from '@/types/res/equipmentPickupRes'

// Viết tay vì swagger của tag CustomerAfterSales chỉ khai "200 OK". Theo record C# của backend `main` (6025bc1):
// Modules.AfterSales (PackageView, SubscriptionView, EntitlementView, PurchaseView, ServiceRequestView, WarrantyView)
// và Modules.Payments (PaymentAttemptView)
// Giờ trả về kèm +07:00, tiền là số nguyên VND

/** ServicePackageKinds. Truyền vào `kind` của GET .../packages để lọc */
export type ServicePackageKind = 'MAINTENANCE' | 'DISASTER_PROTECTION' | (string & {})

/** DisasterTypes */
export type DisasterType = 'STORM' | 'FLOOD' | 'LIGHTNING' | (string & {})

/** SubscriptionStatuses */
export type SubscriptionStatus =
  | 'AWAITING_PAYMENT'
  | 'CHECKOUT_EXPIRED'
  | 'PAID'
  | 'ACTIVE'
  | 'EXPIRED'
  | 'CANCELLATION_REQUESTED'
  | 'CANCELLED'
  | (string & {})

/** PaymentStatuses của một lần thanh toán PayOS */
export type PaymentAttemptStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'FAILED'
  | 'REVIEW_REQUIRED'
  | 'REFUND_REQUIRED'
  | (string & {})

/**
 * PackagePricingUnits (backend 763cb0b). PER_PANEL: `price` là giá một tấm pin; PER_INSTALLATION_LEGACY: một giá cho cả công trình
 * (mọi gói tạo trước 25/11/2026). Cố định từ lúc tạo gói
 */
export type PricingUnit = 'PER_PANEL' | 'PER_INSTALLATION_LEGACY' | (string & {})

/** CoverageScopes: kỳ gói bảo vệ cả công trình (gói cũ) hay chỉ các tấm pin được phân bổ */
export type CoverageScope = 'INSTALLATION' | 'PANEL' | (string & {})

/**
 * GET /api/customers/me/after-sales/packages: gói đang bán (backend chỉ trả gói isActive), cả hai đơn vị tính.
 * GET /api/technician/service-packages?kind=: chỉ gói PER_PANEL đang bán, để kỹ thuật viên gắn vào báo giá lắp đặt
 */
export type PackageView = {
  packageId: string
  kind: ServicePackageKind
  name: string
  description: string | null
  price: number
  durationMonths: number
  /** Chỉ gói MAINTENANCE: các tháng có lượt bảo trì */
  /** Bản chụp lịch của gói MAINTENANCE cũ (bảo trì định kỳ đã ngừng, backend a82c8bb); rỗng với gói khác */
  visitMonths: number[]
  /** Chỉ gói DISASTER_PROTECTION */
  coveredDisasterTypes: DisasterType[]
  /** Phần trăm chi phí sửa chữa được hỗ trợ, 0 < x ≤ 100 */
  coveragePercent: number | null
  perIncidentLimit: number | null
  termLimit: number | null
  isActive: boolean
  revision: number
  /** Ảnh bìa (link https tuyệt đối); null khi gói không có ảnh */
  imageUrl: string | null
  /**
   * Backend 763cb0b (luôn có). Máy chủ cũ không trả trường này: đọc qua `pricingUnitOf` để coi là gói theo hệ thống. Lượt bảo trì và
   * hạn mức thiên tai luôn tính theo kỳ, không nhân với số tấm pin
   */
  pricingUnit: PricingUnit
}

/** Tấm pin (một dòng thiết bị đã lắp) được một kỳ gói PANEL bảo vệ, kèm số đơn vị được phân bổ (CoverageAllocationView) */
export type CoverageAllocationView = {
  allocationId: string
  assetId: string
  /** Tấm có serial là 1; lô ghi theo số lượng là số tấm của lô được bảo vệ */
  unitCount: number
  manufacturer: string
  model: string
  serialNumber: string | null
  isLot: boolean
  /** ACTIVE, REPLACED…; tấm đã thay vẫn giữ dòng phân bổ làm lịch sử. UNKNOWN khi không còn đọc được thiết bị */
  assetStatus: string
}

/** Đơn vị của một tấm pin (hoặc một lô) theo loại gói: đã được giữ bởi kỳ khác, còn mua được */
export type PanelUnitsView = {
  kind: ServicePackageKind
  heldUnits: number
  availableUnits: number
}

/** Một dòng tấm pin đang hoạt động của công trình (PanelAssetView) */
export type PanelAssetView = {
  assetId: string
  manufacturer: string
  model: string
  serialNumber: string | null
  /** Lô ghi theo số lượng, không có serial từng tấm */
  isLot: boolean
  /** Số tấm của dòng: 1 với tấm có serial */
  quantity: number
  positionCode: string | null
  coverage: PanelUnitsView[]
  /** Tấm đang được mang đi sửa, vẫn mua gói được nhưng phải đọc và đồng ý bản công bố (backend eaea35b); null khi đang ở công trình */
  offSite?: OffSiteDisclosure | null
}

/**
 * Tình trạng một tấm pin đang mang đi sửa (OffSiteDisclosure). `message` là câu cảnh báo tiếng Việt backend soạn, hiện nguyên văn.
 * `expectedReturnAt` chỉ có khi đã ghi, không bao giờ là ước tính
 */
export type OffSiteDisclosure = {
  assetId: string
  productName: string | null
  manufacturer: string | null
  model: string | null
  serialNumber: string | null
  contractNumber: string | null
  receiptNumber: string | null
  collectedAt: string
  /** MANUFACTURER | WORKSHOP | SERVICE_CENTER… */
  destinationType: string | null
  destinationName: string | null
  /** AWAITING_PICKUP_ACKNOWLEDGEMENT | UNDER_REPAIR | REPAIRED_AWAITING_RETURN */
  repairStatus: string | null
  /** null | REPAIRED */
  latestOutcome: string | null
  expectedReturnAt: string | null
  resultUnknown: boolean
  message: string | null
}

/**
 * POST …/contracts/{contractId}/package-disclosures (PackageDisclosureView). Chỉ liệt kê các tấm đã chọn đang mang đi sửa; không có tấm
 * nào thì `devices` rỗng, `disclosureToken` null, `acknowledgementRequired` false. Token đổi khi tình trạng tấm hay lựa chọn đổi
 */
export type PackageDisclosureView = {
  contractId: string
  contractNumber: string | null
  devices: OffSiteDisclosure[]
  version: string | null
  disclosureToken: string | null
  acknowledgementStatement: string | null
  acknowledgementRequired: boolean
}

/** 201 của POST …/package-disclosures/acknowledgements: dùng một lần, cho đúng các tấm này, trong 24 giờ */
export type PackageDisclosureAcknowledgementView = {
  acknowledgementId: string
  contractId: string
  assetIds: string[]
  disclosureToken: string
  acknowledgedAt: string
  expiresAt: string
  consumed: boolean
}

/** Sức chứa mua thêm của một loại gói (KindCapacityView) */
export type KindCapacityView = {
  kind: ServicePackageKind
  activePanelUnits: number
  heldUnits: number
  /** Số tấm còn mua được; 0 khi có `blocker` */
  availableUnits: number
  /** Câu tiếng Anh của backend khi loại gói này đang bị chặn (gói cả công trình đang hiệu lực, gói đi kèm chờ đối soát…) */
  blocker: string | null
  /** Các kỳ PANEL của loại này gia hạn được ngay (mỗi kỳ gia hạn một lần) */
  renewableSubscriptionIds: string[]
  /** Số tấm mua mặc định khi không chọn tấm (backend 45e0452); 0 khi phải chọn tấm */
  defaultQuantity?: number
  /** Số tấm đủ điều kiện nhiều hơn hợp đồng: phải chọn đúng tấm, không mua mặc định */
  selectionRequired?: boolean
}

/** Tấm pin không mua gói được và vì sao: NON_OPERATIONAL | PENDING_ACCEPTANCE | REPLACED | NOT_REPAIRED | REPLACEMENT_APPROVED */
export type ExcludedPanelView = {
  assetId: string
  serialNumber: string | null
  quantity: number
  status: string
  reason: string
}

/**
 * GET /api/customers/me/after-sales/contracts/{contractId}/panel-coverage (backend 763cb0b): khách mua thêm được gì theo tấm pin.
 * FE lấy `availableUnits` làm giới hạn, không tự tính lại từ danh sách gói đã mua. `reason` là câu tiếng Anh của backend
 */
export type PanelEligibilityView = {
  contractId: string
  projectId: string | null
  contractFullyPaid: boolean
  handedOver: boolean
  canPurchase: boolean
  reason: string | null
  panels: PanelAssetView[]
  kinds: KindCapacityView[]
  /** Gói PER_PANEL đang bán */
  perPanelPackages: PackageView[]
  /** Số tấm theo hợp đồng; null khi không xác định được */
  contractedPanelUnits?: number | null
  excludedPanels?: ExcludedPanelView[] | null
}

/**
 * GET /api/customers/me/after-sales/subscriptions và kết quả của POST .../subscriptions/{id}/cancel.
 * Giá và quyền lợi là bản chụp lúc mua. `startsAt` / `endsAt` null cho tới khi đã thanh toán VÀ công trình đã bàn giao
 */
export type SubscriptionView = {
  subscriptionId: string
  contractId: string
  /** null khi hợp đồng chưa có dự án lắp đặt */
  projectId: string | null
  kind: ServicePackageKind
  status: SubscriptionStatus
  packageName: string
  price: number
  durationMonths: number
  visitMonths: number[]
  coveredDisasterTypes: DisasterType[]
  coveragePercent: number | null
  perIncidentLimit: number | null
  termLimit: number | null
  startsAt: string | null
  endsAt: string | null
  /** Gói thiên tai: bắt đầu bảo vệ (sau thời gian chờ của kỳ mới, hoặc ngay khi gia hạn liền kỳ) */
  coverageStartsAt: string | null
  /** Hỗ trợ đang giữ cho báo giá sửa chữa chưa xong */
  supportReserved: number
  supportConsumed: number
  /** Hạn mức kỳ còn lại; null khi gói không có hạn mức kỳ */
  supportAvailable: number | null
  /** Hạn thanh toán của đơn đang chờ */
  checkoutExpiresAt: string | null
  /** Lần thanh toán đang gắn với gói, xem bằng GET .../payments/{attemptId} */
  currentPaymentAttemptId: string | null
  paidAt: string | null
  cancellationRequestedAt: string | null
  // Backend 763cb0b (luôn có). Máy chủ cũ không trả các trường dưới: coverageScope thiếu nghĩa là INSTALLATION như trước
  /** INSTALLATION: cả công trình (gói theo hệ thống); PANEL: chỉ các tấm được phân bổ */
  coverageScope: CoverageScope
  /** Kỳ PANEL: giá một tấm pin; `price` = đơn giá × `coveredUnits`. null với kỳ cũ */
  unitPrice: number | null
  coveredUnits: number | null
  /** Chỉ kỳ PANEL: các tấm pin được bảo vệ (tấm đã thay vẫn giữ làm lịch sử); null với kỳ cả công trình */
  coveredPanels: CoverageAllocationView[] | null
  /** Có khi kỳ được tạo từ gói đi kèm hợp đồng lắp đặt (đã trả trong hai khoản 30/70) */
  contractServicePackageId: string | null
  /** Có khi kỳ này gia hạn một kỳ PANEL trước đó (bắt đầu khi kỳ đó hết) */
  renewsSubscriptionId: string | null
  /** Gói đang bảo vệ hay chưa (9b9a1c5); chỉ ACTIVE là đang hiệu lực */
  entitlementState?: PackageEntitlementState | null
  /** Gói thiên tai: hết thời gian chờ lúc này (khi kỳ có thời gian chờ) */
  waitingPeriodEndsAt?: string | null
}

export type PackageEntitlementState =
  'PENDING_PAYMENT' | 'NOT_YET_EFFECTIVE' | 'WAITING_PERIOD' | 'ACTIVE' | 'EXPIRED' | 'INACTIVE' | (string & {})

/** ONLINE: link PayOS; CASH: khách chọn trả tiền mặt, quản lý / quản trị xác nhận đã nhận */
export type PaymentMethod = 'ONLINE' | 'CASH' | (string & {})

/**
 * PaymentAttemptView: một lần thanh toán (link PayOS hoặc lựa chọn tiền mặt). GET /api/customers/me/after-sales/payments/{attemptId},
 * GET .../contracts/{id}/payments. Tiền mặt không có link, mã QR và hạn (`expiresAt` null)
 */
export type PaymentAttemptView = {
  paymentAttemptId: string
  /** Có khi link gồm cả tiền hợp đồng */
  contractId: string | null
  orderCode: number
  /** Tổng mọi dòng của link (gói, và hợp đồng nếu thanh toán cùng) */
  amount: number
  currency: string
  status: PaymentAttemptStatus
  checkoutUrl: string | null
  /** Chuỗi VietQR của PayOS (không phải ảnh) */
  qrCode: string | null
  /** Hạn của link PayOS; null với tiền mặt */
  expiresAt: string | null
  paidAt: string | null
  /** Mã giao dịch PayOS, hoặc số phiếu thu của lần tiền mặt đã xác nhận */
  providerReference: string | null
  failureReason: string | null
  createdAt: string
  method: PaymentMethod
  /** Số tiền PayOS báo đã nhận hoặc số tiền mặt đã xác nhận */
  amountPaid: number | null
  /** Chỉ nhân viên thấy, lần tiền mặt đã xác nhận: người ghi nhận */
  confirmedByUserId: string | null
  /** Chỉ nhân viên thấy: tệp PAYMENT_EVIDENCE (ảnh / PDF phiếu thu) */
  evidenceFileId: string | null
  /** Chỉ nhân viên thấy */
  confirmationNote: string | null
}

/** POST /api/customers/me/after-sales/purchases */
export type PurchaseView = {
  checkout: PaymentAttemptView
  subscriptionIds: string[]
}

/** Một gói của đơn mua gói trả tiền mặt (PackagePaymentLineView, backend 1cc8805) */
export type PackagePaymentLineView = {
  subscriptionId: string
  kind: ServicePackageKind
  packageName: string
  price: number
  /** Số tấm pin được bảo vệ; null với gói cũ tính cả công trình */
  coveredUnits: number | null
}

/**
 * PackagePaymentState: AWAITING_CASH_CONFIRMATION (chờ thu tiền / chờ xác nhận phiếu thu), PAID, hoặc trạng thái của lần thanh toán
 * khi nó kết thúc theo cách khác (CANCELLED, EXPIRED…)
 */
export type PackagePaymentState = 'AWAITING_CASH_CONFIRMATION' | 'PAID' | (string & {})

/**
 * GET /api/customers/me/after-sales/package-payments/{attemptId} (backend 1cc8805): đơn mua gói riêng trả tiền mặt. Backend a82c8bb
 * đã bỏ `receiptStatus`, `currentCashReceipt`, `cashReceipts`: kỹ thuật viên phụ trách xác nhận thẳng đã nhận tiền
 */
export type PackagePaymentView = {
  paymentAttemptId: string
  contractId: string
  amount: number
  paymentState: PackagePaymentState
  payment: PaymentAttemptView
  packages: PackagePaymentLineView[]
}

// Yêu cầu bảo hành, sửa chữa, bảo trì. Khách, kinh doanh và quản lý dùng chung ServiceRequestView; chỉ nhân viên có `history`

/** ServiceRequestKinds: báo lỗi, lượt bảo trì của gói, bảo trì lẻ */
export type ServiceRequestKind = 'FAULT' | 'MAINTENANCE' | 'ONE_TIME_MAINTENANCE' | (string & {})

/** ServiceRequestStatuses */
export type ServiceRequestStatus =
  | 'SUBMITTED'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'AWAITING_DECISION'
  | 'AWAITING_QUOTATION'
  | 'AWAITING_CUSTOMER'
  | 'READY_FOR_WORK'
  | 'PENDING_CUSTOMER_ACCEPTANCE'
  | 'DISPUTED'
  | 'REWORK_REQUIRED'
  | 'COMPLETED'
  | 'NOT_COMPLETED'
  | 'CANCELLED'
  | 'CLOSED_DUPLICATE'
  | (string & {})

/** Thiết bị đã lắp của công trình (AssetView của Modules.AfterSales) */
export type InstalledAssetView = {
  assetId: string
  assetType: string
  manufacturer: string
  model: string
  /** null khi dòng là một lô ghi theo số lượng */
  serialNumber: string | null
  positionCode: string | null
  status: string
  replacesAssetId: string | null
  serviceRequestId: string | null
  specifications: string | null
  /** Bảo hành của hãng, lấy từ danh mục sản phẩm; thiết bị không gắn sản phẩm thì null */
  warrantyMonths: number | null
  /** CATALOG_PRODUCT | LEGACY_UNVERIFIED (ghi trước khi có quy tắc, chưa kiểm chứng) */
  warrantySource: string | null
  /** Từ lúc khách nghiệm thu lắp đặt (backend 0ff75df); thiết bị cũ chỉ có khi quản lý ghi ngày kích hoạt. Null là chưa xác định */
  warrantyStartsAt: string | null
  warrantyEndsAt: string | null
  /** Số thiết bị của dòng: 1 với thiết bị có serial, số đã đếm với lô */
  quantity: number
  /** UNDER_REPAIR khi thiết bị đang được mang đi sửa (khách đã xác nhận phiếu nhận) */
  offSiteStatus?: string | null
  /** "Đang bảo hành" / "Đang sửa chữa" đi cùng offSiteStatus */
  offSiteLabel?: string | null
  /** Thiết bị được ghi hỏng, không hoạt động từ lúc này (tách với trạng thái vòng đời: thiết bị ACTIVE vẫn có thể hỏng) */
  nonOperationalSince?: string | null
  nonOperationalReason?: string | null
  /** Thiết bị mới đã thay thiết bị này (backend 9bff5a9) */
  replacedByAssetId?: string | null
  /** Lần mua thiết bị thay thế gần nhất của thiết bị này (backend 9bff5a9); không có là chưa từng mở */
  replacementPurchase?: AssetReplacementPurchaseView | null
}

/**
 * Mua thiết bị thay thế gần nhất của một thiết bị (AssetReplacementPurchaseView, backend 9bff5a9). ON_SITE: kỹ thuật viên mở trong buổi
 * hẹn (không có phiếu nhận); OFF_SITE: thiết bị mang về xưởng không sửa được. `isOpen` là còn đang xử lý
 */
export type AssetReplacementPurchaseView = {
  surveyRequestId: string
  origin: 'ON_SITE' | 'OFF_SITE' | (string & {})
  /** Trạng thái yêu cầu khảo sát, viết như backend (vd. Scheduled) */
  status: string
  isOpen: boolean
  originServiceRequestId: string
  originPickupItemId: string | null
  originServiceItemId: string | null
  appointmentId: string | null
  appointmentStatus: string | null
  quotationId: string | null
  quotationStatus: string | null
  contractId: string | null
  contractNumber: string | null
  contractStatus: string | null
  openedAt: string
}

/** GET .../installations/{projectId}/warranty: bảo hành lắp đặt của một công trình */
export type WarrantyView = {
  projectId: string
  handoverAt: string | null
  warrantyMonths: number | null
  warrantyEndsAt: string | null
  underWarranty: boolean
  assets: InstalledAssetView[]
  subscriptions: SubscriptionView[]
  /** NOT_HANDED_OVER | NOT_RECORDED (hợp đồng cũ không ghi số tháng) | ACTIVE | EXPIRED */
  warrantyStatus: string
}

/**
 * Hạng mục kỹ thuật viên chẩn đoán. `coverage`: PENDING | INSTALLATION_WARRANTY | REPAIR_WARRANTY | MANUFACTURER_WARRANTY |
 * WARRANTY_EXTENSION | DISASTER_PROTECTION | CHARGEABLE
 */
export type ServiceItemView = {
  itemId: string
  assetId: string | null
  description: string
  diagnosis: string
  requiredParts: string | null
  coverage: string
  coverageReason: string | null
  /** OPEN | QUOTED | AUTHORIZED | DECLINED | DONE */
  status: string
  isSupplementary: boolean
  quotationId: string | null
  workResult: string | null
  partsUsed: string | null
  /** Phần sửa bảo hành chịu / khách trả (REPAIR | REPLACEMENT | PARTS | LABOR | TRANSPORT); null khi hạng mục không có mã lỗi */
  coveredRemedies?: string[] | null
  payableRemedies?: string[] | null
  /**
   * Kết quả xét quyền bảo hành tự động (backend 9b9a1c5): DECIDED | INSUFFICIENT_INFORMATION | DIAGNOSIS_UNRESOLVED |
   * AWAITING_CLAIM_DECISION | LEGACY_DECISION_REQUIRED
   */
  entitlementOutcome?: EntitlementOutcome | null
}

export type EntitlementOutcome =
  | 'DECIDED'
  | 'INSUFFICIENT_INFORMATION'
  | 'DIAGNOSIS_UNRESOLVED'
  | 'AWAITING_CLAIM_DECISION'
  | 'LEGACY_DECISION_REQUIRED'
  | (string & {})

/** Tiến độ backend tính (9b9a1c5), giống nhau ở danh sách và chi tiết; giao diện không tự suy ra */
export type ServiceRequestStage = 'INSPECTION' | 'REPAIR' | 'ACCEPTANCE' | 'CLOSED' | (string & {})

/** Bước con có điều kiện của "Sửa chữa" (hoặc "Kiểm tra", "Nghiệm thu"); null khi không có */
export type ServiceRequestStageDetail =
  | 'ENTITLEMENT_EVALUATION'
  | 'QUOTATION'
  | 'CUSTOMER_APPROVAL_AND_PAYMENT'
  | 'READY_TO_START'
  | 'REWORK'
  | 'DISPUTE'
  | (string & {})

export type RequestProgress = {
  stage?: ServiceRequestStage | null
  /** 1 Kiểm tra, 2 Sửa chữa, 3 Nghiệm thu, 0 đã đóng */
  stageStep?: number
  stageDetail?: ServiceRequestStageDetail | null
}

/** Một buổi hẹn. `purpose`: INSPECTION | REPAIR | MAINTENANCE | REWORK */
export type ServiceVisitView = {
  visitId: string
  purpose: string
  /** SCHEDULED | IN_PROGRESS | REPORTED | CUSTOMER_ABSENT | DECLINED | CANCELLED */
  status: string
  technicianUserId: string | null
  technicianName: string | null
  startsAt: string
  endsAt: string
  /** PENDING: chờ kỹ thuật viên nhận; ACCEPTED: đã nhận */
  assignmentStatus: string | null
  /** Giờ hẹn khác giờ khách muốn thì khách phải xác nhận */
  customerConfirmationRequired: boolean
  customerConfirmedAt: string | null
  startedAt: string | null
  report: string | null
  reportedAt: string | null
  findingNote: string | null
  companyRescheduleReason: string | null
  /** Lý do quản lý cho hẹn ngoài giờ làm của kỹ thuật viên; null khi buổi trong giờ */
  afterHoursReason?: string | null
}

/** Một dòng báo giá (backend lưu dạng JSON) */
/** Sản phẩm danh mục của một dòng báo giá kỹ thuật viên lập (bản chụp lúc gửi, backend 8f70cb2). `kind`: PARTS | LABOR | TRANSPORT */
export type ServiceQuotationComponent = {
  /** null với dòng kỹ thuật viên tự nhập (`source` CUSTOM, backend 5c63168) */
  productId: string | null
  sku: string | null
  name: string
  productType: string | null
  /** UNIT với dòng tự nhập */
  unit: string
  unitPrice: number
  quantity: number
  amount: number
  kind: string
  /** CATALOG: sản phẩm danh mục; CUSTOM: kỹ thuật viên tự nhập. Thiếu là bản cũ, luôn là danh mục */
  source?: 'CATALOG' | 'CUSTOM' | (string & {})
}

export type ServiceQuotationLine = {
  itemId: string | null
  description: string
  partsAmount: number
  laborAmount: number
  /** Backend a36a92c; báo giá cũ không có */
  transportAmount?: number | null
  coveredRemedies?: string[] | null
  chargeableRemedies?: string[] | null
  /** Chỉ có ở báo giá kỹ thuật viên lập */
  components?: ServiceQuotationComponent[]
}

export type ServiceQuotationView = {
  quotationId: string
  version: number
  isSupplementary: boolean
  /** ISSUED | ACCEPTED | PAID | REJECTED | SUPERSEDED | EXPIRED | CANCELLED */
  status: string
  lines: ServiceQuotationLine[]
  partsAmount: number
  laborAmount: number
  /** Backend a36a92c; báo giá cũ không có */
  transportAmount?: number | null
  totalAmount: number
  disasterSupportAmount: number
  /** Số tiền khách trả sau khi trừ hỗ trợ thiên tai */
  customerAmount: number
  repairWarrantyMonths: number | null
  note: string | null
  issuedAt: string
  expiresAt: string
  acceptedAt: string | null
  paidAt: string | null
  /** Lần thanh toán đang gắn (PayOS hoặc tiền mặt), xem bằng GET .../payments/{attemptId} */
  currentPaymentAttemptId: string | null
  /** SALES | TECHNICIAN (backend 8f70cb2; bản cũ không có thì là SALES) */
  issuedByRole?: string
}

export type ServiceEvidenceView = {
  evidenceId: string
  visitId: string | null
  fileId: string
  caption: string | null
  addedAt: string
}

/** GET .../evidence/{evidenceId}/url: link xem ảnh ký sẵn */
export type ServiceEvidenceUrlView = {
  url: string
  expiresAt: string
}

export type AfterSalesEventView = {
  eventType: string
  actorUserId: string | null
  detail: string | null
  createdAt: string
}

/** Yêu cầu khác đang mở của cùng công trình (chỉ để cảnh báo trùng) */
export type PossibleDuplicateView = {
  requestId: string
  requestNumber: string
  kind: ServiceRequestKind
  status: ServiceRequestStatus
  description: string
  createdAt: string
}

/** ClaimStatuses: NOT_ELIGIBLE (không gói nào bảo vệ lúc xảy ra sự cố), SUBMITTED, APPROVED, REJECTED, RECONSIDERATION_REQUESTED */
export type DisasterClaimStatus =
  'NOT_ELIGIBLE' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'RECONSIDERATION_REQUESTED' | (string & {})

/** Yêu cầu hỗ trợ của gói thiên tai gắn với một yêu cầu báo lỗi (DisasterClaimView) */
export type DisasterClaimView = {
  claimId: string
  disasterType: DisasterType
  incidentOccurredAt: string
  status: DisasterClaimStatus
  decisionReason: string | null
  reconsiderationRequestedAt: string | null
  /** Backend tính: bị từ chối và chưa xin xét lại lần nào (mỗi yêu cầu chỉ được xin một lần) */
  canRequestReconsideration: boolean
  subscriptionId: string | null
  coveragePercent: number
  perIncidentLimit: number
  supportReserved: number
  supportConsumed: number
  /** Kỳ PANEL: dòng phân bổ của tấm pin bị hư hại mà yêu cầu được xét theo (backend 763cb0b) */
  coverageAllocationId: string | null
}

/**
 * GET /api/customers/me/after-sales/notifications: 100 thông báo mới nhất, mới nhất trước. `message` là câu tiếng Anh của
 * backend nên giao diện dịch theo `type`. Backend chưa có lệnh đánh dấu đã đọc nên `readAt` luôn null
 */
export type NotificationView = {
  notificationId: string
  type: string
  message: string
  requestId: string | null
  subscriptionId: string | null
  createdAt: string
  readAt: string | null
}

/** Chi tiết một yêu cầu cho khách, kinh doanh, quản lý; mọi thao tác ghi trên yêu cầu cũng trả về view này */
export type ServiceRequestView = {
  requestId: string
  requestNumber: string
  kind: ServiceRequestKind
  status: ServiceRequestStatus
  projectId: string
  description: string
  suspectedAssetId: string | null
  /** Giờ khách muốn (bảo trì) */
  preferredStartsAt: string | null
  installationWarrantyEndsAt: string | null
  /** Bảo hành lắp đặt còn hạn lúc báo lỗi */
  withinInstallationWarranty: boolean
  withinRepairWarranty: boolean
  warrantySourceRequestId: string | null
  originRequestId: string | null
  duplicateOfRequestId: string | null
  /** NO_FAULT_FOUND | REPAIRED | MAINTENANCE_DONE | CUSTOMER_ABSENT */
  outcome: string | null
  customerDecisionReason: string | null
  acceptanceRequestedAt: string | null
  completedAt: string | null
  repairWarrantyMonths: number | null
  repairWarrantyStartsAt: string | null
  repairWarrantyEndsAt: string | null
  cancellationRequestedAt: string | null
  cancellationReason: string | null
  cancelledAt: string | null
  createdAt: string
  /** Quản lý gửi lại khi xếp lịch (expectedRevision) */
  revision: number
  items: ServiceItemView[]
  visits: ServiceVisitView[]
  quotations: ServiceQuotationView[]
  /** Yêu cầu hỗ trợ của gói thiên tai, chỉ có khi khách báo lỗi kèm loại thiên tai */
  claim: DisasterClaimView | null
  evidence: ServiceEvidenceView[]
  possibleDuplicates: PossibleDuplicateView[]
  /** null với khách */
  history: AfterSalesEventView[] | null
  /** Phiếu nhận thiết bị mang đi sửa, cũ trước; rỗng khi chưa mang thiết bị nào đi */
  equipmentPickups?: PickupReceiptView[] | null
  /** Gói dịch vụ đã mua của công trình (mọi trạng thái), tách riêng khỏi bảo hành gốc (9b9a1c5) */
  purchasedPackages?: SubscriptionView[] | null
} & RequestProgress

/** Một dòng của GET .../requests (khách và quản lý) */
export type ServiceRequestSummary = {
  requestId: string
  requestNumber: string
  kind: ServiceRequestKind
  status: ServiceRequestStatus
  projectId: string
  description: string
  preferredStartsAt: string | null
  createdAt: string
} & RequestProgress
