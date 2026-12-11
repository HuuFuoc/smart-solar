import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { customerServiceKeys } from '@/hooks/useCustomerServiceRequests'
import { managerAfterSalesKeys } from '@/hooks/useManagerAfterSales'
import { salesAfterSalesKeys } from '@/hooks/useSalesAfterSales'
import { technicianAfterSalesKeys } from '@/hooks/useTechnicianAfterSales'
import type { ApiError } from '@/services/api/errors'
import * as service from '@/services/structuredAfterSalesService'
import type { SettleRefundRequest } from '@/types/req/afterSalesRefundsReq'
import type { PolicyFactRequest } from '@/types/req/managerTechnicalReq'
import type { DiagnosisCorrectionRequest } from '@/types/req/technicianWarrantyReq'
import type { PagedResult } from '@/types/res/paymentPlanRes'
import type {
  RefundView,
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
  diagnosis: (requestId: string) => [...managerAfterSalesKeys.request(requestId), 'diagnosis'] as const,
  repairWarranties: (viewer: 'staff' | 'customer', requestId: string) =>
    [
      ...(viewer === 'staff' ? managerAfterSalesKeys.request(requestId) : customerServiceKeys.request(requestId)),
      'repair-warranties',
    ] as const,
  refunds: () => ['after-sales-refunds'] as const,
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

export function usePreviewEvaluationMutation(visitId: string) {
  return useMutation<WarrantyEvaluationView, ApiError, { assetId: string | null; faultCode: string }>({
    mutationFn: (body) => service.previewEvaluation(visitId, body),
  })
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

export const useDemandCorrectionMutation = (requestId: string) =>
  useInvalidating(
    (v: { itemId: string; reason: string }) => service.demandDiagnosisCorrection(requestId, v.itemId, v.reason),
    managerAfterSalesKeys.request(requestId),
  )

export const useChargeableReplacementMutation = (requestId: string) =>
  useInvalidating(
    (v: { pickupItemId: string; reason: string }) => service.proposeChargeableReplacement(v.pickupItemId, v.reason),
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

export function useRefundsQuery(params: { status?: string; page: number; pageSize: number }) {
  return useQuery<PagedResult<RefundView>, ApiError>({
    queryKey: [...structuredKeys.refunds(), params],
    queryFn: () => service.listRefunds(params),
    placeholderData: keepPreviousData,
  })
}

export const useSettleRefundMutation = () =>
  useInvalidating(
    (v: { refundId: string; body: SettleRefundRequest }) => service.settleRefund(v.refundId, v.body),
    structuredKeys.refunds(),
  )

export const useReviewRefundMutation = (requestId: string) =>
  useInvalidating(
    (v: { pickupItemId: string; refundAmount: number; reason: string }) =>
      service.reviewRefund(v.pickupItemId, v.refundAmount, v.reason),
    structuredKeys.refunds(),
    managerAfterSalesKeys.request(requestId),
    salesAfterSalesKeys.all,
  )
