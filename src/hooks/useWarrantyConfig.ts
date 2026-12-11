import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ApiError } from '@/services/api/errors'
import * as service from '@/services/warrantyConfigService'
import type { ConfigRole, FaultQuery, PolicyQuery } from '@/services/warrantyConfigService'
import type { SignatoryRequest } from '@/types/req/adminContractSignatoriesReq'
import type { FaultRequest, PolicyRequest } from '@/types/req/adminWarrantyReq'
import type { PagedResult } from '@/types/res/paymentPlanRes'
import type {
  BusinessV3ReadinessView,
  DiagnosticFaultView,
  SignatoryView,
  WarrantyPolicyView,
} from '@/types/res/warrantyRes'

export const warrantyConfigKeys = {
  all: ['warranty-config'] as const,
  readiness: () => [...warrantyConfigKeys.all, 'readiness'] as const,
  signatories: (includeRevoked: boolean) => [...warrantyConfigKeys.all, 'signatories', includeRevoked] as const,
  faults: (role: ConfigRole, q: FaultQuery) => [...warrantyConfigKeys.all, 'faults', role, q] as const,
  allFaults: () => [...warrantyConfigKeys.all, 'faults', 'all-active'] as const,
  policies: (role: ConfigRole, q: PolicyQuery) => [...warrantyConfigKeys.all, 'policies', role, q] as const,
}

export function useBusinessReadinessQuery() {
  return useQuery<BusinessV3ReadinessView, ApiError>({
    queryKey: warrantyConfigKeys.readiness(),
    queryFn: service.getBusinessReadiness,
  })
}

export function useSignatoriesQuery(includeRevoked: boolean) {
  return useQuery<SignatoryView[], ApiError>({
    queryKey: warrantyConfigKeys.signatories(includeRevoked),
    queryFn: () => service.listSignatories(includeRevoked),
    placeholderData: keepPreviousData,
  })
}

export function useFaultsQuery(role: ConfigRole, q: FaultQuery) {
  return useQuery<PagedResult<DiagnosticFaultView>, ApiError>({
    queryKey: warrantyConfigKeys.faults(role, q),
    queryFn: () => service.listFaults(role, q),
    placeholderData: keepPreviousData,
  })
}

/** Mọi mã lỗi đang dùng, để chọn vào chính sách. Đọc hết các trang, mỗi trang 100 mã */
export function useAllActiveFaultsQuery(enabled: boolean) {
  return useQuery<DiagnosticFaultView[], ApiError>({
    queryKey: warrantyConfigKeys.allFaults(),
    queryFn: async () => {
      const load = (page: number) => service.listFaults('admin', { active: true, page, pageSize: 100 })
      const first = await load(1)
      const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => load(i + 2)))
      return [first, ...rest].flatMap((p) => p.items)
    },
    enabled,
  })
}

export function usePoliciesQuery(role: ConfigRole, q: PolicyQuery, enabled = true) {
  return useQuery<PagedResult<WarrantyPolicyView>, ApiError>({
    queryKey: warrantyConfigKeys.policies(role, q),
    queryFn: () => service.listPolicies(role, q),
    placeholderData: keepPreviousData,
    enabled,
  })
}

// Mọi lệnh ghi tải lại cả nhóm: lỗi revision cũ thì người dùng thấy ngay bản mới, và màn Sẵn sàng vận hành đổi theo
function useConfigMutation<T, V>(mutationFn: (v: V) => Promise<T>) {
  const queryClient = useQueryClient()
  return useMutation<T, ApiError, V>({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: warrantyConfigKeys.all }),
  })
}

export const useAuthorizeSignatoryMutation = () =>
  useConfigMutation((body: SignatoryRequest) => service.authorizeSignatory(body))

export const useRevokeSignatoryMutation = () =>
  useConfigMutation((v: { signatoryId: string; reason: string }) => service.revokeSignatory(v.signatoryId, v.reason))

export const useSaveFaultMutation = () =>
  useConfigMutation((v: { faultId: string | null; body: FaultRequest }) =>
    v.faultId ? service.updateFault(v.faultId, v.body) : service.createFault(v.body),
  )

export const useSavePolicyMutation = () =>
  useConfigMutation((v: { policyId: string | null; body: PolicyRequest }) =>
    v.policyId ? service.updatePolicy(v.policyId, v.body) : service.createPolicy(v.body),
  )

export const useRetirePolicyMutation = () =>
  useConfigMutation((p: WarrantyPolicyView) => service.retirePolicy(p.policyId, p.revision))

export const useActivatePolicyMutation = () =>
  useConfigMutation((p: WarrantyPolicyView) => service.activatePolicy(p.policyId, p.revision))
