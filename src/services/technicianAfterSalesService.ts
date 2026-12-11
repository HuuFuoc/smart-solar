import type {
  AbsenceRequest,
  ContinueRepairRequest,
  CreatePickupRequest,
  DeviceIdentificationRequest,
  DiagnosedItemRequest,
  FinishOnSiteRequest,
  InspectionReportRequest,
  ReturnVerificationRequest,
  SerialCheckRequest,
  VisitResponseRequest,
  WorkReportRequest,
} from '@/types/req/technicianAfterSalesReq'
import type { IdentifiedDeviceView, PickupReceiptView, SerialCheckView } from '@/types/res/equipmentPickupRes'
import type { EvidenceRequest } from '@/types/req/technicianInstallationsReq'
import type { OnSiteCompletionRequest, TechnicianQuotationRequest } from '@/types/req/technicianAfterSalesQuotationsReq'
import type { ServicePaymentMethodRequest } from '@/types/req/technicianAfterSalesOnSiteReq'
import type { CashReceiptRequest } from '@/types/req/cashReceiptsReq'
import type { PaymentAttemptView, ServiceEvidenceUrlView, ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { AttachedFileUrlView } from '@/types/res/paymentPlanRes'
import type { ServiceQuotationPaymentView, TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'
import { get, post } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'

// Buổi hẹn bảo hành, sửa chữa, bảo trì giao cho kỹ thuật viên đang đăng nhập. Mọi thao tác ghi trả về buổi hẹn mới nhất

const api = ENDPOINTS.technicianAfterSales

export function listVisits() {
  return get<TechnicianVisitView[]>(api.visits)
}

export function getVisit(visitId: string) {
  return get<TechnicianVisitView>(api.visit(visitId))
}

/** Nhận việc, hoặc từ chối kèm lý do (quản lý xếp người khác) */
export function respond(visitId: string, body: VisitResponseRequest) {
  return post<TechnicianVisitView>(api.respond(visitId), body)
}

/** Bắt đầu sớm nhất 2 giờ trước giờ hẹn; báo giá có tiền phải được khách trả trước */
export function start(visitId: string) {
  return post<TechnicianVisitView>(api.start(visitId))
}

/** Gắn một ảnh đã tải lên và VERIFIED (mục đích SERVICE_EVIDENCE) vào buổi hẹn đang mở; mỗi ảnh gắn một lần */
export function addEvidence(visitId: string, body: EvidenceRequest) {
  return post<TechnicianVisitView>(api.evidence(visitId), body)
}

/** Link xem ảnh ký sẵn, hết hạn sau vài phút */
export function getEvidenceUrl(visitId: string, evidenceId: string) {
  return get<ServiceEvidenceUrlView>(api.evidenceUrl(visitId, evidenceId), { params: { disposition: 'inline' } })
}

/** Kết quả buổi kiểm tra: không lỗi, hoặc danh sách hạng mục hỏng. Cần ít nhất một ảnh của buổi này */
export function reportInspection(visitId: string, body: InspectionReportRequest) {
  return post<TechnicianVisitView>(api.inspection(visitId), body)
}

/**
 * Sửa luôn trong buổi kiểm tra đang chờ tại công trình (đã báo cáo kiểm tra với stayOnSite). Backend chỉ cho khi yêu cầu đã
 * READY_FOR_WORK, có đủ linh kiện và giờ hiện tại + estimatedMinutes (1–480) còn trong khung giờ của buổi; không thì
 * AFTER_SALES_PAYMENT_REQUIRED / AFTER_SALES_PARTS_UNAVAILABLE / AFTER_SALES_REPAIR_TIME_INSUFFICIENT
 */
export function continueRepair(visitId: string, body: ContinueRepairRequest) {
  return post<TechnicianVisitView>(api.continueRepair(visitId), body)
}

/** Kết thúc buổi đang chờ tại công trình mà không sửa; báo cáo kiểm tra giữ nguyên, quản lý xếp buổi sửa riêng */
export function finishOnSite(visitId: string, body: FinishOnSiteRequest) {
  return post<TechnicianVisitView>(api.finish(visitId), body)
}

/** Hạng mục phát hiện thêm trong lúc sửa: chờ quản lý quyết định chi phí, có thể cần báo giá bổ sung */
/**
 * Kỹ thuật viên của buổi hẹn lập báo giá từ sản phẩm danh mục (mỗi hạng mục khách trả đúng một dòng). Không gửi số tiền:
 * backend lấy giá danh mục, chụp lại sản phẩm, tính hỗ trợ thiên tai rồi gửi khách. Bản đang mở bị thay
 */
export function issueRepairQuotation(requestId: string, body: TechnicianQuotationRequest) {
  // Backend trả yêu cầu bản nhân viên, có cả báo giá vừa lập (dòng, số tiền, hỗ trợ thiên tai) để trình bày cho khách
  return post<ServiceRequestView>(api.quotations(requestId), body)
}

export function addSupplementaryItem(visitId: string, body: DiagnosedItemRequest) {
  return post<TechnicianVisitView>(api.supplementaryItems(visitId), body)
}

/** Kết quả buổi sửa, bảo trì, làm lại. Cần ít nhất một ảnh của buổi này */
export function reportWork(visitId: string, body: WorkReportRequest) {
  return post<TechnicianVisitView>(api.workReport(visitId), body)
}

/** Khách vắng hoặc không làm được: không tính tiền, quản lý hẹn lại */
export function reportAbsence(visitId: string, body: AbsenceRequest) {
  return post<TechnicianVisitView>(api.absence(visitId), body)
}

/**
 * Ghi khách đồng ý / không đồng ý báo giá tại công trình (ghi chú bắt buộc khi không đồng ý, ≤ 1000). Không có gì phải trả thì
 * đồng ý là được làm ngay. Trả về yêu cầu bản nhân viên
 */
export function recordQuotationDecision(quotationId: string, decision: 'AGREED' | 'DECLINED', note: string | null) {
  return post<ServiceRequestView>(api.quotationOnSiteDecision(quotationId), { decision, note })
}

/** Mở thanh toán báo giá đã đồng ý: ONLINE (QR PayOS trên máy kỹ thuật viên) hoặc CASH (quản lý / quản trị xác nhận đã thu) */
export function startQuotationPayment(quotationId: string, method: ServicePaymentMethodRequest['method']) {
  return post<PaymentAttemptView>(api.quotationPayment(quotationId), { method })
}

/** Thanh toán của báo giá; link đang mở được backend hỏi thẳng PayOS */
export function getQuotationPayment(quotationId: string) {
  return get<ServiceQuotationPaymentView>(api.quotationPayment(quotationId))
}

export function cancelQuotationPayment(quotationId: string) {
  return post<PaymentAttemptView>(api.quotationPaymentCancel(quotationId))
}

/** Gửi (hoặc gửi lại sau khi bị yêu cầu bổ sung) phiếu thu của lần tiền mặt đang mở; trả lại thanh toán của báo giá */
export function submitCashReceipt(quotationId: string, body: CashReceiptRequest) {
  return post<ServiceQuotationPaymentView>(api.quotationCashReceipt(quotationId), body)
}

/** Link xem ảnh phiếu đã gửi, sống vài phút: xin lúc bấm, không lưu */
export function getCashReceiptEvidenceUrl(
  quotationId: string,
  receiptId: string,
  disposition: 'inline' | 'attachment',
) {
  return get<AttachedFileUrlView>(api.quotationCashReceiptEvidenceUrl(quotationId, receiptId), {
    params: { disposition },
  })
}

/** Khách kiểm tra kết quả cùng kỹ thuật viên tại công trình: ghi chú bắt buộc, ảnh SERVICE_EVIDENCE đã xác minh không bắt buộc */
export function confirmCompletionOnSite(requestId: string, body: OnSiteCompletionRequest) {
  return post<ServiceRequestView>(api.completionConfirmation(requestId), body)
}

/** Phiếu nhận thiết bị của yêu cầu có buổi hẹn này (view buổi hẹn không có phiếu), cũ trước */
export function listPickupReceipts(visitId: string) {
  return get<PickupReceiptView[]>(api.pickupReceipts(visitId))
}

/**
 * Lập phiếu nhận các thiết bị mang đi sửa trong buổi sửa / làm lại đang làm: chỉ hạng mục đã được phép làm, thiết bị có serial,
 * mỗi thiết bị 2 ảnh SERVICE_EVIDENCE mới (thiết bị, tem serial). Khách xác nhận phiếu rồi thiết bị mới tính là đã rời công trình
 */
export function createPickup(visitId: string, body: CreatePickupRequest) {
  return post<PickupReceiptView>(api.pickupReceipts(visitId), body)
}

/** Rút phiếu khách chưa xác nhận */
export function cancelPickup(visitId: string, receiptId: string, reason: string) {
  return post<PickupReceiptView>(api.cancelPickup(visitId, receiptId), { reason })
}

/** Lắp lại thiết bị đã sửa (đúng serial cũ) hoặc thiết bị thay thế quản lý đã duyệt (đúng serial mới), kèm 2 ảnh */
export function returnPickupItem(visitId: string, pickupItemId: string, body: ReturnVerificationRequest) {
  return post<PickupReceiptView>(api.returnPickupItem(visitId, pickupItemId), body)
}

/** Ghi serial thật của một thiết bị trong lô ghi theo số lượng (lô 100 thành 99 + 1), kèm 2 ảnh, trong buổi đang làm */
export function identifyDevice(visitId: string, body: DeviceIdentificationRequest) {
  return post<IdentifiedDeviceView>(api.deviceIdentifications(visitId), body)
}

/** So serial đọc trên thiết bị với công trình của buổi hẹn; không khớp thì backend ghi vào lịch sử yêu cầu */
export function checkSerial(visitId: string, body: SerialCheckRequest) {
  return post<SerialCheckView>(api.serialChecks(visitId), body)
}
