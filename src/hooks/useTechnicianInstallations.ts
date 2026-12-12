import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as technicianInstallationService from '@/services/technicianInstallationService'
import type { ApiError } from '@/services/api/errors'
import type {
  AssetRequest,
  InstallationAssetCorrectionRequest,
  MaterialCorrectionRequest,
  MaterialUsageRequest,
  SerialBatchRequest,
} from '@/types/req/technicianInstallationsReq'
import type { ContractedEquipmentView, InstallationEvidenceFileView } from '@/types/res/customerInstallationsRes'
import type { InstallationTechnicianView } from '@/types/res/technicianInstallationsRes'

export const technicianInstallationKeys = {
  all: ['technician-installations'] as const,
  list: () => [...technicianInstallationKeys.all, 'list'] as const,
  detail: (id: string) => [...technicianInstallationKeys.all, 'detail', id] as const,
  evidence: (id: string) => [...technicianInstallationKeys.all, 'evidence', id] as const,
  contracted: (id: string) => [...technicianInstallationKeys.all, 'contracted', id] as const,
}

/** Việc quản lý mới giao hiện ra không cần tải lại trang */
const LIST_REFRESH_MS = 60_000

type Options = { enabled?: boolean }

/** `enabled`: chỉ gọi khi phiên kỹ thuật viên đã khôi phục */
export function useMyInstallationsQuery({ enabled = true }: Options = {}) {
  return useQuery<InstallationTechnicianView[], ApiError>({
    queryKey: technicianInstallationKeys.list(),
    queryFn: technicianInstallationService.listMyInstallations,
    refetchInterval: LIST_REFRESH_MS,
    enabled,
  })
}

export function useMyInstallationQuery(id: string | undefined) {
  return useQuery<InstallationTechnicianView, ApiError>({
    queryKey: technicianInstallationKeys.detail(id ?? ''),
    queryFn: () => technicianInstallationService.getMyInstallation(id!),
    enabled: Boolean(id),
  })
}

export function useInstallationEvidenceQuery(id: string, { enabled = true }: Options = {}) {
  return useQuery<InstallationEvidenceFileView[], ApiError>({
    queryKey: technicianInstallationKeys.evidence(id),
    queryFn: () => technicianInstallationService.listInstallationEvidence(id),
    enabled,
  })
}

// Mọi thao tác trả về view mới: ghi ngay vào chi tiết, rồi làm mới danh sách, chi tiết và ảnh.
// Lỗi (kể cả 409 INSTALLATION_STALE_REVISION) cũng làm mới để người dùng thấy bản mới nhất rồi tự thử lại
function useInstallationMutation<V extends { id: string }>(
  mutationFn: (variables: V) => Promise<InstallationTechnicianView>,
) {
  const queryClient = useQueryClient()
  return useMutation<InstallationTechnicianView, ApiError, V>({
    mutationFn,
    onSuccess: (view, { id }) => {
      // Sau khi từ chối, công trình không còn là của mình: chỉ làm mới, không giữ view cũ
      if (view.myAssignmentStatus !== 'DECLINED') queryClient.setQueryData(technicianInstallationKeys.detail(id), view)
    },
    // Không chờ làm mới: sau khi từ chối, chi tiết tải lại sẽ là 404 và trang đã chuyển về danh sách
    onSettled: () => void queryClient.invalidateQueries({ queryKey: technicianInstallationKeys.all }),
  })
}

export function useAcceptInstallationMutation() {
  return useInstallationMutation(({ id, revision }: { id: string; revision: number }) =>
    technicianInstallationService.acceptInstallation(id, { expectedRevision: revision }),
  )
}

export function useDeclineInstallationMutation() {
  return useInstallationMutation(({ id, reason, revision }: { id: string; reason: string; revision: number }) =>
    technicianInstallationService.declineInstallation(id, { reason, expectedRevision: revision }),
  )
}

export function useStartInstallationMutation() {
  return useInstallationMutation(({ id, note }: { id: string; note: string | null }) =>
    technicianInstallationService.startInstallation(id, { note }),
  )
}

export function useSafetyCheckMutation() {
  return useInstallationMutation(
    ({
      id,
      ...body
    }: {
      id: string
      siteSafe: boolean
      matchesSurvey: boolean
      note: string | null
      evidenceFileIds: string[]
    }) => technicianInstallationService.recordSafetyCheck(id, body),
  )
}

/** Ảnh vào lượt hiện tại. Mỗi ảnh một lần gọi, view trả về đã đếm ảnh mới cho báo cáo hoàn thành */
export function useAddEvidenceMutation() {
  return useInstallationMutation(({ id, fileId, caption }: { id: string; fileId: string; caption: string }) =>
    technicianInstallationService.addInstallationEvidence(id, { fileId, caption: caption || null }),
  )
}

export function useContractedEquipmentQuery(id: string, { enabled = true }: Options = {}) {
  return useQuery<ContractedEquipmentView, ApiError>({
    queryKey: technicianInstallationKeys.contracted(id),
    queryFn: () => technicianInstallationService.getContractedEquipment(id),
    enabled,
  })
}

/** `key`: Idempotency-Key của lần bấm Lưu này, gửi lại đúng key khi thử lại để không ghi trùng */
export function useRegisterAssetsMutation() {
  return useInstallationMutation(({ id, assets, key }: { id: string; assets: AssetRequest[]; key: string }) =>
    technicianInstallationService.registerInstallationAssets(id, { assets }, key),
  )
}

/** Danh sách / dãy serial. `key`: Idempotency-Key của lần bấm này; thử lại đúng thân lệnh thì gửi lại đúng key */
export function useRegisterSerialBatchMutation() {
  return useInstallationMutation(({ id, body, key }: { id: string; body: SerialBatchRequest; key: string }) =>
    technicianInstallationService.registerSerialBatch(id, body, key),
  )
}

export function useCorrectAssetMutation() {
  return useInstallationMutation(
    ({ id, assetId, body }: { id: string; assetId: string; body: InstallationAssetCorrectionRequest }) =>
      technicianInstallationService.correctInstallationAsset(id, assetId, body),
  )
}

export function useRemoveAssetMutation() {
  return useInstallationMutation(
    ({ id, assetId, revision, reason }: { id: string; assetId: string; revision: number; reason: string }) =>
      technicianInstallationService.removeInstallationAsset(id, assetId, revision, reason),
  )
}

type MaterialAction =
  | { kind: 'record'; id: string; body: MaterialUsageRequest }
  | { kind: 'correct'; id: string; materialUsageId: string; body: MaterialCorrectionRequest }
  | { kind: 'remove'; id: string; materialUsageId: string; revision: number; reason: string }

function runMaterialAction(a: MaterialAction) {
  if (a.kind === 'record') return technicianInstallationService.recordMaterial(a.id, a.body)
  if (a.kind === 'correct') return technicianInstallationService.correctMaterial(a.id, a.materialUsageId, a.body)
  return technicianInstallationService.removeMaterial(a.id, a.materialUsageId, a.revision, a.reason)
}

// Lệnh vật tư trả về bảng hợp đồng / thực tế: ghi thẳng vào cache, chi tiết công trình đổi revision nên tải lại.
// Lỗi thì tải lại cả hai để người dùng thấy bản mới nhất rồi tự quyết
export function useMaterialMutation() {
  const queryClient = useQueryClient()
  return useMutation<ContractedEquipmentView, ApiError, MaterialAction>({
    mutationFn: runMaterialAction,
    onSuccess: (view, { id }) => {
      queryClient.setQueryData(technicianInstallationKeys.contracted(id), view)
      void queryClient.invalidateQueries({ queryKey: technicianInstallationKeys.detail(id) })
    },
    onError: (_e, { id }) => {
      void queryClient.invalidateQueries({ queryKey: technicianInstallationKeys.contracted(id) })
      void queryClient.invalidateQueries({ queryKey: technicianInstallationKeys.detail(id) })
    },
  })
}

export function useReportCompletionMutation() {
  return useInstallationMutation(({ id, report, revision }: { id: string; report: string; revision: number }) =>
    technicianInstallationService.reportInstallationCompletion(id, {
      completionReport: report,
      expectedRevision: revision,
    }),
  )
}
