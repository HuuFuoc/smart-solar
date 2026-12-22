import type { PackageDisclosureAcknowledgementRequest, PurchaseRequest } from '@/types/req/customerAfterSalesReq'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { PAYABLE_ATTEMPT_STATUSES } from '@/common/afterSales'
import { customerContractKeys } from '@/hooks/useCustomerContracts'
import * as afterSalesService from '@/services/customerAfterSalesService'
import type { ApiError } from '@/services/api/errors'
import type {
  PackageDisclosureAcknowledgementView,
  PackageDisclosureView,
  PackagePaymentView,
  PackageView,
  PanelEligibilityView,
  PaymentAttemptView,
  PurchaseView,
  ServicePackageKind,
  SubscriptionView,
} from '@/types/res/customerAfterSalesRes'

// Gói dịch vụ của khách. Không cập nhật lạc quan: mua / huỷ xong (kể cả lỗi) tải lại gói đã mua từ server, vì backend
// có thể đã ghi đơn dù không tạo được link PayOS. Link thanh toán được hỏi lại định kỳ khi còn chờ trả tiền

export const customerAfterSalesKeys = {
  all: ['customer-after-sales'] as const,
  packages: (kind: ServicePackageKind) => [...customerAfterSalesKeys.all, 'packages', kind] as const,
  subscriptions: () => [...customerAfterSalesKeys.all, 'subscriptions'] as const,
  payment: (attemptId: string) => [...customerAfterSalesKeys.all, 'payment', attemptId] as const,
  packagePayment: (attemptId: string) => [...customerAfterSalesKeys.all, 'package-payment', attemptId] as const,
  panelCoverage: (contractId: string) => [...customerAfterSalesKeys.all, 'panel-coverage', contractId] as const,
  // Nằm dưới panel-coverage: mọi lần tải lại tấm pin (mua xong, gói tin realtime) cũng tải lại bản công bố
  packageDisclosure: (contractId: string, key: string) =>
    [...customerAfterSalesKeys.all, 'panel-coverage', contractId, 'disclosure', key] as const,
}

// Backend giới hạn 30 lần xem trạng thái thanh toán mỗi phút: 5 giây một lần (12 lần) vẫn dư
const PAYMENT_POLL_MS = 5_000

/** Link PayOS đã quá hạn theo đồng hồ máy: thôi hỏi lại */
const pastExpiry = (expiresAt: string | null | undefined) =>
  expiresAt != null && new Date(expiresAt).getTime() <= Date.now()

const isPayable = (status: string | undefined) => status !== undefined && PAYABLE_ATTEMPT_STATUSES.includes(status)

export function usePackagesQuery(kind: ServicePackageKind) {
  return useQuery<PackageView[], ApiError>({
    queryKey: customerAfterSalesKeys.packages(kind),
    queryFn: () => afterSalesService.listPackages(kind),
  })
}

export function useSubscriptionsQuery({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery<SubscriptionView[], ApiError>({
    queryKey: customerAfterSalesKeys.subscriptions(),
    queryFn: afterSalesService.listSubscriptions,
    // Tự tải lại để số đỏ trên menu cập nhật
    refetchInterval: 60_000,
    enabled,
  })
}

export function usePurchaseMutation() {
  const queryClient = useQueryClient()
  return useMutation<PurchaseView, ApiError, PurchaseRequest>({
    mutationFn: afterSalesService.purchase,
    onSuccess: (view) =>
      queryClient.setQueryData(customerAfterSalesKeys.payment(view.checkout.paymentAttemptId), view.checkout),
    // Lỗi gói ngừng bán / hợp đồng đã thanh toán / tấm pin vừa có người mua cũng cần danh sách mới (kể cả số tấm còn mua được), và đợi
    // có số mới rồi mới cho chọn lại. Mua được thì tải lại ở nền: có đơn là mở ngay mã QR, không bắt khách chờ
    onSettled: (_view, error) => {
      const refresh = Promise.all([
        queryClient.invalidateQueries({ queryKey: customerAfterSalesKeys.all }),
        queryClient.invalidateQueries({ queryKey: customerContractKeys.all }),
      ])
      return error ? refresh : undefined
    },
  })
}

/**
 * Tấm pin và số tấm còn mua được của một hợp đồng (gói PER_PANEL). Không tự tải lại theo giờ: tải lại khi mua xong, khi link thanh
 * toán đã xong và khi bấm thử lại
 */
export function usePanelCoverageQuery(
  contractId: string | null | undefined,
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQuery<PanelEligibilityView, ApiError>({
    queryKey: customerAfterSalesKeys.panelCoverage(contractId ?? ''),
    queryFn: () => afterSalesService.getPanelCoverage(contractId!),
    enabled: enabled && Boolean(contractId),
  })
}

/**
 * Bản công bố các tấm đang mang đi sửa trong lựa chọn (backend eaea35b). Chỉ gọi khi lựa chọn có tấm như vậy. Không giữ bản cũ lâu:
 * token phải khớp tình trạng hiện tại của tấm
 */
export function usePackageDisclosureQuery(
  contractId: string | null | undefined,
  assetIds: string[],
  { enabled = true }: { enabled?: boolean } = {},
) {
  const key = assetIds.join(',')
  return useQuery<PackageDisclosureView, ApiError>({
    queryKey: customerAfterSalesKeys.packageDisclosure(contractId ?? '', key),
    queryFn: () => afterSalesService.previewPackageDisclosure(contractId!, assetIds),
    enabled: enabled && Boolean(contractId) && assetIds.length > 0,
    staleTime: 0,
  })
}

/** Ghi nhận khách đồng ý bản công bố đang hiện. Không thử lại tự động */
export function useAcknowledgeDisclosureMutation() {
  return useMutation<
    PackageDisclosureAcknowledgementView,
    ApiError,
    { contractId: string; body: PackageDisclosureAcknowledgementRequest }
  >({
    mutationFn: ({ contractId, body }) => afterSalesService.acknowledgePackageDisclosure(contractId, body),
    retry: false,
  })
}

type CancelVars = { subscriptionId: string; reason: string }

export function useCancelSubscriptionMutation() {
  const queryClient = useQueryClient()
  return useMutation<SubscriptionView, ApiError, CancelVars>({
    mutationFn: ({ subscriptionId, reason }) => afterSalesService.cancelSubscription(subscriptionId, { reason }),
    // Huỷ đơn chưa trả tiền cũng huỷ link PayOS của nó
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: customerAfterSalesKeys.subscriptions() }),
        queryClient.invalidateQueries({ queryKey: [...customerAfterSalesKeys.all, 'payment'] }),
        queryClient.invalidateQueries({ queryKey: [...customerAfterSalesKeys.all, 'package-payment'] }),
      ]),
  })
}

/**
 * Trạng thái một link thanh toán. Hỏi lại mỗi 10 giây khi link còn chờ trả tiền (backend đối soát với PayOS, không tin
 * trang PayOS chuyển về). Link hết chờ thì tải lại gói đã mua và hợp đồng vì backend vừa đổi trạng thái của chúng
 */
export function usePaymentQuery(attemptId: string | null) {
  const queryClient = useQueryClient()
  const query = useQuery<PaymentAttemptView, ApiError>({
    queryKey: customerAfterSalesKeys.payment(attemptId ?? ''),
    queryFn: () => afterSalesService.getPayment(attemptId!),
    enabled: Boolean(attemptId),
    // Hỏi lại tới khi đã trả, huỷ, hết hạn; đóng hộp thoại hay rời trang (attemptId null / unmount) cũng dừng. Tiền mặt chỉ đổi khi
    // nhân viên xác nhận, hỏi thưa hơn để không tốn hạn mức gọi
    refetchInterval: (q) => {
      const data = q.state.data
      if (!isPayable(data?.status)) return false
      if (data?.method === 'CASH') return 60_000
      return pastExpiry(data?.expiresAt) ? false : PAYMENT_POLL_MS
    },
  })
  const status = query.data?.status
  const settled = status !== undefined && !isPayable(status)
  useEffect(() => {
    if (!settled) return
    void queryClient.invalidateQueries({ queryKey: customerAfterSalesKeys.subscriptions() })
    void queryClient.invalidateQueries({ queryKey: [...customerAfterSalesKeys.all, 'panel-coverage'] })
    void queryClient.invalidateQueries({ queryKey: customerContractKeys.all })
  }, [settled, status, queryClient])
  return query
}

// Đơn gói trả tiền mặt chờ kỹ thuật viên xác nhận đã nhận tiền: hỏi lại thưa (backend giới hạn số lần xem trạng thái)
const PACKAGE_PAYMENT_POLL_MS = 30_000

/** Lần thanh toán chỉ gồm gói dịch vụ, trả tiền mặt: kỹ thuật viên phụ trách xác nhận đã nhận tiền (Business V4) */
export const isPackageCashAttempt = (attempt: Pick<PaymentAttemptView, 'method' | 'contractId'> | null | undefined) =>
  attempt?.method === 'CASH' && !attempt.contractId

/**
 * Đơn mua gói trả tiền mặt: trạng thái thu tiền do backend trả; chỉ `paymentState` PAID mới là đã thanh toán. Hỏi lại khi còn chờ, dừng khi đơn đã xong; xong thì tải lại gói đã mua (gói có thể chưa hiệu lực ngay)
 */
export function usePackagePaymentQuery(attemptId: string | null, { enabled = true }: { enabled?: boolean } = {}) {
  const queryClient = useQueryClient()
  const query = useQuery<PackagePaymentView, ApiError>({
    queryKey: customerAfterSalesKeys.packagePayment(attemptId ?? ''),
    queryFn: () => afterSalesService.getPackagePayment(attemptId!),
    enabled: enabled && Boolean(attemptId),
    refetchInterval: (q) =>
      q.state.data?.paymentState === 'AWAITING_CASH_CONFIRMATION' ? PACKAGE_PAYMENT_POLL_MS : false,
  })
  const state = query.data?.paymentState
  useEffect(() => {
    if (state === undefined) return
    void queryClient.invalidateQueries({ queryKey: customerAfterSalesKeys.subscriptions() })
    if (state !== 'AWAITING_CASH_CONFIRMATION') {
      void queryClient.invalidateQueries({ queryKey: [...customerAfterSalesKeys.all, 'payment'] })
      void queryClient.invalidateQueries({ queryKey: [...customerAfterSalesKeys.all, 'panel-coverage'] })
    }
  }, [state, queryClient])
  return query
}
