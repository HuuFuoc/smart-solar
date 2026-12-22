import type { ReplacementPurchaseFact } from '@/types/res/equipmentPickupRes'
import type {
  InstalledAssetView,
  PaymentAttemptView,
  ServiceEvidenceView,
  ServiceItemView,
  ServiceRequestKind,
} from '@/types/res/customerAfterSalesRes'

// Viết tay vì swagger của tag TechnicianAfterSales chỉ khai "200 OK". Theo TechnicianVisitView của image backend đang chạy
// (bản 21/10 có thêm `evidence`)

/** GET /api/technicians/me/after-sales/visits (không gồm buổi đã huỷ) và mọi thao tác ghi trên một buổi hẹn */
export type TechnicianVisitView = {
  visitId: string
  requestId: string
  requestNumber: string
  requestKind: ServiceRequestKind
  /** INSPECTION | REPAIR | MAINTENANCE | REWORK */
  purpose: string
  /** SCHEDULED | IN_PROGRESS | REPORTED | CUSTOMER_ABSENT | DECLINED */
  status: string
  /** PENDING: chờ bạn nhận; ACCEPTED: đã nhận */
  assignmentStatus: string | null
  startsAt: string
  endsAt: string
  customerConfirmationRequired: boolean
  customerConfirmedAt: string | null
  siteAddress: string | null
  description: string
  items: ServiceItemView[]
  assets: InstalledAssetView[]
  /** Đã báo cáo kiểm tra và đang chờ tại công trình để sửa luôn */
  waitingOnSite: boolean
  /** Ảnh đã gắn vào buổi hẹn này */
  evidence: ServiceEvidenceView[]
}

/**
 * GET /api/technicians/me/after-sales/quotations/{id}/payment (backend 462733c, ServiceQuotationPaymentView). `quotationStatus`:
 * ISSUED | ACCEPTED | PAID | REJECTED | SUPERSEDED | EXPIRED | CANCELLED. `nothingToPay`: gói / bảo hành chịu hết (`customerAmount`
 * = 0), đồng ý là được làm ngay, không có thanh toán 0 đồng. `current`: lần đang mở hoặc đã trả, null khi chưa mở
 */
export type ServiceQuotationPaymentView = {
  quotationId: string
  version: number
  quotationStatus: string
  customerAmount: number
  nothingToPay: boolean
  current: PaymentAttemptView | null
}

/**
 * Thiết bị hư / đã chẩn đoán của công trình trong buổi hẹn (GET …/visits/{visitId}/damaged-devices, backend 9bff5a9). `status` là vòng
 * đời (ACTIVE | PENDING_ACCEPTANCE | REPLACED), `nonOperationalSince` là tình trạng kỹ thuật. `nextAction` do backend tính:
 * RECORD_DAMAGE | COMPLETE_DIAGNOSIS | SUPPLY_ENTITLEMENT_FACTS | REPAIR | FREE_REPLACEMENT | AFTER_SALES_QUOTATION |
 * OFFER_REPLACEMENT_PURCHASE | CONTINUE_PURCHASE | REPLACED | NONE
 */
export type DamagedDeviceView = {
  assetId: string
  assetType: string
  manufacturer: string
  model: string
  serialNumber: string | null
  status: string
  nonOperationalSince: string | null
  nonOperationalReason: string | null
  itemId: string | null
  faultCode: string | null
  /** CLASSIFIED | UNRESOLVED | CORRECTION_REQUIRED; null là hạng mục cũ chưa chẩn đoán */
  diagnosisState: string | null
  repairMethod: string | null
  coverage: string | null
  itemStatus: string | null
  replacementEligibilityResult: string | null
  nextAction: string
  purchaseBlockerCode: string | null
  purchaseBlocker: string | null
  replacementPurchase: ReplacementPurchaseFact | null
}

/**
 * POST …/damaged-devices/{assetId}/replacement-purchase; `created` false khi lần mua đang mở được trả lại. Từ backend dc7dc5a lần mua mới
 * không có lịch khảo sát (`appointmentId` null): biên bản khảo sát gốc được dùng lại ngay khi mở, yêu cầu khảo sát đã Completed, sang báo
 * giá bằng `surveyRequestId`. `appointmentId` chỉ có khi lệnh lặp lại trả về lần mua mở trước bản này
 */
export type OnSiteReplacementPurchaseView = {
  surveyRequestId: string
  appointmentId: string | null
  created: boolean
  originServiceRequestId: string
  originServiceItemId: string
  originalAssetId: string
  originalSerialNumber: string
  originalContractId: string
  propertySiteId: string
  requestStatus: string
  /** Biên bản khảo sát riêng của lần mua (kế thừa biên bản gốc); bản cũ không có */
  surveyReportId?: string | null
  /** Trạng thái yêu cầu khảo sát của lần mua, viết như backend (vd. Completed) */
  surveyRequestStatus?: string | null
}
