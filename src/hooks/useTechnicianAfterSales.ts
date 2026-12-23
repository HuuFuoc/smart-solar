import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { uploadFile } from '@/services/fileService'
import * as visitService from '@/services/technicianAfterSalesService'
import type { TechnicianQuotationRequest } from '@/types/req/technicianAfterSalesQuotationsReq'
import type { TechnicianCashConfirmRequest } from '@/types/req/technicianAfterSalesOnSiteReq'
import type { EvidenceRequest } from '@/types/req/technicianInstallationsReq'

import type { ApiError } from '@/services/api/errors'
import type {
  ContinueRepairRequest,
  DiagnosedItemRequest,
  FinishOnSiteRequest,
  InspectionReportRequest,
  WorkReportRequest,
} from '@/types/req/technicianAfterSalesReq'
import type {
  DamagedDeviceView,
  OnSiteReplacementPurchaseView,
  ServiceQuotationPaymentView,
  TechnicianVisitView,
} from '@/types/res/technicianAfterSalesRes'
import type { ServiceQuotationView, ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { IdentifiedDeviceView, PickupReceiptView, SerialCheckView } from '@/types/res/equipmentPickupRes'
import { serviceQuotationPollMs } from '@/features/after-sales/technicianVisitRules'
import { pickupBody, returnBody, type PickupDraft, type SerialPhotosDraft } from '@/features/after-sales/pickupRules'
import { vnTimestamp } from '@/features/scheduling/schedulingDisplay'
import { technicianJobKeys } from '@/hooks/useTechnicianJobs'

// Buổi hẹn bảo hành, sửa chữa, bảo trì của kỹ thuật viên. Thao tác xong (kể cả lỗi) thì tải lại từ server

export const technicianAfterSalesKeys = {
  all: ['technician-after-sales'] as const,
  visits: () => [...technicianAfterSalesKeys.all, 'visits'] as const,
  visit: (visitId: string) => [...technicianAfterSalesKeys.visits(), visitId] as const,
  /** Nằm dưới khoá của buổi hẹn nên tải lại cùng buổi hẹn */
  damagedDevices: (visitId: string) => [...technicianAfterSalesKeys.visit(visitId), 'damaged-devices'] as const,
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

/**
 * Mutation trên một buổi hẹn. Backend trả luôn buổi hẹn mới: ghi ngay vào bộ nhớ đệm để màn hình đổi (vd. nhận việc xong bấm Bắt đầu
 * được ngay), rồi tải lại danh sách và chi tiết ở nền, không bắt nút chờ (trước đây chờ tải lại cả danh sách buổi hẹn nên chậm)
 */
function useVisitMutation<Body>(action: (visitId: string, body: Body) => Promise<TechnicianVisitView>) {
  const queryClient = useQueryClient()
  const refresh = () => void queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.visits() })
  return useMutation<TechnicianVisitView, ApiError, { visitId: string; body: Body }>({
    mutationFn: ({ visitId, body }) => action(visitId, body),
    onSuccess: (view, { visitId }) => {
      if (view?.visitId === visitId) queryClient.setQueryData(technicianAfterSalesKeys.visit(visitId), view)
      refresh()
    },
    onError: refresh,
  })
}

export function useRespondVisitMutation() {
  return useVisitMutation<{ accept: boolean; reason?: string }>((visitId, body) => visitService.respond(visitId, body))
}

export function useStartVisitMutation() {
  return useVisitMutation<void>((visitId) => visitService.start(visitId))
}

/** Gắn một ảnh đã tải lên và xác minh vào buổi hẹn, kèm tiêu đề nếu có (backend cắt quá 300 ký tự, không sửa được sau) */
export function useAttachPhotoMutation() {
  return useVisitMutation<EvidenceRequest>(visitService.addEvidence)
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
    // Tải lại ở nền, không bắt nút chờ (kết quả backend trả đã đủ để đổi màn hình)
    onSettled: () => void queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.visits() }),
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
    // Tải lại ở nền, không bắt nút chờ (kết quả backend trả đã đủ để đổi màn hình)
    onSettled: () => void queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.all }),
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
    // Tải lại ở nền, không bắt nút chờ (kết quả backend trả đã đủ để đổi màn hình)
    onSettled: () => void queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.all }),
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

export function useConfirmServiceCashMutation() {
  return useOnSiteWrite(({ quotationId, body }: { quotationId: string; body: TechnicianCashConfirmRequest }) =>
    visitService.confirmQuotationCash(quotationId, body),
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

// ---------- Thiết bị hư và mua thiết bị thay thế tại công trình (backend 9bff5a9, 75ce204) ----------

export function useDamagedDevicesQuery(visitId: string, enabled: boolean) {
  return useQuery<DamagedDeviceView[], ApiError>({
    queryKey: technicianAfterSalesKeys.damagedDevices(visitId),
    queryFn: () => visitService.listDamagedDevices(visitId),
    enabled: enabled && Boolean(visitId),
  })
}

/**
 * Lệnh trên thiết bị hư: tải lại buổi hẹn, thiết bị hư, phiếu nhận và việc của kỹ thuật viên (lần mua cũ còn lịch khảo sát). Không chờ tải
 * lại xong mới trả: nút "Đang ghi…" chỉ kéo dài bằng lệnh ghi, dữ liệu mới về sau
 */
function useDamageWrite<V, R>(write: (variables: V) => Promise<R>, onSuccess?: (result: R, variables: V) => void) {
  const queryClient = useQueryClient()
  return useMutation<R, ApiError, V>({
    mutationFn: write,
    onSuccess,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: technicianAfterSalesKeys.all })
      void queryClient.invalidateQueries({ queryKey: technicianJobKeys.all })
    },
  })
}

export function useRecordDamageMutation() {
  const queryClient = useQueryClient()
  return useDamageWrite(
    ({ visitId, body }: { visitId: string; body: Parameters<typeof visitService.recordDamage>[1] }) =>
      visitService.recordDamage(visitId, body),
    // Thiết bị backend trả sau khi ghi: thay ngay trong danh sách để không thấy lại nút Ghi hư hỏng trong lúc chờ tải lại
    (device, { visitId }) =>
      queryClient.setQueryData<DamagedDeviceView[]>(technicianAfterSalesKeys.damagedDevices(visitId), (list) =>
        list?.map((d) => (d.assetId === device.assetId ? device : d)),
      ),
  )
}

export const useStartDevicePurchaseMutation = () =>
  useDamageWrite<
    { visitId: string; assetId: string; body: Parameters<typeof visitService.startDevicePurchase>[2] },
    OnSiteReplacementPurchaseView
  >(({ visitId, assetId, body }) => visitService.startDevicePurchase(visitId, assetId, body))

export const useDeclineDevicePurchaseMutation = () =>
  useDamageWrite(
    ({ visitId, assetId, body }: { visitId: string; assetId: string; body: { itemId: string; reason: string } }) =>
      visitService.declineDevicePurchase(visitId, assetId, body),
  )

/** Mua thiết bị thay thế từ buổi trả thiết bị không sửa được (backend 75ce204; dc7dc5a bắt buộc `changesRequired`) */
export const useStartPickupPurchaseMutation = () =>
  useDamageWrite(
    ({ visitId, pickupItemId, body }: { visitId: string; pickupItemId: string; body: { changesRequired: string[] } }) =>
      visitService.startPickupPurchase(visitId, pickupItemId, body),
  )
