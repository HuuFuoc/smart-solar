import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { technicianJobKeys } from '@/hooks/useTechnicianJobs'
import { uploadFile } from '@/services/fileService'
import * as onSiteSurveyService from '@/services/onSiteSurveyService'
import { isApiError, type ApiError } from '@/services/api/errors'
import type {
  OnSiteSurveyAmendmentRequest,
  OnSiteSurveyRequest,
  ReplacementCompatibilityRequest,
} from '@/types/req/technicianOnSiteSurveyReq'
import type { OnSiteSurveyView, ReplacementSurveyBasisView } from '@/types/res/technicianOnSiteSurveyRes'

export const onSiteSurveyKeys = {
  all: ['onsite-survey'] as const,
  mine: (appointmentId: string) => [...onSiteSurveyKeys.all, 'mine', appointmentId] as const,
  staff: (surveyRequestId: string) => [...onSiteSurveyKeys.all, 'staff', surveyRequestId] as const,
  files: (appointmentId: string) => [...onSiteSurveyKeys.all, 'files', appointmentId] as const,
  replacementBasis: (appointmentId: string) => [...onSiteSurveyKeys.all, 'replacement-basis', appointmentId] as const,
}

/** Biên bản của lịch đã nhận; null khi kỹ thuật viên chưa bắt đầu hay lưu lần nào */
export function useMyOnSiteSurveyQuery(appointmentId: string | undefined, { enabled = true } = {}) {
  return useQuery<OnSiteSurveyView | null, ApiError>({
    queryKey: onSiteSurveyKeys.mine(appointmentId ?? ''),
    queryFn: () => onSiteSurveyService.getMyOnSiteSurvey(appointmentId!),
    enabled: enabled && Boolean(appointmentId),
  })
}

/** Kinh doanh / quản lý đọc biên bản; chưa có biên bản (404 ONSITE_SURVEY_NOT_FOUND) thì trả null, không coi là lỗi */
export function useStaffOnSiteSurveyQuery(surveyRequestId: string | undefined, { enabled = true } = {}) {
  return useQuery<OnSiteSurveyView | null, ApiError>({
    queryKey: onSiteSurveyKeys.staff(surveyRequestId ?? ''),
    queryFn: async () => {
      try {
        return await onSiteSurveyService.getOnSiteSurveyForStaff(surveyRequestId!)
      } catch (error) {
        if (isApiError(error) && error.code === 'ONSITE_SURVEY_NOT_FOUND') return null
        throw error
      }
    },
    enabled: enabled && Boolean(surveyRequestId),
  })
}

// Mọi lệnh ghi trả lại cả biên bản: đặt thẳng vào cache. Biên bản đã đổi ở nơi khác (revision cũ) thì tải lại
function useSurveyMutation<TVars>(
  appointmentId: string,
  mutationFn: (vars: TVars) => Promise<OnSiteSurveyView>,
  { refreshJob = false, mutationKey }: { refreshJob?: boolean; mutationKey?: readonly string[] } = {},
) {
  const queryClient = useQueryClient()
  return useMutation<OnSiteSurveyView, ApiError, TVars>({
    mutationKey,
    mutationFn,
    onSuccess: (view) => queryClient.setQueryData(onSiteSurveyKeys.mine(appointmentId), view),
    onError: (error) => {
      if (isApiError(error) && error.code === 'ONSITE_SURVEY_STALE_REVISION')
        void queryClient.invalidateQueries({ queryKey: onSiteSurveyKeys.mine(appointmentId) })
    },
    // Hoàn thành đổi trạng thái lịch hẹn nên tải lại việc của kỹ thuật viên
    onSettled: refreshJob ? () => queryClient.invalidateQueries({ queryKey: technicianJobKeys.all }) : undefined,
  })
}

export function useStartOnSiteSurveyMutation(appointmentId: string) {
  return useSurveyMutation<void>(appointmentId, () => onSiteSurveyService.startOnSiteSurvey(appointmentId))
}

export function useSaveOnSiteSurveyMutation(appointmentId: string) {
  return useSurveyMutation<OnSiteSurveyRequest>(appointmentId, (body) =>
    onSiteSurveyService.saveOnSiteSurvey(appointmentId, body),
  )
}

/** Tải tệp lên kho (ONSITE_SURVEY_EVIDENCE) rồi gắn vào biên bản theo loại */
export function useAddOnSiteSurveyFileMutation(appointmentId: string) {
  return useSurveyMutation<{ file: File; category: string }>(
    appointmentId,
    async ({ file, category }) => {
      const registered = await uploadFile(file, 'ONSITE_SURVEY_EVIDENCE')
      return onSiteSurveyService.addOnSiteSurveyAttachment(appointmentId, { fileId: registered.fileId, category })
    },
    { mutationKey: onSiteSurveyKeys.files(appointmentId) },
  )
}

export function useRemoveOnSiteSurveyFileMutation(appointmentId: string) {
  return useSurveyMutation<string>(
    appointmentId,
    (attachmentId) => onSiteSurveyService.removeOnSiteSurveyAttachment(appointmentId, attachmentId),
    { mutationKey: onSiteSurveyKeys.files(appointmentId) },
  )
}

/** Đang thêm hoặc xoá tệp: mỗi tệp làm biên bản lên bản mới, lưu số đo lúc này sẽ bị báo bản cũ */
export function useOnSiteSurveyFilesBusy(appointmentId: string) {
  return useIsMutating({ mutationKey: onSiteSurveyKeys.files(appointmentId) }) > 0
}

/** Bổ sung biên bản đã hoàn thành. Tệp đã tải lên kho trước (ONSITE_SURVEY_EVIDENCE), ở đây chỉ gửi fileId */
export function useAmendOnSiteSurveyMutation(appointmentId: string) {
  return useSurveyMutation<OnSiteSurveyAmendmentRequest>(appointmentId, (body) =>
    onSiteSurveyService.amendOnSiteSurvey(appointmentId, body),
  )
}

export function useCompleteOnSiteSurveyMutation(appointmentId: string) {
  return useSurveyMutation<number>(
    appointmentId,
    (revision) => onSiteSurveyService.completeOnSiteSurvey(appointmentId, { revision }),
    { refreshJob: true },
  )
}

// ---------- Khảo sát rút gọn của lần mua thiết bị thay thế (backend 75ce204) ----------

/** Cơ sở dùng lại biên bản gốc; chỉ gọi cho lịch REPLACEMENT_PURCHASE */
export function useReplacementBasisQuery(appointmentId: string | undefined, { enabled = true } = {}) {
  return useQuery<ReplacementSurveyBasisView, ApiError>({
    queryKey: onSiteSurveyKeys.replacementBasis(appointmentId ?? ''),
    queryFn: () => onSiteSurveyService.getReplacementBasis(appointmentId!),
    enabled: enabled && Boolean(appointmentId),
  })
}

/**
 * Tải ảnh vị trí lắp lên kho (ONSITE_SURVEY_EVIDENCE) rồi xác nhận tương thích. Thành công thì đặt biên bản vào cache; xong (kể cả lỗi)
 * thì tải lại cơ sở, biên bản và việc của kỹ thuật viên vì lịch hẹn đổi trạng thái
 */
export function useConfirmReplacementCompatibilityMutation(appointmentId: string) {
  const queryClient = useQueryClient()
  return useMutation<OnSiteSurveyView, ApiError, ReplacementCompatibilityRequest>({
    mutationFn: (body) => onSiteSurveyService.confirmReplacementCompatibility(appointmentId, body),
    onSuccess: (view) => queryClient.setQueryData(onSiteSurveyKeys.mine(appointmentId), view),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: onSiteSurveyKeys.replacementBasis(appointmentId) }),
        queryClient.invalidateQueries({ queryKey: onSiteSurveyKeys.mine(appointmentId) }),
        queryClient.invalidateQueries({ queryKey: technicianJobKeys.all }),
      ]),
  })
}

/** Ảnh vị trí lắp thiết bị thay thế: chỉ tải lên kho và đăng ký, backend gắn vào biên bản lúc xác nhận */
export function useUploadSurveyEvidenceMutation() {
  return useMutation<{ fileId: string; name: string }, ApiError, File>({
    mutationFn: async (file) => {
      const registered = await uploadFile(file, 'ONSITE_SURVEY_EVIDENCE')
      return { fileId: registered.fileId, name: file.name }
    },
  })
}
