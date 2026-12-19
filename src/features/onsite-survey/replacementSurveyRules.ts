import type { ReplacementCompatibilityRequest } from '@/types/req/technicianOnSiteSurveyReq'
import type { ReplacementSurveyBasisView } from '@/types/res/technicianOnSiteSurveyRes'

// Khảo sát rút gọn của lần mua thiết bị thay thế (backend 75ce204, OnSiteSurveyReplacementCompatibility.cs). Lần mua mở tại công trình
// (thiết bị hư) hoặc từ buổi trả thiết bị không sửa được đều là một yêu cầu khảo sát REPLACEMENT_PURCHASE có lịch khảo sát của chính kỹ
// thuật viên. Thay vì đo lại, kỹ thuật viên xác nhận tại chỗ thiết bị thay thế không cần đổi kết cấu, đấu nối điện hay cấu hình, đánh
// giá lại ba tiêu chí và chụp một ảnh; backend chép số đo của biên bản gốc (không chép bảng vật tư, giỏ hàng hay giá). Không xác nhận
// được thì khảo sát đầy đủ trên cùng lịch hẹn. Chỉ import kiểu để chạy được bằng node --test

export const CHANGE_KINDS = [
  { value: 'STRUCTURAL', label: 'Kết cấu, giá đỡ hoặc vị trí lắp' },
  { value: 'ELECTRICAL', label: 'Đấu nối điện, dây dẫn hoặc thiết bị bảo vệ' },
  { value: 'CONFIGURATION', label: 'Cấu hình hệ thống (chuỗi pin, công suất, chủng loại)' },
] as const
export type ChangeKind = (typeof CHANGE_KINDS)[number]['value']

export const CRITERIA = [
  ['fireSafetySuitability', 'An toàn PCCC'],
  ['structuralSuitability', 'Kết cấu mái'],
  ['electricalSuitability', 'Khả năng đấu nối điện'],
] as const
export type CriterionKey = (typeof CRITERIA)[number][0]
export type Suitability = 'SUITABLE' | 'NOT_SUITABLE'

export const FEASIBILITY_REASONS_MAX = 2000
export const COMPATIBILITY_NOTES_MAX = 1000
/** Hạng mục ảnh mặc định của backend; gửi rõ để không phụ thuộc mặc định */
export const COMPATIBILITY_EVIDENCE_CATEGORY = 'SITE'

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

export type CompatibilityDraft = {
  /** null: chưa trả lời; 'none': không cần đổi gì; 'some': có thay đổi (phải khảo sát đầy đủ) */
  changes: 'none' | 'some' | null
  changeKinds: ChangeKind[]
  fireSafetySuitability: Suitability | null
  structuralSuitability: Suitability | null
  electricalSuitability: Suitability | null
  feasibilityReasons: string
  notes: string
}

/** Không chọn sẵn gì: kỹ thuật viên phải tự trả lời và tự đánh giá cả ba tiêu chí */
export const emptyCompatibility = (): CompatibilityDraft => ({
  changes: null,
  changeKinds: [],
  fireSafetySuitability: null,
  structuralSuitability: null,
  electricalSuitability: null,
  feasibilityReasons: '',
  notes: '',
})

/** Như OnSiteSurveyVocabulary.DeriveFeasibility: một tiêu chí không phù hợp là không lắp được; chưa đủ ba thì chưa có kết luận */
export function compatibilityResult(d: Pick<CompatibilityDraft, CriterionKey>): 'FEASIBLE' | 'NOT_FEASIBLE' | null {
  const values = CRITERIA.map(([key]) => d[key])
  if (values.some((v) => v === 'NOT_SUITABLE')) return 'NOT_FEASIBLE'
  return values.every((v) => v === 'SUITABLE') ? 'FEASIBLE' : null
}

/**
 * Kiểm trước khi gửi. `hasPhoto`: đã tải một ảnh mới hoặc biên bản của lần mua đã có ảnh. Có thay đổi thì không gửi xác nhận (backend
 * chắc chắn trả 409 và không ghi gì): chuyển sang khảo sát đầy đủ
 */
export function compatibilityError(d: CompatibilityDraft, hasPhoto: boolean): string | null {
  if (d.changes === null)
    return 'Trả lời câu hỏi thiết bị thay thế có cần thay đổi kết cấu, đấu nối điện hay cấu hình không.'
  if (d.changes === 'some') return 'Có thay đổi thì phải khảo sát đầy đủ: bấm Khảo sát đầy đủ.'
  for (const [key, label] of CRITERIA) if (!d[key]) return `Đánh giá lại tiêu chí ${label} tại chỗ.`
  const reasons = d.feasibilityReasons.trim()
  if (compatibilityResult(d) === 'NOT_FEASIBLE' && !reasons)
    return 'Có tiêu chí không phù hợp: ghi lý do không lắp được.'
  if (reasons.length > FEASIBILITY_REASONS_MAX) return `Lý do tối đa ${FEASIBILITY_REASONS_MAX} ký tự.`
  if (d.notes.trim().length > COMPATIBILITY_NOTES_MAX) return `Ghi chú tối đa ${COMPATIBILITY_NOTES_MAX} ký tự.`
  if (!hasPhoto) return 'Chụp một ảnh vị trí lắp thiết bị thay thế.'
  return null
}

/**
 * Thân lệnh POST …/onsite-survey/replacement-compatibility. Chỉ gửi khi không có thay đổi (`changesRequired` rỗng). `revision` chỉ khi
 * biên bản của lần mua đã có bản nháp; lý do không lắp được chỉ gửi khi kết luận là không lắp được
 */
export function compatibilityBody(
  d: CompatibilityDraft,
  evidenceFileId: string | null,
  revision: number | null,
): ReplacementCompatibilityRequest {
  return {
    changesRequired: [],
    fireSafetySuitability: d.fireSafetySuitability,
    structuralSuitability: d.structuralSuitability,
    electricalSuitability: d.electricalSuitability,
    feasibilityReasons: compatibilityResult(d) === 'NOT_FEASIBLE' ? d.feasibilityReasons.trim() : null,
    evidenceFileId,
    evidenceCategory: COMPATIBILITY_EVIDENCE_CATEGORY,
    notes: d.notes.trim() || null,
    revision,
  }
}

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
    case 'ONSITE_SURVEY_STALE_REVISION':
      return { kind: 'reload', message: 'Biên bản vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi gửi lại.' }
    case 'ONSITE_SURVEY_ALREADY_COMPLETED':
      return {
        kind: 'reload',
        message:
          'Biên bản của lần mua đã hoàn thành bằng khảo sát đầy đủ, không xác nhận đè được. Đã mở lại biên bản đó.',
      }
    case 'ONSITE_SURVEY_NOT_REPLACEMENT_PURCHASE':
      return { kind: 'not-purchase', message: 'Lịch này không phải mua thiết bị thay thế: khảo sát như bình thường.' }
    case 'ONSITE_SURVEY_EVIDENCE_REQUIRED':
      return { kind: 'message', message: 'Cần một ảnh mới của vị trí lắp thiết bị thay thế.' }
    case 'ONSITE_APPOINTMENT_NOT_FOUND':
      return { kind: 'message', message: 'Lịch khảo sát này không còn là của bạn. Tải lại trang.' }
    default:
      if (code?.startsWith('FILE_'))
        return {
          kind: 'message',
          message: 'Ảnh chưa được hệ thống xác minh hoặc đã dùng ở nơi khác. Chụp và tải ảnh khác.',
        }
      return { kind: 'message', message: null }
  }
}

const SOURCES: Record<string, string> = {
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
