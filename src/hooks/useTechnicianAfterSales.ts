import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { uploadFile } from '@/services/fileService'
import * as visitService from '@/services/technicianAfterSalesService'
import type { TechnicianQuotationRequest } from '@/types/req/technicianAfterSalesQuotationsReq'
import type { CashReceiptRequest } from '@/types/req/cashReceiptsReq'
import type { ApiError } from '@/services/api/errors'
import type {
  ContinueRepairRequest,
  DiagnosedItemRequest,
  FinishOnSiteRequest,
  InspectionReportRequest,
  WorkReportRequest,
} from '@/types/req/technicianAfterSalesReq'
import type { ServiceQuotationPaymentView, TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'
import type { ServiceQuotationView, ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { IdentifiedDeviceView, PickupReceiptView, SerialCheckView } from '@/types/res/equipmentPickupRes'
import { serviceQuotationPollMs } from '@/features/after-sales/technicianVisitRules'
import { pickupBody, returnBody, type PickupDraft, type SerialPhotosDraft } from '@/features/after-sales/pickupRules'
import { vnTimestamp } from '@/features/scheduling/schedulingDisplay'

// Buổi hẹn bảo hành, sửa chữa, bảo trì của kỹ thuật viên. Thao tác xong (kể cả lỗi) thì tải lại từ server

export const technicianAfterSalesKeys = {
  all: ['technician-after-sales'] as const,
  visits: () => [...technicianAfterSalesKeys.all, 'visits'] as const,
  visit: (visitId: string) => [...technicianAfterSalesKeys.visits(), visitId] as const,
  quotationPayment: (quotationId: string) =>
    [...technicianAfterSalesKeys.all, 'quotation-payment', quotationId] as const,
  pickups: (visitId: string) => [...technicianAfterSalesKeys.all, 'pickups', visitId] as const,
  /** Báo giá đầy đủ (dòng, số tiền) lấy từ kết quả lập báo giá / ghi quyết định; kỹ thuật viên không có đường đọc riêng */
  quotation: (quotationId: string) => [...technicianAfterSalesKeys.all, 'quotation', quotationId] as const,
}

/** Ghi mọi báo giá của yêu cầu backend vừa trả vào bộ nhớ đệm để trình bày cho khách */
function rememberQuotations(queryClient: ReturnType<typeof useQueryClient>, view: ServiceRequestView | undefined) {
  for (const q of view?.quotations ?? []) queryClient.setQueryData(technicianAfterSalesKeys.quotation(q.quotationId), q)
}

/**
 * Báo giá đầy đủ đã biết trong phiên (từ lúc lập hoặc lúc ghi quyết định). Không gọi máy chủ: kỹ thuật viên không có đường đọc
 * báo giá, nên tải lại trang thì không còn; nơi dùng phải có cách khác (trạng thái báo giá vẫn đọc bằng .../payment)
 */
export function useKnownQuotation(quotationId: string) {
  return useQuery<ServiceQuotationView | null>({
    queryKey: technicianAfterSalesKeys.quotation(quotationId),
    queryFn: () => null,
    enabled: false,
    staleTime: Infinity,
    gcTime: Infinity,
  }).data
}

/** `enabled`: menu chỉ gọi khi đã chắc là kỹ thuật viên */
export function useMyVisitsQuery({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery<TechnicianVisitView[], ApiError>({
    queryKey: technicianAfterSalesKeys.visits(),
    queryFn: visitService.listVisits,
    refetchInterval: 60_000,
    enabled,
  })
}

/** Đang chờ tại công trình thì hỏi lại thường hơn để thấy ngay khi quản lý duyệt, khách trả tiền */
const WAITING_REFRESH_MS = 20_000

export function useMyVisitQuery(visitId: string | undefined) {
  return useQuery<TechnicianVisitView, ApiError>({
    queryKey: technicianAfterSalesKeys.visit(visitId ?? ''),
    queryFn: () => visitService.getVisit(visitId!),
    refetchInterval: (query) => (query.state.data?.waitingOnSite ? WAITING_REFRESH_MS : false),
    enabled: Boolean(visitId),
  })
}

/** Mutation trên một buổi hẹn; xong thì tải lại danh sách và chi tiết */
function useVisitMutation<Body>(action: (visitId: string, body: Body) => Promise<TechnicianVisitView>) {
  const queryClient = useQueryClient()
  return useMutation<TechnicianVisitView, ApiError, { visitId: string; body: Body }>({
    mutationFn: ({ visitId, body }) => action(visitId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.visits() }),
  })
}

export function useRespondVisitMutation() {
  return useVisitMutation<{ accept: boolean; reason?: string }>((visitId, body) => visitService.respond(visitId, body))
}

export function useStartVisitMutation() {
  return useVisitMutation<void>((visitId) => visitService.start(visitId))
}

/** Tải một ảnh lên S3, đăng ký rồi gắn vào buổi hẹn */
export function useAddPhotoMutation() {
  return useVisitMutation<File>(async (visitId, file) => {
    const registered = await uploadFile(file, 'SERVICE_EVIDENCE')
    return visitService.addEvidence(visitId, { fileId: registered.fileId })
  })
}

export function useInspectionReportMutation() {
  return useVisitMutation<InspectionReportRequest>(visitService.reportInspection)
}

export function useContinueRepairMutation() {
  return useVisitMutation<ContinueRepairRequest>(visitService.continueRepair)
}

export function useFinishOnSiteMutation() {
  return useVisitMutation<FinishOnSiteRequest>(visitService.finishOnSite)
}

export function useSupplementaryItemMutation() {
  return useVisitMutation<DiagnosedItemRequest>(visitService.addSupplementaryItem)
}

export function useWorkReportMutation() {
  return useVisitMutation<WorkReportRequest>(visitService.reportWork)
}

export function useAbsenceMutation() {
  return useVisitMutation<{ note: string }>(visitService.reportAbsence)
}

export function useIssueRepairQuotationMutation() {
  const queryClient = useQueryClient()
  return useMutation<ServiceRequestView, ApiError, { requestId: string; body: TechnicianQuotationRequest }>({
    mutationFn: ({ requestId, body }) => visitService.issueRepairQuotation(requestId, body),
    onSuccess: (view) => rememberQuotations(queryClient, view),
    onSettled: () => queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.visits() }),
  })
}

/**
 * Trạng thái báo giá + thanh toán của một báo giá trên buổi hẹn (view buổi hẹn không có báo giá, chỉ có mã báo giá trên hạng
 * mục). Đang có link PayOS thì hỏi lại 5 giây / lần, chờ tiền mặt 1 phút / lần (backend cho 30 lần xem / phút)
 */
export function useServiceQuotationPaymentQuery(quotationId: string) {
  return useQuery<ServiceQuotationPaymentView, ApiError>({
    queryKey: technicianAfterSalesKeys.quotationPayment(quotationId),
    queryFn: () => visitService.getQuotationPayment(quotationId),
    refetchInterval: (query) => serviceQuotationPollMs(query.state.data),
    refetchOnWindowFocus: false,
  })
}

function useOnSiteWrite<V, R>(write: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation<R, ApiError, V>({
    mutationFn: write,
    onSettled: () => queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.all }),
  })
}

export function useServiceQuotationDecisionMutation() {
  const queryClient = useQueryClient()
  return useMutation<
    ServiceRequestView,
    ApiError,
    { quotationId: string; decision: 'AGREED' | 'DECLINED'; note: string | null }
  >({
    mutationFn: ({ quotationId, decision, note }) => visitService.recordQuotationDecision(quotationId, decision, note),
    onSuccess: (view) => rememberQuotations(queryClient, view),
    onSettled: () => queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.all }),
  })
}

/** Mở / huỷ thanh toán: backend cho 5 lần / 10 phút, chỉ gọi khi bấm */
export function useStartServicePaymentMutation() {
  return useOnSiteWrite(({ quotationId, method }: { quotationId: string; method: 'ONLINE' | 'CASH' }) =>
    visitService.startQuotationPayment(quotationId, method),
  )
}

export function useCancelServicePaymentMutation() {
  return useOnSiteWrite((quotationId: string) => visitService.cancelQuotationPayment(quotationId))
}

/**
 * Gửi phiếu thu (ảnh đã tải và xác minh trước). Backend trả lại thanh toán của báo giá nên hiện ngay; tải lại chạy nền, không chờ,
 * để lỗi (số phiếu trùng…) hiện ngay chứ không đợi cả trang tải lại
 */
export function useSubmitServiceCashReceiptMutation() {
  const queryClient = useQueryClient()
  return useMutation<ServiceQuotationPaymentView, ApiError, { quotationId: string; body: CashReceiptRequest }>({
    mutationFn: ({ quotationId, body }) => visitService.submitCashReceipt(quotationId, body),
    onSuccess: (view, { quotationId }) =>
      queryClient.setQueryData(technicianAfterSalesKeys.quotationPayment(quotationId), view),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.all })
    },
  })
}

export function useConfirmCompletionOnSiteMutation() {
  return useOnSiteWrite(({ requestId, note, files }: { requestId: string; note: string; files: File[] }) =>
    // Ảnh tải lần lượt rồi mới gắn: lệnh ghi tệp bị giới hạn số lần mỗi phút
    files
      .reduce<Promise<string[]>>(
        (ids, file) => ids.then(async (list) => [...list, (await uploadFile(file, 'SERVICE_EVIDENCE')).fileId]),
        Promise.resolve([]),
      )
      .then((evidenceFileIds) => visitService.confirmCompletionOnSite(requestId, { note, evidenceFileIds })),
  )
}

/** Phiếu chờ khách xác nhận thì hỏi lại để thấy ngay khi khách bấm xác nhận trên máy của họ */
export function usePickupReceiptsQuery(visitId: string | undefined) {
  return useQuery<PickupReceiptView[], ApiError>({
    queryKey: technicianAfterSalesKeys.pickups(visitId ?? ''),
    queryFn: () => visitService.listPickupReceipts(visitId!),
    refetchInterval: (query) =>
      query.state.data?.some((r) => r.status === 'PENDING_ACKNOWLEDGEMENT') ? WAITING_REFRESH_MS : false,
    enabled: Boolean(visitId),
  })
}

// Ảnh tải lần lượt: lệnh ghi tệp bị giới hạn số lần mỗi phút
async function uploadPair(first: File, second: File): Promise<[string, string]> {
  const a = await uploadFile(first, 'SERVICE_EVIDENCE')
  const b = await uploadFile(second, 'SERVICE_EVIDENCE')
  return [a.fileId, b.fileId]
}

async function uploadPairs(pairs: [File, File][]) {
  const ids: [string, string][] = []
  for (const [first, second] of pairs) ids.push(await uploadPair(first, second))
  return ids
}

export function useCreatePickupMutation() {
  return useOnSiteWrite(async ({ visitId, draft }: { visitId: string; draft: PickupDraft }) => {
    const ids = await uploadPairs(draft.devices.map((d) => [d.devicePhoto!, d.labelPhoto!]))
    return visitService.createPickup(
      visitId,
      pickupBody(draft, ids, (date) => vnTimestamp(date, '17:00')),
    )
  })
}

export function useCancelPickupMutation() {
  return useOnSiteWrite(({ visitId, receiptId, reason }: { visitId: string; receiptId: string; reason: string }) =>
    visitService.cancelPickup(visitId, receiptId, reason),
  )
}

export function useReturnPickupItemMutation() {
  return useOnSiteWrite(
    async ({ visitId, pickupItemId, draft }: { visitId: string; pickupItemId: string; draft: SerialPhotosDraft }) => {
      const ids = await uploadPair(draft.devicePhoto!, draft.labelPhoto!)
      return visitService.returnPickupItem(visitId, pickupItemId, returnBody(draft, ids))
    },
  )
}

export function useIdentifyDeviceMutation() {
  return useOnSiteWrite<{ visitId: string; lotAssetId: string; draft: SerialPhotosDraft }, IdentifiedDeviceView>(
    async ({ visitId, lotAssetId, draft }) => {
      const [device, label] = await uploadPair(draft.devicePhoto!, draft.labelPhoto!)
      return visitService.identifyDevice(visitId, {
        lotAssetId,
        serialNumber: draft.serial.trim(),
        devicePhotoFileId: device,
        serialLabelPhotoFileId: label,
      })
    },
  )
}

/** Chỉ đọc nhưng backend ghi vào lịch sử khi serial không khớp, nên là mutation (không tự gọi lại) */
export function useCheckSerialMutation() {
  return useMutation<SerialCheckView, ApiError, { visitId: string; serialNumber: string }>({
    mutationFn: ({ visitId, serialNumber }) => visitService.checkSerial(visitId, { serialNumber, manufacturer: null }),
  })
}
