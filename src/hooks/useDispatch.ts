import { useMutation, useQueries, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { isActiveDispatch } from '@/features/dispatch/dispatchDisplay'
import { canBook } from '@/features/scheduling/schedulingDisplay'
import { bookingKeys } from '@/hooks/useBooking'
import * as dispatchService from '@/services/dispatchService'
import type { DispatchQueue, DispatchTechnicianBody } from '@/services/dispatchService'
import type { ApiError } from '@/services/api/errors'
import type { CustomerSurveyRequestView } from '@/types/res/customerSurveyRequestsRes'
import type {
  CustomerDispatchView,
  DispatchCandidatesView,
  DispatchStaffView,
  DispatchStatus,
  PreferredWindowView,
} from '@/types/res/dispatchRes'

// Điều phối kỹ thuật viên. Mọi thao tác (kể cả lỗi 409) đều tải lại vì nhân viên và khách cùng sửa một yêu cầu

export const dispatchKeys = {
  all: ['dispatch'] as const,
  mine: (surveyRequestId: string) => [...dispatchKeys.all, 'mine', surveyRequestId] as const,
  queue: (scope: QueueScope) => [...dispatchKeys.all, 'queue', scope] as const,
  detail: (id: string) => [...dispatchKeys.all, 'detail', id] as const,
  candidates: (id: string, startsAt: string) => [...dispatchKeys.all, 'candidates', id, startsAt] as const,
}

/** Đề xuất có hạn trả lời nên tải lại mỗi phút */
const REFRESH_MS = 60_000
/** Chỉ tự tải lại khi đang chờ nhân viên hoặc chờ khách trả lời; chưa có hay đã xong thì thao tác của khách mới làm mới */
const refetchWhileActive = (query: { state: { data?: CustomerDispatchView | null } }) =>
  isActiveDispatch(query.state.data?.status) ? REFRESH_MS : false
/** Danh sách gọi API này cho từng yêu cầu, mà backend chỉ cho 20 lượt mỗi phút chung với giờ trống: đổi trang không gọi lại */
const LIST_STALE_MS = 5 * 60_000

export function useMyDispatchQuery(surveyRequestId: string | undefined, { enabled = true } = {}) {
  return useQuery<CustomerDispatchView | null, ApiError>({
    queryKey: dispatchKeys.mine(surveyRequestId ?? ''),
    queryFn: () => dispatchService.getMyDispatchRequest(surveyRequestId!),
    enabled: Boolean(surveyRequestId) && enabled,
    refetchInterval: refetchWhileActive,
  })
}

// Hàm cố định để useQueries chỉ dựng lại Map khi dữ liệu đổi
function byRequest(results: UseQueryResult<CustomerDispatchView | null>[]) {
  const dispatches = new Map<string, CustomerDispatchView>()
  for (const r of results) if (r.data) dispatches.set(r.data.surveyRequestId, r.data)
  return { dispatches, pending: results.some((r) => r.isPending) }
}

/**
 * Yêu cầu điều phối của các yêu cầu khảo sát chưa có lịch, cho danh sách và số đỏ (danh sách của BE chưa có trạng thái
 * này). Dùng chung cache với màn chi tiết; chỉ tự tải lại khi đang chờ nhân viên hoặc chờ khách trả lời
 */
export function useMyDispatchesQuery(
  requests: CustomerSurveyRequestView[] | undefined,
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQueries({
    queries: (requests ?? []).filter(canBook).map((r) => ({
      queryKey: dispatchKeys.mine(r.surveyRequestId),
      queryFn: () => dispatchService.getMyDispatchRequest(r.surveyRequestId),
      refetchInterval: refetchWhileActive,
      staleTime: LIST_STALE_MS,
      // Mỗi yêu cầu một lượt gọi: lỗi 5xx mà thử lại thì nhân lên theo số yêu cầu; lần mở trang sau sẽ hỏi lại
      retry: false,
      enabled,
    })),
    combine: byRequest,
  })
}

// Đồng ý đề xuất thì yêu cầu khảo sát có lịch mới, nên tải lại cả yêu cầu của khách
function useInvalidateCustomerDispatch() {
  const queryClient = useQueryClient()
  return (surveyRequestId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: dispatchKeys.mine(surveyRequestId) }),
      queryClient.invalidateQueries({ queryKey: bookingKeys.all }),
    ])
}

export function useCreateDispatchMutation() {
  const invalidate = useInvalidateCustomerDispatch()
  return useMutation<
    CustomerDispatchView,
    ApiError,
    { surveyRequestId: string; preferredWindows: PreferredWindowView[]; note: string | null }
  >({
    mutationFn: ({ surveyRequestId, ...body }) => dispatchService.createDispatchRequest(surveyRequestId, body),
    onSettled: (_data, _error, { surveyRequestId }) => invalidate(surveyRequestId),
  })
}

export function useAnswerProposalMutation() {
  const invalidate = useInvalidateCustomerDispatch()
  return useMutation<
    CustomerDispatchView,
    ApiError,
    { surveyRequestId: string; proposalId: string; revision: number; accept: boolean; reason?: string | null }
  >({
    mutationFn: ({ surveyRequestId, proposalId, revision, accept, reason }) =>
      accept
        ? dispatchService.acceptProposal(surveyRequestId, proposalId, revision)
        : dispatchService.declineProposal(surveyRequestId, proposalId, revision, reason ?? null),
    onSettled: (_data, _error, { surveyRequestId }) => invalidate(surveyRequestId),
  })
}

export function useCancelDispatchMutation() {
  const invalidate = useInvalidateCustomerDispatch()
  return useMutation<CustomerDispatchView, ApiError, { surveyRequestId: string; reason: string | null }>({
    mutationFn: ({ surveyRequestId, reason }) => dispatchService.cancelDispatchRequest(surveyRequestId, reason),
    onSettled: (_data, _error, { surveyRequestId }) => invalidate(surveyRequestId),
  })
}

/** Đang cần làm (chờ xếp, chờ khách trả lời) và đã xong */
const QUEUE_STATUSES = {
  active: ['OPEN', 'PROPOSAL_PENDING'],
  done: ['ASSIGNED', 'UNSERVICEABLE', 'CLOSED'],
} as const satisfies Record<string, readonly DispatchStatus[]>
type QueueScope = keyof typeof QUEUE_STATUSES

/**
 * `enabled`: menu chỉ gọi khi đã chắc là quản lý / quản trị. `done`: yêu cầu đã xong, chỉ lấy các yêu cầu gần đây
 * và không tự tải lại (thao tác của nhân viên vẫn làm mới)
 */
export function useDispatchQueueQuery({ enabled = true, done = false }: { enabled?: boolean; done?: boolean } = {}) {
  const scope: QueueScope = done ? 'done' : 'active'
  return useQuery<DispatchQueue, ApiError>({
    queryKey: dispatchKeys.queue(scope),
    queryFn: () => dispatchService.listDispatchRequests(QUEUE_STATUSES[scope], { latest: done }),
    refetchInterval: done ? false : REFRESH_MS,
    enabled,
  })
}

export function useDispatchRequestQuery(id: string | undefined) {
  return useQuery<DispatchStaffView, ApiError>({
    queryKey: dispatchKeys.detail(id ?? ''),
    queryFn: () => dispatchService.getDispatchRequest(id!),
    enabled: Boolean(id),
    refetchInterval: REFRESH_MS,
  })
}

export function useDispatchCandidatesQuery(id: string | undefined, startsAt: string | null) {
  return useQuery<DispatchCandidatesView, ApiError>({
    queryKey: dispatchKeys.candidates(id ?? '', startsAt ?? ''),
    queryFn: () => dispatchService.getDispatchCandidates(id!, startsAt!),
    enabled: Boolean(id && startsAt),
    staleTime: 30_000,
    retry: false,
  })
}

function useStaffDispatchMutation<Vars>(action: (vars: Vars) => Promise<DispatchStaffView>) {
  const queryClient = useQueryClient()
  return useMutation<DispatchStaffView, ApiError, Vars>({
    mutationFn: action,
    onSettled: () => queryClient.invalidateQueries({ queryKey: dispatchKeys.all }),
  })
}

export function useDispatchTechnicianMutation() {
  return useStaffDispatchMutation<{ id: string; body: DispatchTechnicianBody; propose: boolean }>(
    ({ id, body, propose }) =>
      propose ? dispatchService.proposeDispatch(id, body) : dispatchService.assignDispatch(id, body),
  )
}

export function useWithdrawProposalMutation() {
  return useStaffDispatchMutation<{ id: string; proposalId: string; reason: string | null }>(
    ({ id, proposalId, reason }) => dispatchService.withdrawProposal(id, proposalId, reason),
  )
}

export function useResolveDispatchMutation() {
  return useStaffDispatchMutation<{ id: string; reason: string; revision: number; unserviceable: boolean }>(
    ({ id, reason, revision, unserviceable }) =>
      unserviceable
        ? dispatchService.markUnserviceable(id, reason, revision)
        : dispatchService.closeDispatchRequest(id, reason, revision),
  )
}
