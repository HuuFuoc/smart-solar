import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as managerService from '@/services/managerAfterSalesService'
import type { BundledPackageQuery, StaffSubscriptionQuery } from '@/services/managerAfterSalesService'
import type { ApiError } from '@/services/api/errors'
import { managerInstallationKeys } from '@/hooks/useManagerInstallations'
import type { AfterSalesReasonRequest } from '@/types/req/customerAfterSalesReq'
import type {
  AssetCorrectionRequest,
  AssignTaskRequest,
  CancellationDecisionRequest,
  CoverageRequest,
  DecisionRequest,
  DisputeReviewRequest,
  DuplicateRequest,
  ScheduleVisitRequest,
  StopWorkRequest,
} from '@/types/req/managerAfterSalesReq'
import type { WarrantyActivationBody } from '@/services/managerAfterSalesService'
import { uploadFile } from '@/services/fileService'
import {
  failedBody,
  replacementBody,
  type FailedDraft,
  type ReplacementDraft,
} from '@/features/after-sales/pickupRules'
import type { EquipmentRecordView, PickupReceiptView } from '@/types/res/equipmentPickupRes'
import type { InstalledAssetView, ServiceRequestSummary, ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { BundledPackageView, SalesAssigneeView, StaffSubscriptionView } from '@/types/res/managerAfterSalesRes'
import type { PagedResult } from '@/types/res/paymentPlanRes'
import type { SalesTaskView } from '@/types/res/salesAfterSalesRes'

// Yêu cầu bảo hành, sửa chữa, bảo trì phía quản lý / quản trị. Không tự gửi lại khi bị 409: tải lại rồi để người dùng làm lại

export const managerAfterSalesKeys = {
  all: ['manager-after-sales'] as const,
  requests: () => [...managerAfterSalesKeys.all, 'requests'] as const,
  request: (requestId: string) => [...managerAfterSalesKeys.requests(), requestId] as const,
  tasks: (status?: string) => [...managerAfterSalesKeys.all, 'tasks', status ?? 'all'] as const,
  equipment: (requestId: string) => [...managerAfterSalesKeys.all, 'equipment', requestId] as const,
  warrantyExtensions: (projectId: string) => [...managerAfterSalesKeys.all, 'warranty-extensions', projectId] as const,
  subscriptions: () => [...managerAfterSalesKeys.all, 'subscriptions'] as const,
  subscriptionPage: (q: StaffSubscriptionQuery) => [...managerAfterSalesKeys.subscriptions(), 'page', q] as const,
  subscription: (subscriptionId: string) => [...managerAfterSalesKeys.subscriptions(), 'one', subscriptionId] as const,
  salesAssignees: () => [...managerAfterSalesKeys.all, 'sales-assignees'] as const,
  bundledPackages: () => [...managerAfterSalesKeys.all, 'bundled-packages'] as const,
  bundledPage: (q: BundledPackageQuery) => [...managerAfterSalesKeys.bundledPackages(), q] as const,
}

type Options = { enabled?: boolean }

/** `enabled`: menu chỉ gọi khi đã chắc là quản lý / quản trị */
export function useServiceRequestsQuery({ enabled = true }: Options = {}) {
  return useQuery<ServiceRequestSummary[], ApiError>({
    queryKey: managerAfterSalesKeys.requests(),
    queryFn: managerService.listRequests,
    refetchInterval: 60_000,
    enabled,
  })
}

export function useServiceRequestQuery(requestId: string | undefined | null) {
  return useQuery<ServiceRequestView, ApiError>({
    queryKey: managerAfterSalesKeys.request(requestId ?? ''),
    queryFn: () => managerService.getRequest(requestId!),
    enabled: Boolean(requestId),
  })
}

/** Hàng việc của kinh doanh, `status` gửi thẳng lên backend (không truyền là mọi trạng thái) */
export function useSalesTasksQuery(status?: string, { enabled = true }: Options = {}) {
  return useQuery<SalesTaskView[], ApiError>({
    queryKey: managerAfterSalesKeys.tasks(status),
    queryFn: () => managerService.listTasks(status),
    refetchInterval: 60_000,
    enabled,
  })
}

/** Mutation trên một yêu cầu; xong (kể cả lỗi) thì tải lại danh sách và chi tiết */
function useRequestMutation<Body>(action: (requestId: string, body: Body) => Promise<ServiceRequestView>) {
  const queryClient = useQueryClient()
  return useMutation<ServiceRequestView, ApiError, { requestId: string; body: Body }>({
    mutationFn: ({ requestId, body }) => action(requestId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: managerAfterSalesKeys.requests() }),
  })
}

export function useScheduleVisitMutation() {
  return useRequestMutation<ScheduleVisitRequest>(managerService.scheduleVisit)
}

export function useDecideCoverageMutation() {
  return useRequestMutation<CoverageRequest>(managerService.decideCoverage)
}

export function useReviewDisputeMutation() {
  return useRequestMutation<DisputeReviewRequest>(managerService.reviewDispute)
}

export function useDecideCancellationMutation() {
  return useRequestMutation<CancellationDecisionRequest>(managerService.decideCancellation)
}

export function useDecideClaimMutation() {
  return useRequestMutation<DecisionRequest>(managerService.decideClaim)
}

export function useMarkDuplicateMutation() {
  return useRequestMutation<DuplicateRequest>(managerService.markDuplicate)
}

export function useStopWorkMutation() {
  return useRequestMutation<StopWorkRequest>(managerService.stopWork)
}

export function useMarkNotFulfilledMutation() {
  return useRequestMutation<AfterSalesReasonRequest>(managerService.markNotFulfilled)
}

/** Thiết bị đọc từ chi tiết công trình, nên tải lại công trình và yêu cầu */
export function useCorrectAssetMutation() {
  const queryClient = useQueryClient()
  return useMutation<InstalledAssetView, ApiError, { assetId: string; body: AssetCorrectionRequest }>({
    mutationFn: ({ assetId, body }) => managerService.correctAsset(assetId, body),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: managerInstallationKeys.all })
      void queryClient.invalidateQueries({ queryKey: managerAfterSalesKeys.requests() })
    },
  })
}

/**
 * Người nhận việc chọn được (kinh doanh đang hoạt động). Backend chỉ có danh sách tài khoản cho quản trị, nên cổng quản lý
 * không tải (và không giao việc được)
 */
export function useSalesAssigneesQuery({ enabled = true }: Options = {}) {
  return useQuery<SalesAssigneeView[], ApiError>({
    queryKey: managerAfterSalesKeys.salesAssignees(),
    queryFn: managerService.listSalesAssignees,
    enabled,
  })
}

/** Giao / giao lại: tải lại mọi bộ lọc của hàng việc (kể cả khi lỗi, vd. người khác vừa nhận) */
export function useAssignTaskMutation() {
  const queryClient = useQueryClient()
  return useMutation<SalesTaskView, ApiError, { taskId: string; body: AssignTaskRequest }>({
    mutationFn: ({ taskId, body }) => managerService.assignTask(taskId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...managerAfterSalesKeys.all, 'tasks'] }),
  })
}

export function useRecordWarrantyActivationMutation() {
  const queryClient = useQueryClient()
  return useMutation<InstalledAssetView, ApiError, { assetId: string; body: WarrantyActivationBody }>({
    mutationFn: ({ assetId, body }) => managerService.recordWarrantyActivation(assetId, body),
    // Ô "Bảo hành của hãng" ở form chi phí đọc hạn từ danh sách thiết bị của yêu cầu
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...managerAfterSalesKeys.all, 'equipment'] }),
  })
}

/** Một trang gói đi kèm hợp đồng (lọc và phân trang ở server). Giữ trang cũ trên màn trong lúc tải trang mới */
export function useBundledPackagesQuery(q: BundledPackageQuery, { enabled = true }: Options = {}) {
  return useQuery<PagedResult<BundledPackageView>, ApiError>({
    queryKey: managerAfterSalesKeys.bundledPage(q),
    queryFn: () => managerService.listBundledPackages(q),
    placeholderData: keepPreviousData,
    enabled,
  })
}

/** Đối soát lại một gói; xong (kể cả lỗi) thì tải lại danh sách để thấy trạng thái thật của backend */
export function useReconcileBundledPackageMutation() {
  const queryClient = useQueryClient()
  return useMutation<BundledPackageView, ApiError, string>({
    mutationFn: managerService.reconcileBundledPackage,
    onSettled: () => queryClient.invalidateQueries({ queryKey: managerAfterSalesKeys.bundledPackages() }),
  })
}

/** Thiết bị của công trình kèm hạn bảo hành của hãng (để xét bảo hành của hãng) */
/** Gói khách đã mua, phân trang ở server */
export function useStaffSubscriptionsQuery(q: StaffSubscriptionQuery) {
  return useQuery<PagedResult<StaffSubscriptionView>, ApiError>({
    queryKey: managerAfterSalesKeys.subscriptionPage(q),
    queryFn: () => managerService.listStaffSubscriptions(q),
    placeholderData: keepPreviousData,
  })
}

export function useStaffSubscriptionQuery(subscriptionId: string | null | undefined) {
  return useQuery<StaffSubscriptionView, ApiError>({
    queryKey: managerAfterSalesKeys.subscription(subscriptionId ?? ''),
    queryFn: () => managerService.getStaffSubscription(subscriptionId!),
    enabled: Boolean(subscriptionId),
  })
}

/** Kỳ gia hạn bảo hành của công trình, để biết tấm pin nào được chọn "gia hạn bảo hành" */
export function useProjectWarrantyExtensionsQuery(projectId: string | undefined) {
  return useQuery<StaffSubscriptionView[], ApiError>({
    queryKey: managerAfterSalesKeys.warrantyExtensions(projectId ?? ''),
    queryFn: () => managerService.listProjectWarrantyExtensions(projectId!),
    enabled: Boolean(projectId),
  })
}

export function useRequestEquipmentQuery(requestId: string | undefined) {
  return useQuery<EquipmentRecordView[], ApiError>({
    queryKey: managerAfterSalesKeys.equipment(requestId ?? ''),
    queryFn: () => managerService.listRequestEquipment(requestId!),
    enabled: Boolean(requestId),
  })
}

/** Ghi trên phiếu nhận thiết bị; xong (kể cả lỗi) thì tải lại yêu cầu, vì phiếu nằm trong chi tiết yêu cầu */
function usePickupWrite<V>(write: (variables: V) => Promise<PickupReceiptView>) {
  const queryClient = useQueryClient()
  return useMutation<PickupReceiptView, ApiError, V>({
    mutationFn: write,
    onSettled: () => queryClient.invalidateQueries({ queryKey: managerAfterSalesKeys.all }),
  })
}

export function useUpdatePickupTrackingMutation() {
  return usePickupWrite(
    ({
      receiptId,
      reference,
      expectedReturnAt,
      revision,
    }: {
      receiptId: string
      reference: string
      expectedReturnAt: string | null
      revision: number
    }) =>
      managerService.updatePickupTracking(receiptId, {
        manufacturerReference: reference.trim() || null,
        expectedReturnAt,
        expectedRevision: revision,
      }),
  )
}

export function useRecordRepairedMutation() {
  return usePickupWrite(
    ({ pickupItemId, receivedBackAt, note }: { pickupItemId: string; receivedBackAt: string | null; note: string }) =>
      managerService.recordPickupOutcome(pickupItemId, {
        repairOutcome: 'REPAIRED',
        receivedBackAt,
        note: note.trim() || null,
      }),
  )
}

export function useRecordNotRepairedMutation() {
  return usePickupWrite(async ({ pickupItemId, draft }: { pickupItemId: string; draft: FailedDraft }) => {
    const evidence = await uploadFile(draft.evidence!, 'SERVICE_EVIDENCE')
    return managerService.recordPickupOutcome(pickupItemId, failedBody(draft, evidence.fileId))
  })
}

export function useMarkReadyForReturnMutation() {
  return usePickupWrite((pickupItemId: string) => managerService.markPickupReadyForReturn(pickupItemId))
}

export function useApproveReplacementMutation() {
  return usePickupWrite(async ({ pickupItemId, draft }: { pickupItemId: string; draft: ReplacementDraft }) => {
    const evidence = await uploadFile(draft.evidence!, 'SERVICE_EVIDENCE')
    return managerService.approvePickupReplacement(pickupItemId, replacementBody(draft, evidence.fileId))
  })
}
