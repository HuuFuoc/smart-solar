import type {
  AfterSalesReasonRequest,
  CompletionDecisionRequest,
  CreateFaultRequest,
  FaultFromMaintenanceRequest,
  OneTimeMaintenanceRequest,
  PackageDisclosureAcknowledgementRequest,
  PreferredTimeRequest,
  PurchaseRequest,
  ReconsiderationRequest,
} from '@/types/req/customerAfterSalesReq'
import type {
  NotificationView,
  PackageDisclosureAcknowledgementView,
  PackageDisclosureView,
  PackagePaymentView,
  PackageView,
  PanelEligibilityView,
  PaymentAttemptView,
  PurchaseView,
  ServicePackageKind,
  ServiceEvidenceUrlView,
  ServiceRequestSummary,
  ServiceRequestView,
  SubscriptionView,
  WarrantyView,
} from '@/types/res/customerAfterSalesRes'
import type { ReturnBookingRequest } from '@/types/req/customerWarrantyAfterSalesReq'
import type { PickupReceiptView } from '@/types/res/equipmentPickupRes'
import { get, post } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'

// Gói dịch vụ sau lắp đặt của khách: gói đang bán, mua (luôn qua một link PayOS), gói đã mua, huỷ trước khi hiệu lực
// Mua không cấp quyền lợi gì cho tới khi PayOS xác nhận đã nhận tiền; trạng thái luôn đọc lại từ backend

/** GET .../packages?kind=: chỉ gói đang bán */
export function listPackages(kind: ServicePackageKind) {
  return get<PackageView[]>(ENDPOINTS.customerAfterSales.packages, { params: { kind } })
}

/**
 * POST .../purchases. Hợp đồng PAID thì `includeContract: false`; hợp đồng SIGNED (chưa thanh toán) thì phải
 * `includeContract: true` và link gồm cả tiền hợp đồng. Gói PER_PANEL: luôn `includeContract: false`, kèm tấm pin muốn bảo vệ
 * (`targetAssets`) hoặc kỳ gia hạn; trả 100% trước, số tiền là của link backend trả về. Trả về link thanh toán và id các gói vừa
 * tạo (AWAITING_PAYMENT)
 */
export function purchase(body: PurchaseRequest) {
  return post<PurchaseView>(ENDPOINTS.customerAfterSales.purchases, body)
}

/**
 * Gói tính theo tấm pin (backend 763cb0b): các tấm pin đang hoạt động của công trình, số tấm đã có gói và còn mua được theo loại,
 * kỳ gia hạn được, gói PER_PANEL đang bán. Hợp đồng của khách khác thì 404 AFTER_SALES_PROJECT_NOT_FOUND
 */
export function getPanelCoverage(contractId: string) {
  return get<PanelEligibilityView>(ENDPOINTS.customerAfterSales.panelCoverage(contractId))
}

/**
 * Bản công bố các tấm đang mang đi sửa trong lựa chọn (backend eaea35b). Chỉ đọc, không ghi gì. Có tấm thuộc diện không mua được
 * (không sửa được, đã duyệt thay) thì 400 SERVICE_PANEL_SELECTION_VALIDATION_FAILED
 */
export function previewPackageDisclosure(contractId: string, assetIds: string[] | null) {
  return post<PackageDisclosureView>(ENDPOINTS.customerAfterSales.packageDisclosures(contractId), { assetIds })
}

/**
 * Ghi nhận khách đồng ý bản công bố đang hiện (201). Dùng một lần cho đúng các tấm này trong 24 giờ. Token cũ thì 409
 * SERVICE_PACKAGE_DISCLOSURE_CHANGED, `details` là bản công bố mới
 */
export function acknowledgePackageDisclosure(contractId: string, body: PackageDisclosureAcknowledgementRequest) {
  return post<PackageDisclosureAcknowledgementView>(
    ENDPOINTS.customerAfterSales.packageDisclosureAcknowledgements(contractId),
    body,
  )
}

/** GET .../subscriptions: mọi gói đã mua của khách, mọi loại */
export function listSubscriptions() {
  return get<SubscriptionView[]>(ENDPOINTS.customerAfterSales.subscriptions)
}

/**
 * POST .../subscriptions/{id}/cancel (bắt buộc lý do). Chưa thanh toán: huỷ ngay, link chung bị huỷ nên các gói khác
 * cùng link thành CHECKOUT_EXPIRED. Đã thanh toán: thành yêu cầu huỷ chờ quản lý duyệt. Gói đang hiệu lực: 409
 */
export function cancelSubscription(subscriptionId: string, body: AfterSalesReasonRequest) {
  return post<SubscriptionView>(ENDPOINTS.customerAfterSales.cancelSubscription(subscriptionId), body)
}

/** GET .../payments/{attemptId}: trạng thái một link thanh toán, backend tự đối soát với PayOS khi link còn mở */
export function getPayment(attemptId: string) {
  return get<PaymentAttemptView>(ENDPOINTS.customerAfterSales.payment(attemptId))
}

/**
 * GET .../package-payments/{attemptId} (backend 1cc8805): đơn mua gói riêng trả tiền mặt, gồm các gói, trạng thái thu tiền và trạng
 * thái phiếu thu. Lần thanh toán không phải đơn gói trả tiền mặt (PayOS, gồm tiền hợp đồng) thì 404 PAYMENT_ATTEMPT_NOT_FOUND
 */
export function getPackagePayment(attemptId: string) {
  return get<PackagePaymentView>(ENDPOINTS.customerAfterSales.packagePayment(attemptId))
}

// Bảo hành, sửa chữa, bảo trì lẻ. Chỉ làm được trên công trình đã bàn giao; mọi thao tác ghi trả về yêu cầu mới nhất

const api = ENDPOINTS.customerAfterSales

/** Hạn bảo hành lắp đặt và thiết bị của công trình */
export function getWarranty(projectId: string) {
  return get<WarrantyView>(api.warranty(projectId))
}

/** Báo lỗi: mô tả ít nhất 5 ký tự, thiết bị nghi bị lỗi không bắt buộc */
export function createFault(body: CreateFaultRequest) {
  return post<ServiceRequestView>(api.faultRequests, body)
}

/** Bảo trì lẻ: giờ muốn hẹn phải cách hôm nay ít nhất số ngày backend cấu hình (mặc định 7) */
export function requestOneTimeMaintenance(body: OneTimeMaintenanceRequest) {
  return post<ServiceRequestView>(api.oneTimeMaintenance, body)
}

/** Mọi yêu cầu của khách, mọi công trình */
export function listRequests() {
  return get<ServiceRequestSummary[]>(api.requests)
}

export function getRequest(requestId: string) {
  return get<ServiceRequestView>(api.request(requestId))
}

/** Chưa trả tiền thì huỷ ngay; đã trả tiền thì thành yêu cầu huỷ chờ quản lý xét */
export function cancelRequest(requestId: string, body: AfterSalesReasonRequest) {
  return post<ServiceRequestView>(api.cancelRequest(requestId), body)
}

/** Nghiệm thu: đồng ý, hoặc không đồng ý kèm lý do (thành khiếu nại cho quản lý xét) */
export function decideCompletion(requestId: string, body: CompletionDecisionRequest) {
  return post<ServiceRequestView>(api.completion(requestId), body)
}

/** Đồng ý giờ hẹn quản lý đề xuất khi giờ đó khác giờ khách chọn */
export function confirmAppointment(requestId: string) {
  return post<ServiceRequestView>(api.confirmAppointment(requestId))
}

export function acceptQuotation(quotationId: string) {
  return post<ServiceRequestView>(api.acceptQuotation(quotationId))
}

export function rejectQuotation(quotationId: string, body: AfterSalesReasonRequest) {
  return post<ServiceRequestView>(api.rejectQuotation(quotationId), body)
}

/** Link xem ảnh của yêu cầu, ký sẵn và hết hạn sau vài phút */
export function getEvidenceUrl(requestId: string, evidenceId: string) {
  return get<ServiceEvidenceUrlView>(api.evidenceUrl(requestId, evidenceId), { params: { disposition: 'inline' } })
}

/** Tạo (hoặc lấy lại) link PayOS cho báo giá đã đồng ý. Đã trả tiền hay chưa phải hỏi lại bằng getPayment */
export function checkoutQuotation(quotationId: string) {
  return post<PaymentAttemptView>(api.checkoutQuotation(quotationId))
}

/** Chọn trả tiền mặt cho báo giá đã đồng ý: một lần thanh toán CASH chờ thu, chưa phải đã trả. Gọi lại trả lần đó */
export function selectQuotationCash(quotationId: string) {
  return post<PaymentAttemptView>(api.cashQuotation(quotationId))
}

/** Bỏ chọn tiền mặt (lần thanh toán thành CANCELLED) để trả qua PayOS */
export function cancelQuotationCash(quotationId: string) {
  return post<PaymentAttemptView>(api.cancelCashQuotation(quotationId))
}

/**
 * Đặt một lượt bảo trì của gói (201): giờ muốn hẹn cách lúc gửi ít nhất số ngày backend cấu hình (mặc định 7), không trước
 * kỳ của lượt và trước khi gói hết hạn. Tạo một yêu cầu MAINTENANCE gắn với lượt đó
 */
export function bookMaintenance(entitlementId: string, body: PreferredTimeRequest) {
  return post<ServiceRequestView>(api.bookMaintenance(entitlementId), body)
}

/** Đổi giờ muốn hẹn của yêu cầu bảo trì. Backend bỏ qua `note`; buổi đã hẹn chỉ đổi được tới trước giờ hẹn 24 giờ (mặc định) */
export function rescheduleRequest(requestId: string, body: PreferredTimeRequest) {
  return post<ServiceRequestView>(api.reschedule(requestId), body)
}

/** Xin xét lại hỗ trợ thiên tai bị từ chối, một lần mỗi yêu cầu. `note` bắt buộc; ảnh SERVICE_EVIDENCE khách tự tải, tối đa 10 */
export function requestReconsideration(requestId: string, body: ReconsiderationRequest) {
  return post<ServiceRequestView>(api.reconsideration(requestId), body)
}

/** Báo lỗi phát hiện khi bảo trì (201): yêu cầu FAULT mới có originRequestId là yêu cầu bảo trì này */
export function reportFaultFromMaintenance(requestId: string, body: FaultFromMaintenanceRequest) {
  return post<ServiceRequestView>(api.reportFault(requestId), body)
}

/** Thông báo trong ứng dụng (backend không gửi email hay push cho các việc này) */
export function listNotifications() {
  return get<NotificationView[]>(api.notifications)
}

/** Đánh dấu đã đọc (lưu `readAt` trên server nên mọi máy cùng thấy); gọi lại lần nữa giữ giờ đọc đầu tiên */
export function markNotificationRead(notificationId: string) {
  return post<NotificationView>(api.notificationRead(notificationId))
}

/** Khách xác nhận đã giao các thiết bị ghi trong phiếu cho kỹ thuật viên mang đi sửa */
export function acknowledgePickup(receiptId: string, note: string | null) {
  return post<PickupReceiptView>(api.acknowledgePickup(receiptId), { note })
}

/** Danh sách trống là mọi thiết bị sẵn sàng chưa hẹn; thiết bị đã hẹn mà chưa xếp lịch thì chuyển sang lần hẹn mới */
export function bookEquipmentReturn(requestId: string, body: ReturnBookingRequest) {
  return post<PickupReceiptView[]>(api.returnBooking(requestId), body)
}
