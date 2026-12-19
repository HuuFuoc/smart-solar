import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseQueryResult,
} from '@tanstack/react-query'
import { customerServiceKeys } from '@/hooks/useCustomerServiceRequests'
import { managerAfterSalesKeys } from '@/hooks/useManagerAfterSales'
import { technicianAfterSalesKeys } from '@/hooks/useTechnicianAfterSales'
import type { ApiError } from '@/services/api/errors'
import * as service from '@/services/structuredAfterSalesService'
import type { PolicyFactRequest } from '@/types/req/managerTechnicalReq'
import type { DiagnosisCorrectionRequest } from '@/types/req/technicianWarrantyReq'
import type {
  RepairWarrantyView,
  ServiceItemDiagnosisView,
  VisitWarrantyContextView,
  WarrantyEvaluationView,
} from '@/types/res/structuredAfterSalesRes'
import type { DiagnosticFaultView } from '@/types/res/warrantyRes'

// Khoá đặt dưới khoá yêu cầu / lượt hẹn có sẵn: thao tác và thông báo thời gian thực của yêu cầu làm mới luôn phần này
export const structuredKeys = {
  faults: () => [...technicianAfterSalesKeys.all, 'diagnostic-faults'] as const,
  context: (visitId: string) => [...technicianAfterSalesKeys.visit(visitId), 'warranty-context'] as const,
  preview: (visitId: string, assetId: string | null, faultCode: string) =>
    [...technicianAfterSalesKeys.visit(visitId), 'warranty-preview', assetId ?? '', faultCode] as const,
  diagnosis: (requestId: string) => [...managerAfterSalesKeys.request(requestId), 'diagnosis'] as const,
  repairWarranties: (viewer: 'staff' | 'customer', requestId: string) =>
    [
      ...(viewer === 'staff' ? managerAfterSalesKeys.request(requestId) : customerServiceKeys.request(requestId)),
      'repair-warranties',
    ] as const,
}

/** Mọi mã lỗi đang dùng. Đọc hết các trang, mỗi trang 100 mã */
export function useActiveFaultsQuery(enabled = true) {
  return useQuery<DiagnosticFaultView[], ApiError>({
    queryKey: structuredKeys.faults(),
    queryFn: async () => {
      const load = (page: number) => service.listActiveFaults({ page, pageSize: 100 })
      const first = await load(1)
      const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => load(i + 2)))
      return [first, ...rest].flatMap((p) => p.items)
    },
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useWarrantyContextQuery(visitId: string | undefined, enabled = true) {
  return useQuery<VisitWarrantyContextView, ApiError>({
    queryKey: structuredKeys.context(visitId ?? ''),
    queryFn: () => service.getWarrantyContext(visitId!),
    enabled: enabled && Boolean(visitId),
  })
}

/**
 * Xem thử bảo hành của từng thiết bị với một mã lỗi (POST nhưng backend không lưu gì). Mỗi thiết bị một truy vấn riêng theo khoá thiết bị
 * + mã lỗi, nên kết quả của lần chọn trước không bao giờ hiện cho lựa chọn mới và thiết bị này không mượn kết luận của thiết bị khác.
 * Giữ 5 phút để đổi qua lại không gọi lặp (backend giới hạn số lần đọc). `null` là phần thi công (hạng mục không gắn thiết bị)
 */
export function useEvaluationPreviewsQuery(visitId: string, assetIds: (string | null)[], faultCode: string) {
  return useQueries({
    queries: assetIds.map((assetId) => ({
      queryKey: structuredKeys.preview(visitId, assetId, faultCode),
      queryFn: () => service.previewEvaluation(visitId, { assetId, faultCode }),
      enabled: Boolean(faultCode),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  }) as UseQueryResult<WarrantyEvaluationView, ApiError>[]
}

function useInvalidating<V, T>(run: (v: V) => Promise<T>, ...keys: QueryKey[]) {
  const queryClient = useQueryClient()
  return useMutation<T, ApiError, V>({
    mutationFn: run,
    onSettled: () => Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  })
}

export const useCorrectDiagnosisMutation = (visitId: string) =>
  useInvalidating(
    (v: { itemId: string; body: DiagnosisCorrectionRequest }) => service.correctDiagnosis(visitId, v.itemId, v.body),
    technicianAfterSalesKeys.visit(visitId),
  )

export const useReevaluateVisitEntitlementMutation = (visitId: string) =>
  useInvalidating(() => service.reevaluateVisitEntitlement(visitId), technicianAfterSalesKeys.visit(visitId))

export function useDiagnosisQuery(requestId: string) {
  return useQuery<ServiceItemDiagnosisView[], ApiError>({
    queryKey: structuredKeys.diagnosis(requestId),
    queryFn: () => service.getDiagnosis(requestId),
  })
}

export function useRepairWarrantiesQuery(viewer: 'staff' | 'customer', requestId: string) {
  return useQuery<RepairWarrantyView[], ApiError>({
    queryKey: structuredKeys.repairWarranties(viewer, requestId),
    queryFn: () => service.getRepairWarranties(viewer, requestId),
  })
}

export const useRecordPolicyFactMutation = (requestId: string) =>
  useInvalidating(
    (v: { itemId: string; body: PolicyFactRequest }) => service.recordPolicyFact(requestId, v.itemId, v.body),
    managerAfterSalesKeys.request(requestId),
  )

/** Quản lý chạy lại xét quyền bảo hành tự động (yêu cầu chờ từ trước 14/12, hoặc sau khi ghi ngày kích hoạt bảo hành) */
export const useReevaluateEntitlementMutation = (requestId: string) =>
  useInvalidating(() => service.reevaluateEntitlement(requestId), managerAfterSalesKeys.request(requestId))

export const useDemandCorrectionMutation = (requestId: string) =>
  useInvalidating(
    (v: { itemId: string; reason: string }) => service.demandDiagnosisCorrection(requestId, v.itemId, v.reason),
    managerAfterSalesKeys.request(requestId),
  )

export const useUnrepairedReturnMutation = (requestId: string) =>
  useInvalidating(
    (v: { pickupItemId: string; reason: string }) => service.authorizeUnrepairedReturn(v.pickupItemId, v.reason),
    managerAfterSalesKeys.request(requestId),
  )

export const useAcknowledgeReturnMutation = (requestId: string) =>
  useInvalidating(
    (v: { pickupItemId: string; note: string }) => service.acknowledgeReturn(v.pickupItemId, v.note),
    customerServiceKeys.request(requestId),
  )
