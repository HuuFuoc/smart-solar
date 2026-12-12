import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isInAppSigning } from '@/features/contract-review/reviewDisplay'
import { contractKeys } from '@/hooks/useContracts'
import { customerContractKeys } from '@/hooks/useCustomerContracts'
import type { ApiError } from '@/services/api/errors'
import * as service from '@/services/contractSigningService'
import type { SigningViewer } from '@/services/contractSigningService'
import type { SignContractRequest, SigningResetAnswerRequest } from '@/types/req/customerContractSigningReq'
import type { ReadinessDecisionRequest } from '@/types/req/managerTechnicalReq'
import type { SigningRejectRequest } from '@/types/req/staffContractSigningReq'
import type {
  ContractTechnicalReviewView,
  FinalDocumentView,
  InstallationReadinessView,
  PreSurveyEstimateView,
  SigningPackageView,
  TechnicalReviewSummaryView,
} from '@/types/res/contractSigningRes'
import type { PagedResult } from '@/types/res/paymentPlanRes'
import type { ContractWarrantyScheduleView } from '@/types/res/warrantyRes'

export type Reviewer = 'technician' | 'manager'

// Khoá của khách nằm dưới customerContractKeys để thông báo thời gian thực của hợp đồng tự làm mới
export const contractSigningKeys = {
  all: ['contract-signing'] as const,
  queue: () => [...contractSigningKeys.all, 'queue'] as const,
  review: (reviewer: Reviewer, contractId: string) =>
    [...contractSigningKeys.all, 'review', reviewer, contractId] as const,
  package: (viewer: SigningViewer, contractId: string) =>
    viewer === 'customer'
      ? ([...customerContractKeys.all, 'signing', contractId] as const)
      : ([...contractSigningKeys.all, 'package', contractId] as const),
  schedule: (viewer: SigningViewer, contractId: string) =>
    viewer === 'customer'
      ? ([...customerContractKeys.all, 'warranty-schedule', contractId] as const)
      : ([...contractSigningKeys.all, 'warranty-schedule', contractId] as const),
  readiness: (projectId: string) => [...contractSigningKeys.all, 'readiness', projectId] as const,
  estimate: (appointmentId: string) => ['pre-survey-estimate', appointmentId] as const,
}

/** Số ước tính lúc đánh giá sơ bộ; null khi yêu cầu không có. Chỉ để đối chiếu */
export function usePreSurveyEstimateQuery(appointmentId: string | undefined) {
  return useQuery<PreSurveyEstimateView | null, ApiError>({
    queryKey: contractSigningKeys.estimate(appointmentId ?? ''),
    queryFn: async () => (await service.getPreSurveyEstimate(appointmentId!)) ?? null,
    enabled: Boolean(appointmentId),
    staleTime: Infinity,
  })
}

export function useTechnicalReviewQueue(params: { status?: string; page: number; pageSize: number }) {
  return useQuery<PagedResult<TechnicalReviewSummaryView>, ApiError>({
    queryKey: [...contractSigningKeys.queue(), params],
    queryFn: () => service.listTechnicalReviews(params),
    placeholderData: keepPreviousData,
  })
}

export function useTechnicalReviewQuery(reviewer: Reviewer, contractId: string | undefined) {
  return useQuery<ContractTechnicalReviewView, ApiError>({
    queryKey: contractSigningKeys.review(reviewer, contractId ?? ''),
    queryFn: () =>
      reviewer === 'manager' ? service.getManagerReview(contractId!) : service.getTechnicianReview(contractId!),
    enabled: Boolean(contractId),
  })
}

// Lệnh ghi trả bản mới: ghi thẳng vào bộ nhớ đệm để lần bấm sau gửi đúng revision. Lỗi (kể cả revision cũ) thì tải lại
function useReviewMutation<V>(
  reviewer: Reviewer,
  contractId: string,
  run: (v: V) => Promise<ContractTechnicalReviewView>,
) {
  const queryClient = useQueryClient()
  return useMutation<ContractTechnicalReviewView, ApiError, V>({
    mutationFn: run,
    onSuccess: (view) => queryClient.setQueryData(contractSigningKeys.review(reviewer, contractId), view),
    onSettled: () => queryClient.invalidateQueries({ queryKey: contractSigningKeys.all }),
  })
}

export const useSaveSupplementMutation = (contractId: string) =>
  useReviewMutation('technician', contractId, (v: { revision: number; supplement: Record<string, string> }) =>
    service.saveSupplement(contractId, v.revision, v.supplement),
  )

export const useSubmitReviewMutation = (contractId: string) =>
  useReviewMutation('technician', contractId, (revision: number) => service.submitForReview(contractId, revision))

export function useWarrantyScheduleQuery(viewer: SigningViewer, contractId: string | undefined) {
  return useQuery<ContractWarrantyScheduleView, ApiError>({
    queryKey: contractSigningKeys.schedule(viewer, contractId ?? ''),
    queryFn: () => service.getWarrantySchedule(viewer, contractId!),
    enabled: Boolean(contractId),
  })
}

/** PDF đang tạo hoặc đang chờ bên kia ký thì tự tải lại */
const PDF_POLL_MS = 5_000
const WAITING_POLL_MS = 60_000

export function useSigningPackageQuery(viewer: SigningViewer, contractId: string | undefined) {
  return useQuery<SigningPackageView, ApiError>({
    queryKey: contractSigningKeys.package(viewer, contractId ?? ''),
    queryFn: () => service.getSigningPackage(viewer, contractId!),
    enabled: Boolean(contractId),
    refetchInterval: ({ state: { data } }) => {
      const pdf = data?.finalDocument?.status
      if (pdf === 'PENDING' || pdf === 'GENERATING') return PDF_POLL_MS
      return data?.state.startsWith('AWAITING_') ? WAITING_POLL_MS : false
    },
  })
}

/**
 * Gói ký của một hợp đồng 30/70 và cách ký: true là ký trên ứng dụng (Business V4), false là hợp đồng giấy / quy trình cũ hoặc đọc
 * gói ký lỗi (trang giữ các khối cũ), null khi đang tải. Không có `contractId` (hợp đồng trả 100%) thì không gọi và là false
 */
export function useInAppSigning(viewer: SigningViewer, contractId: string | undefined) {
  const query = useSigningPackageQuery(viewer, contractId)
  const inApp = query.data ? isInAppSigning(query.data) : !contractId || query.isError ? false : null
  return { query, inApp }
}

/**
 * Link xem PDF đủ chữ ký ngay trên trang hợp đồng. Xin khi khối hiện; khoá riêng, không nằm dưới khoá gói ký để làm mới gói ký không
 * tải lại khung PDF; bỏ khỏi bộ nhớ ngay khi khối đóng (gcTime 0), không lưu, không log
 */
export function useFinalDocumentLinkQuery(viewer: SigningViewer, contractId: string, fileKey: string | null) {
  return useQuery<Awaited<ReturnType<typeof service.getFinalDocumentUrl>>, ApiError>({
    queryKey: ['final-document-link', viewer, contractId, fileKey ?? ''],
    queryFn: () => service.getFinalDocumentUrl(viewer, contractId, 'inline'),
    enabled: fileKey !== null,
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
    refetchOnWindowFocus: false,
  })
}

function useSigningMutation<V, T = SigningPackageView>(viewer: SigningViewer, run: (v: V) => Promise<T>) {
  const queryClient = useQueryClient()
  return useMutation<T, ApiError, V>({
    mutationFn: run,
    onSettled: () =>
      Promise.all(
        viewer === 'customer'
          ? [queryClient.invalidateQueries({ queryKey: customerContractKeys.all })]
          : [
              // Ký xác nhận / từ chối đổi cả nội dung duyệt và hàng chờ của quản lý, không chỉ gói ký
              queryClient.invalidateQueries({ queryKey: contractSigningKeys.all }),
              queryClient.invalidateQueries({ queryKey: contractKeys.all }),
            ],
      ),
  })
}

export const useCompanySignMutation = (contractId: string) =>
  useSigningMutation('staff', (body: SignContractRequest) => service.signAsCompany(contractId, body))

export const useRejectSigningMutation = (contractId: string) =>
  useSigningMutation('staff', (body: SigningRejectRequest) => service.rejectSigning(contractId, body))

export const useCustomerSignMutation = (contractId: string) =>
  useSigningMutation('customer', (body: SignContractRequest) => service.signAsCustomer(contractId, body))

export const useRequestResetMutation = (contractId: string) =>
  useSigningMutation('staff', (v: { reason: string; signingSession: number }) =>
    service.requestReset(contractId, v.reason, v.signingSession),
  )

export const useRetryFinalDocumentMutation = (contractId: string) =>
  useSigningMutation<void, FinalDocumentView>('staff', () => service.retryFinalDocument(contractId))

export const useWithdrawSignatureMutation = (contractId: string) =>
  useSigningMutation('customer', (v: { reason: string; signingSession: number }) =>
    service.withdrawSignature(contractId, v.reason, v.signingSession),
  )

export const useAnswerResetMutation = (contractId: string) =>
  useSigningMutation('customer', (body: SigningResetAnswerRequest) => service.answerReset(contractId, body))

export function useInstallationReadinessQuery(projectId: string | undefined) {
  return useQuery<InstallationReadinessView, ApiError>({
    queryKey: contractSigningKeys.readiness(projectId ?? ''),
    queryFn: () => service.getInstallationReadiness(projectId!),
    enabled: Boolean(projectId),
  })
}

export function useDecideReadinessMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation<InstallationReadinessView, ApiError, ReadinessDecisionRequest>({
    mutationFn: (body) => service.decideInstallationReadiness(projectId, body),
    onSuccess: (view) => queryClient.setQueryData(contractSigningKeys.readiness(projectId), view),
    onSettled: () => queryClient.invalidateQueries({ queryKey: contractSigningKeys.readiness(projectId) }),
  })
}
