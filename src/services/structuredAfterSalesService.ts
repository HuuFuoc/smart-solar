import { get, post, put } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'
import type { SettleRefundRequest } from '@/types/req/afterSalesRefundsReq'
import type { PolicyFactRequest } from '@/types/req/managerTechnicalReq'
import type { DiagnosisCorrectionRequest, WarrantyEvaluationRequest } from '@/types/req/technicianWarrantyReq'
import type { PagedResult } from '@/types/res/paymentPlanRes'
import type {
  RefundView,
  RepairWarrantyView,
  ServiceItemDiagnosisView,
  VisitWarrantyContextView,
  WarrantyEvaluationView,
} from '@/types/res/structuredAfterSalesRes'
import type { DiagnosticFaultView } from '@/types/res/warrantyRes'

// Sau bán có mã lỗi. Backend đánh giá bảo hành và tính tiền; web chỉ gửi dữ kiện

const { structuredAfterSales: api } = ENDPOINTS

// Kỹ thuật viên
export const listActiveFaults = (params: { scope?: string; search?: string; page?: number; pageSize?: number }) =>
  get<PagedResult<DiagnosticFaultView>>(api.techFaults, { params })

export const getWarrantyContext = (visitId: string) => get<VisitWarrantyContextView>(api.warrantyContext(visitId))

/** Xem trước, không lưu; lúc gửi báo cáo backend đánh giá lại */
export const previewEvaluation = (visitId: string, body: WarrantyEvaluationRequest) =>
  post<WarrantyEvaluationView>(api.warrantyEvaluation(visitId), body)

export const correctDiagnosis = (visitId: string, itemId: string, body: DiagnosisCorrectionRequest) =>
  put<VisitWarrantyContextView>(api.correctDiagnosis(visitId, itemId), body)

// Quản lý và quản trị đọc, chỉ quản lý ghi
export const getDiagnosis = (requestId: string) => get<ServiceItemDiagnosisView[]>(api.staffDiagnosis(requestId))

export const getRepairWarranties = (viewer: 'staff' | 'customer', requestId: string) =>
  get<RepairWarrantyView[]>((viewer === 'staff' ? api.staffRepairWarranties : api.customerRepairWarranties)(requestId))

export const recordPolicyFact = (requestId: string, itemId: string, body: PolicyFactRequest) =>
  post<ServiceItemDiagnosisView[]>(api.policyFacts(requestId, itemId), body)

export const demandDiagnosisCorrection = (requestId: string, itemId: string, reason: string) =>
  post<unknown>(api.diagnosisCorrection(requestId, itemId), { reason })

export const proposeChargeableReplacement = (pickupItemId: string, reason: string) =>
  post<unknown>(api.chargeableReplacement(pickupItemId), { reason })

export const authorizeUnrepairedReturn = (pickupItemId: string, reason: string) =>
  post<unknown>(api.unrepairedReturn(pickupItemId), { reason })

// Khách
export const acknowledgeReturn = (pickupItemId: string, note: string) =>
  post<unknown>(api.returnAcknowledgement(pickupItemId), { note: note || null })

// Kinh doanh và quản trị: hoàn tiền sửa không được
export const listRefunds = (params: { status?: string; page: number; pageSize: number }) =>
  get<PagedResult<RefundView>>(api.refunds, { params })

export const settleRefund = (refundId: string, body: SettleRefundRequest) =>
  post<RefundView>(api.settleRefund(refundId), body)

export const reviewRefund = (pickupItemId: string, refundAmount: number, reason: string) =>
  post<RefundView | null>(api.financialReview(pickupItemId), { refundAmount, reason })
