import { get, post, put } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'
import type { PolicyFactRequest } from '@/types/req/managerTechnicalReq'
import type { DiagnosisCorrectionRequest, WarrantyEvaluationRequest } from '@/types/req/technicianWarrantyReq'
import type { PagedResult } from '@/types/res/paymentPlanRes'
import type {
  ItemEntitlementOutcome,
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

/** Kỹ thuật viên ghi một thông tin kiểm tra của hạng mục; backend xét lại và trả bối cảnh bảo hành mới của buổi */
export const recordTechnicianFact = (visitId: string, itemId: string, body: PolicyFactRequest) =>
  post<VisitWarrantyContextView>(api.techFacts(visitId, itemId), body)

/** Kỹ thuật viên chạy lại việc xét các hạng mục chưa chốt của yêu cầu */
export const reevaluateVisitEntitlement = (visitId: string) =>
  post<ItemEntitlementOutcome[]>(api.techEntitlementEvaluation(visitId))

export const recordPolicyFact = (requestId: string, itemId: string, body: PolicyFactRequest) =>
  post<ServiceItemDiagnosisView[]>(api.policyFacts(requestId, itemId), body)

/** Xét lại các hạng mục chưa chốt theo thông tin đã ghi; không quyết gì ngoài luật của backend */
export const reevaluateEntitlement = (requestId: string) =>
  post<ItemEntitlementOutcome[]>(api.entitlementEvaluation(requestId))

export const demandDiagnosisCorrection = (requestId: string, itemId: string, reason: string) =>
  post<unknown>(api.diagnosisCorrection(requestId, itemId), { reason })

export const authorizeUnrepairedReturn = (pickupItemId: string, reason: string) =>
  post<unknown>(api.unrepairedReturn(pickupItemId), { reason })

// Khách
export const acknowledgeReturn = (pickupItemId: string, note: string) =>
  post<unknown>(api.returnAcknowledgement(pickupItemId), { note: note || null })
