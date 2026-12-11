import { get, post, put } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'
import type { SignatoryRequest } from '@/types/req/adminContractSignatoriesReq'
import type { FaultRequest, PolicyRequest } from '@/types/req/adminWarrantyReq'
import type { PagedResult } from '@/types/res/paymentPlanRes'
import type {
  BusinessV3ReadinessView,
  DiagnosticFaultView,
  SignatoryView,
  WarrantyPolicyView,
} from '@/types/res/warrantyRes'

// Cấu hình trước khi vận hành quy trình mới: người ký của công ty, mã lỗi, chính sách bảo hành. Quản trị soạn, chỉ quản lý kích hoạt
// chính sách; quản trị gọi đường của quản lý (và ngược lại) đều bị 403

/** Cổng nào gọi đường đó */
export type ConfigRole = 'admin' | 'manager'

export type FaultQuery = { scope?: string; active?: boolean; search?: string; page?: number; pageSize?: number }
export type PolicyQuery = { category?: string; productId?: string; status?: string; page?: number; pageSize?: number }

export const getBusinessReadiness = () => get<BusinessV3ReadinessView>(ENDPOINTS.businessV3.readiness)

export const listSignatories = (includeRevoked: boolean) =>
  get<SignatoryView[]>(ENDPOINTS.businessV3.signatories, { params: { includeRevoked } })

export const authorizeSignatory = (body: SignatoryRequest) =>
  post<SignatoryView>(ENDPOINTS.businessV3.signatories, body)

export const revokeSignatory = (signatoryId: string, reason: string) =>
  post<SignatoryView>(ENDPOINTS.businessV3.revokeSignatory(signatoryId), { reason })

const apiOf = (role: ConfigRole) => (role === 'admin' ? ENDPOINTS.adminWarranty : ENDPOINTS.managerWarranty)

export const listFaults = (role: ConfigRole, params: FaultQuery) =>
  get<PagedResult<DiagnosticFaultView>>(apiOf(role).faults, { params })

export const createFault = (body: FaultRequest) => post<DiagnosticFaultView>(ENDPOINTS.adminWarranty.faults, body)

export const updateFault = (faultId: string, body: FaultRequest) =>
  put<DiagnosticFaultView>(ENDPOINTS.adminWarranty.fault(faultId), body)

export const listPolicies = (role: ConfigRole, params: PolicyQuery) =>
  get<PagedResult<WarrantyPolicyView>>(apiOf(role).policies, { params })

export const createPolicy = (body: PolicyRequest) => post<WarrantyPolicyView>(ENDPOINTS.adminWarranty.policies, body)

export const updatePolicy = (policyId: string, body: PolicyRequest) =>
  put<WarrantyPolicyView>(ENDPOINTS.adminWarranty.policy(policyId), body)

export const retirePolicy = (policyId: string, expectedRevision: number) =>
  post<WarrantyPolicyView>(ENDPOINTS.adminWarranty.retirePolicy(policyId), { expectedRevision })

export const activatePolicy = (policyId: string, expectedRevision: number) =>
  post<WarrantyPolicyView>(ENDPOINTS.managerWarranty.activatePolicy(policyId), { expectedRevision })
