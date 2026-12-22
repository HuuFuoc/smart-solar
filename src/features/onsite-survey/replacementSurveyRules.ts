import type { ReplacementCompatibilityRequest } from '@/types/req/technicianOnSiteSurveyReq'
import type { ReplacementSurveyBasisView } from '@/types/res/technicianOnSiteSurveyRes'

// Biên bản khảo sát của lần mua thiết bị thay thế (backend 75ce204, dc7dc5a). Từ dc7dc5a lần mua mới không có lịch khảo sát: biên bản gốc
// của công trình hiện hữu được dùng lại ngay khi mở (số đo, vật cản, ba tiêu chí, kết luận lắp được), không chép bảng vật tư, giỏ hay giá.
// Chỉ lần mua mở trước bản đó còn chờ lịch khảo sát cũ (`awaitsSurvey`): kỹ thuật viên bấm một lần "Dùng biên bản khảo sát gốc" với
// `changesRequired: []` (không còn ba tiêu chí, không cần ảnh mới); thành công thì lịch đó thành CANCELLED (lý do SURVEY_REUSED, không
// phải giao dịch bị huỷ) và lần mua sang báo giá. Có thay đổi thì khảo sát đầy đủ trên cùng lịch. Chỉ import kiểu để chạy được bằng node --test

export const CHANGE_KINDS = [
  { value: 'STRUCTURAL', label: 'Kết cấu, giá đỡ hoặc vị trí lắp' },
  { value: 'ELECTRICAL', label: 'Đấu nối điện, dây dẫn hoặc thiết bị bảo vệ' },
  { value: 'CONFIGURATION', label: 'Cấu hình hệ thống (chuỗi pin, công suất, chủng loại)' },
] as const
export type ChangeKind = (typeof CHANGE_KINDS)[number]['value']

/**
 * Màn nào cho lịch khảo sát mua thiết bị, theo đúng trạng thái backend trả:
 * - `confirmed`: đã xác nhận tương thích, khảo sát xong, sang báo giá
 * - `full-completed`: biên bản của lần mua đã hoàn thành bằng khảo sát đầy đủ; mở lại biên bản đó, không xác nhận đè
 * - `full`: biên bản gốc không dùng lại được (có lý do), hoặc đang có bản nháp khảo sát đầy đủ; khảo sát đầy đủ trên cùng lịch
 * - `confirm`: hiện biên bản gốc chỉ đọc và mẫu xác nhận tương thích
 */
export type ReplacementSurveyPath = 'confirmed' | 'full-completed' | 'full' | 'confirm'

export function replacementSurveyPath(
  b: Pick<ReplacementSurveyBasisView, 'confirmed' | 'purchaseSurveyStatus' | 'canConfirm'>,
): ReplacementSurveyPath {
  if (b.confirmed) return 'confirmed'
  if (b.purchaseSurveyStatus === 'COMPLETED') return 'full-completed'
  if (!b.canConfirm) return 'full'
  // Mẫu xác nhận không bao giờ bấm Bắt đầu: bản nháp chỉ có khi kỹ thuật viên đã chọn khảo sát đầy đủ, nên mở lại đúng bản đó
  if (b.purchaseSurveyStatus === 'IN_PROGRESS') return 'full'
  return 'confirm'
}

const REASONS: Record<string, string> = {
  STRUCTURAL_CHANGE_REQUIRED: 'Thiết bị thay thế cần thay đổi kết cấu, giá đỡ hoặc vị trí lắp.',
  ELECTRICAL_CHANGE_REQUIRED: 'Thiết bị thay thế cần thay đổi đấu nối điện.',
  CONFIGURATION_CHANGE_REQUIRED: 'Thiết bị thay thế cần thay đổi cấu hình hệ thống.',
  ORIGINAL_SURVEY_NOT_FOUND: 'Công trình hiện hữu không có biên bản khảo sát đã hoàn thành để dùng lại.',
  ORIGINAL_SURVEY_INCOMPLETE:
    'Biên bản khảo sát gốc thiếu số đo hoặc tiêu chí bắt buộc (biên bản cũ chưa có tiêu chí PCCC chẳng hạn).',
  ORIGINAL_SURVEY_NOT_FEASIBLE:
    'Biên bản khảo sát gốc không kết luận lắp được với cả ba tiêu chí phù hợp, nên không dùng lại được.',
  CRITERION_NOT_SUITABLE: 'Có tiêu chí được đánh giá không phù hợp: cần khảo sát lại tại công trình.',
}

/** Lý do phải khảo sát đầy đủ, bằng tiếng Việt; mã lạ thì ghi câu chung, không hiện mã */
export const reassessmentReasonText = (code: string) =>
  REASONS[code] ?? 'Không dùng lại được biên bản khảo sát gốc cho lần thay này.'

export const reassessmentReasonsText = (codes: readonly string[]) => [...new Set(codes)].map(reassessmentReasonText)

/** Lỗi 409 ONSITE_SURVEY_REASSESSMENT_REQUIRED: lý do và các ô biên bản gốc còn thiếu (`details.reasons`, `details.missing`) */
export function reassessmentDetails(details: unknown): { reasons: string[]; missing: string[] } {
  const d = (details && typeof details === 'object' ? details : {}) as { reasons?: unknown; missing?: unknown }
  const reasons = Array.isArray(d.reasons) ? d.reasons.filter((r): r is string => typeof r === 'string') : []
  const missing =
    d.missing && typeof d.missing === 'object' && !Array.isArray(d.missing) ? Object.keys(d.missing as object) : []
  return { reasons, missing }
}

/** null: chưa trả lời; 'none': không cần đổi gì; 'some': có thay đổi (phải khảo sát đầy đủ). Cùng dạng với xác nhận lúc mở mua */
export type CompatibilityDraft = { answer: 'none' | 'some' | null; kinds: ChangeKind[] }

/** Không chọn sẵn gì: kỹ thuật viên phải tự trả lời */
export const emptyCompatibility = (): CompatibilityDraft => ({ answer: null, kinds: [] })

/** Kiểm trước khi gửi. Có thay đổi thì không gửi (backend chắc chắn trả 409 và không ghi gì): chuyển sang khảo sát đầy đủ */
export function compatibilityError(d: CompatibilityDraft): string | null {
  if (d.answer === null)
    return 'Trả lời câu hỏi thiết bị thay thế có cần thay đổi kết cấu, đấu nối điện hay cấu hình không.'
  if (d.answer === 'some') return 'Có thay đổi thì phải khảo sát đầy đủ: bấm Khảo sát đầy đủ.'
  return null
}

/** Lý do khảo sát đầy đủ theo các thay đổi đã chọn, cùng mã backend trả (STRUCTURAL_CHANGE_REQUIRED …) */
export const changeReasons = (kinds: readonly string[]) => [...new Set(kinds)].map((k) => `${k}_CHANGE_REQUIRED`)

/**
 * Thân lệnh POST …/onsite-survey/replacement-compatibility (backend dc7dc5a): chỉ `changesRequired: []`. Ba tiêu chí, ảnh, ghi chú,
 * revision không gửi: backend dùng lại tiêu chí của biên bản gốc và hoàn thành cả bản nháp đang dở (giữ giờ bắt đầu và ảnh)
 */
export const compatibilityBody = (): ReplacementCompatibilityRequest => ({ changesRequired: [] })

/** Kết quả khi gửi xác nhận lỗi: màn tiếp theo và câu báo */
export type CompatibilityFailure =
  | { kind: 'reassess'; reasons: string[]; missing: string[] }
  | { kind: 'reload'; message: string }
  | { kind: 'not-purchase'; message: string }
  | { kind: 'message'; message: string | null }

export function compatibilityFailure(code: string | null | undefined, details: unknown): CompatibilityFailure {
  switch (code) {
    case 'ONSITE_SURVEY_REASSESSMENT_REQUIRED':
      return { kind: 'reassess', ...reassessmentDetails(details) }
    case 'ONSITE_SURVEY_ALREADY_COMPLETED':
      return {
        kind: 'reload',
        message:
          'Biên bản của lần mua đã hoàn thành bằng khảo sát đầy đủ, không xác nhận đè được. Đã mở lại biên bản đó.',
      }
    case 'ONSITE_SURVEY_NOT_REPLACEMENT_PURCHASE':
      return { kind: 'not-purchase', message: 'Lịch này không phải mua thiết bị thay thế: khảo sát như bình thường.' }
    case 'ONSITE_APPOINTMENT_NOT_FOUND':
      return { kind: 'message', message: 'Lịch khảo sát này không còn là của bạn. Tải lại trang.' }
    case 'INVALID_STATE_TRANSITION':
      return {
        kind: 'reload',
        message:
          'Lịch không còn được giao cho bạn, hoặc yêu cầu khảo sát của lần mua không còn chờ khảo sát. Đã tải lại.',
      }
    default:
      return { kind: 'message', message: null }
  }
}

const SOURCES: Record<string, string> = {
  REUSED_ORIGINAL_SURVEY: 'Kế thừa biên bản khảo sát của hệ thống hiện hữu, không khảo sát lại',
  CONFIRMED_ORIGINAL_SURVEY: 'Kế thừa khảo sát hệ thống hiện hữu, xác nhận tại chỗ',
  ON_SITE_MEASUREMENT: 'Đo đạc, đánh giá tại công trình',
  SIMULATION_ESTIMATE: 'Ước tính từ mô phỏng, chưa đo thực tế',
  APPROVED_CONFIGURATION: 'Theo cấu hình của báo giá đã đồng ý',
}

/** Nguồn số liệu khảo sát của hợp đồng (`technicalSurvey.source`); null khi không có, mã lạ thì câu chung, không làm hỏng màn */
export const surveySourceLabel = (source: string | null | undefined) =>
  source ? (SOURCES[source] ?? 'Nguồn số liệu khác') : null

/** Backend trả Guid rỗng khi không có lịch khảo sát: không mở đường dẫn rỗng */
export const hasAppointmentId = (id: string | null | undefined) => Boolean(id) && !/^[0-]+$/.test(id!)
