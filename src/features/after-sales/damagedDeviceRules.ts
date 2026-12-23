import type { Tone } from '@/components/common/ui/badge'
import type { ServiceEvidenceView } from '@/types/res/customerAfterSalesRes'
import type { ReplacementPurchaseFact } from '@/types/res/equipmentPickupRes'
import type { DamagedDeviceView, TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'
import {
  CHANGE_KINDS,
  reassessmentDetails,
  reassessmentReasonText,
  type ChangeKind,
  type CompatibilityDraft,
} from '../onsite-survey/replacementSurveyRules.ts'

// Thiết bị hư phát hiện trong buổi hẹn và mua thiết bị thay thế tại công trình (backend 9bff5a9, OnSiteReplacementPurchase.cs). Kỹ thuật
// viên ghi hư hỏng theo serial đọc trên thiết bị; khi phải thay mà không có bảo hành nào chịu thiết bị, khách có thể mua thiết bị mới theo
// hợp đồng mới (luồng 2: khảo sát, giỏ hàng, báo giá, hợp đồng, ký, 30%, lắp, nghiệm thu, 70%). Việc tiếp theo (`nextAction`) và lý do
// chưa mua được do backend tính: app không tự xét bảo hành hay quyền lợi. Gói thiên tai không hỗ trợ thiết bị mới. Chỉ import kiểu để chạy
// được bằng node --test. Bản Web theo đúng luật của app di động (Smart-Solar-Mobile src/lib/damagedDevice.ts)
// Backend dc7dc5a: lần mua mới không có lịch khảo sát, không khảo sát lại. Biên bản khảo sát của công trình hiện hữu được dùng lại ngay khi
// mở (yêu cầu khảo sát Completed), kỹ thuật viên sang thẳng giỏ báo giá bằng `surveyRequestId`. Mở được trong buổi đang làm hoặc ở buổi
// kiểm tra đã gửi kết quả (không ở lại), khi yêu cầu chưa đóng. Trước khi mở phải xác nhận rõ thiết bị thay thế có cần đổi kết cấu,
// đấu nối điện hay cấu hình không (`changesRequired`)

export const SERIAL_MAX = 100
export const CONDITION_MAX = 500
export const CAUSE_MAX = 1000
export const EVIDENCE_MAX = 10
export const PURCHASE_NOTE_MAX = 500
export const DECLINE_REASON_MAX = 1000

type VisitLike = Pick<TechnicianVisitView, 'purpose' | 'status' | 'assignmentStatus' | 'waitingOnSite'>

/**
 * Buổi vẫn là của kỹ thuật viên này để xem thiết bị hư: đang nhận, hoặc đã gửi báo cáo. Gửi báo cáo xong backend chuyển phân công sang
 * COMPLETED, mà view buổi hẹn chỉ đọc phân công PENDING / ACCEPTED (FindCurrentAssignmentAsync), nên `assignmentStatus` về null: buổi
 * REPORTED không còn phân công đang mở vẫn là của mình (đường đọc /technicians/me chỉ trả buổi của mình, backend xét quyền theo
 * TechnicianUserId của buổi). Sau báo cáo vẫn cần thấy lần mua thiết bị thay thế để làm tiếp báo giá của nó
 */
export const isOwnVisit = (
  v: Pick<TechnicianVisitView, 'assignmentStatus'> & Partial<Pick<TechnicianVisitView, 'status'>>,
) =>
  v.assignmentStatus === 'ACCEPTED' ||
  v.assignmentStatus === 'COMPLETED' ||
  (v.status === 'REPORTED' && v.assignmentStatus == null)

/** Buổi kiểm tra của mình đã gửi kết quả và đóng (không ở lại công trình): backend dc7dc5a vẫn cho ghi hư, mời mua, ghi khách không mua */
export const isReportedInspection = (v: Pick<TechnicianVisitView, 'purpose' | 'status' | 'assignmentStatus'>) =>
  v.purpose === 'INSPECTION' && v.status === 'REPORTED' && isOwnVisit(v)

/**
 * Ghi hư hỏng và quyết định mua được: buổi của mình đang làm (buổi kiểm tra thì sau khi báo kết quả và ở lại), hoặc buổi kiểm tra đã gửi
 * kết quả mà không ở lại. Yêu cầu đã đóng thì backend từ chối (AFTER_SALES_INVALID_STATE); web không có trạng thái yêu cầu nên để backend
 * trả lời
 */
export const canWorkOnDamage = (v: VisitLike) =>
  (v.assignmentStatus === 'ACCEPTED' &&
    v.status === 'IN_PROGRESS' &&
    (v.purpose !== 'INSPECTION' || v.waitingOnSite)) ||
  isReportedInspection(v)

/** Hạng mục backend đóng vì khách mua thiết bị mới thay thế (`workResult` mẫu cố định, xem workResultText) */
export const boughtReplacement = (workResult: string | null | undefined) =>
  /^Not repaired: the customer buys a replacement device under a new contract/.test(workResult?.trim() ?? '')

type ActionInfo = { label: string; tone: Tone; detail: string }

const ACTIONS: Record<string, ActionInfo> = {
  RECORD_DAMAGE: {
    label: 'Cần ghi hư hỏng',
    tone: 'danger',
    detail: 'Đọc serial trên thiết bị, ghi tình trạng, nguyên nhân và chọn ảnh của buổi này.',
  },
  COMPLETE_DIAGNOSIS: {
    label: 'Cần chẩn đoán xong',
    tone: 'danger',
    detail: 'Chọn mã lỗi cho hạng mục của thiết bị ở khối Bảo hành theo hợp đồng (Sửa chẩn đoán).',
  },
  SUPPLY_ENTITLEMENT_FACTS: {
    label: 'Chờ xét bảo hành',
    tone: 'info',
    detail:
      'Hệ thống chưa quyết định bảo hành: bổ sung thông tin ở khối Bảo hành theo hợp đồng rồi xét lại. Chưa bán gì lúc này.',
  },
  REPAIR: {
    label: 'Sửa theo quy trình sửa chữa',
    tone: 'info',
    detail: 'Cách sửa không phải thay thiết bị: sửa tại chỗ hoặc mang đi sửa như bình thường.',
  },
  FREE_REPLACEMENT: {
    label: 'Bảo hành thay thiết bị',
    tone: 'ok',
    detail: 'Bảo hành chịu thiết bị: thay theo quy trình bảo hành, không bán cho khách.',
  },
  AFTER_SALES_QUOTATION: {
    label: 'Đã nằm trong báo giá sửa chữa',
    tone: 'info',
    detail: 'Hạng mục đã được báo giá, trả tiền hoặc làm xong trong yêu cầu này: làm tiếp ở đó, không bán lần nữa.',
  },
  OFFER_REPLACEMENT_PURCHASE: {
    label: 'Mời khách mua thiết bị thay thế',
    tone: 'danger',
    detail:
      'Thiết bị phải thay và không có bảo hành nào chịu thiết bị. Khách đồng ý thì mở mua thiết bị mới theo hợp đồng mới; không đồng ý thì ghi lý do.',
  },
  CONTINUE_PURCHASE: {
    label: 'Đang mua thiết bị thay thế',
    tone: 'info',
    detail:
      'Làm tiếp báo giá và hợp đồng mới của lần mua, dùng biên bản khảo sát gốc, không khảo sát lại. Thiết bị cũ chỉ thành Đã thay khi khách nghiệm thu thiết bị mới.',
  },
  REPLACED: { label: 'Đã được thay', tone: 'neutral', detail: 'Thiết bị này đã được thay.' },
  NONE: {
    label: 'Không có việc ở đây',
    tone: 'neutral',
    detail: 'Không làm được gì thêm cho thiết bị này trong buổi này.',
  },
}

/**
 * Nhãn của việc tiếp theo. DISASTER_SUPPORTED_WORK đã ngừng (backend không còn trả): không bao giờ là việc đang mở, đọc như NONE. Mã lạ
 * cũng như NONE, không tự đoán
 */
export const nextActionInfo = (action: string | null | undefined): ActionInfo =>
  (action && action !== 'DISASTER_SUPPORTED_WORK' ? ACTIONS[action] : null) ?? ACTIONS.NONE!

const BLOCKERS: Record<string, string> = {
  AFTER_SALES_INVALID_STATE: 'Thiết bị không còn đang dùng, hoặc đã có thiết bị thay đang chờ khách nghiệm thu.',
  AFTER_SALES_ASSET_NOT_SERIALISED:
    'Thiết bị nằm trong lô ghi theo số lượng: tách thiết bị khỏi lô (ghi serial) trước.',
  AFTER_SALES_EQUIPMENT_OFF_SITE: 'Thiết bị đang được mang đi sửa: việc thay xử lý khi thiết bị về.',
  SERVICE_ITEM_NOT_FOUND: 'Thiết bị chưa có hạng mục chẩn đoán trong yêu cầu này: thêm hạng mục cho thiết bị trước.',
  AFTER_SALES_DAMAGE_NOT_RECORDED: 'Chưa ghi hư hỏng của thiết bị.',
  AFTER_SALES_DIAGNOSIS_UNRESOLVED: 'Chưa chẩn đoán xong: cần mã lỗi đã đăng ký.',
  AFTER_SALES_REPAIR_POSSIBLE:
    'Cách sửa không phải thay thiết bị. Không sửa được thì chẩn đoán lại với cách sửa Thay thiết bị.',
  AFTER_SALES_ENTITLEMENT_UNRESOLVED: 'Bảo hành chưa được quyết định: bổ sung thông tin trước.',
  AFTER_SALES_FREE_REPLACEMENT_APPLICABLE: 'Bảo hành chịu thiết bị: thay theo quy trình bảo hành, không bán.',
  AFTER_SALES_REPLACEMENT_PURCHASE_EXISTS: 'Hạng mục đã được báo giá, trả tiền hoặc làm xong trong yêu cầu này.',
}

/** Vì sao chưa mua được, bằng tiếng Việt; mã lạ thì giữ câu của backend */
export const blockerText = (d: Pick<DamagedDeviceView, 'purchaseBlockerCode' | 'purchaseBlocker'>) =>
  d.purchaseBlockerCode ? (BLOCKERS[d.purchaseBlockerCode] ?? d.purchaseBlocker ?? null) : null

const LIFECYCLE: Record<string, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Đang dùng', tone: 'info' },
  PENDING_ACCEPTANCE: { label: 'Chờ khách nghiệm thu', tone: 'info' },
  REPLACED: { label: 'Đã thay thế', tone: 'neutral' },
}
/** Vòng đời của thiết bị (khác tình trạng hư hỏng) */
export const lifecycleLabel = (status: string) => LIFECYCLE[status] ?? { label: status, tone: 'neutral' as Tone }

/**
 * Nhãn chính của thiết bị cho khách và kỹ thuật viên: thay thế xong (REPLACED) là Đã thay thế; còn đang dùng (ACTIVE) mà đã ghi hư là
 * Hư hỏng, không hoạt động; còn lại theo vòng đời. Chỉ đọc trạng thái backend trả, không tự đổi
 */
export function deviceConditionMeta(d: { status: string; nonOperationalSince?: string | null }): {
  label: string
  tone: Tone
} {
  if (d.status === 'REPLACED') return { label: 'Đã thay thế', tone: 'neutral' }
  if (d.status === 'ACTIVE' && d.nonOperationalSince) return { label: 'Hư hỏng – Không hoạt động', tone: 'danger' }
  return lifecycleLabel(d.status)
}

/** Tình trạng kỹ thuật: hư từ lúc nào; null khi chưa ghi hư hỏng */
export const isDamaged = (d: { nonOperationalSince?: string | null }) => Boolean(d.nonOperationalSince)

/** Hạng mục của thiết bị đủ chẩn đoán để ghi hư hỏng (backend nhận CLASSIFIED hoặc UNRESOLVED) */
export const diagnosedForDamage = (d: Pick<DamagedDeviceView, 'itemId' | 'diagnosisState'>) =>
  Boolean(d.itemId) && (d.diagnosisState === 'CLASSIFIED' || d.diagnosisState === 'UNRESOLVED')

/** Ghi (hoặc cập nhật) hư hỏng: thiết bị đang dùng, có serial, hạng mục đã chẩn đoán, chưa có lần mua đang mở */
export const canRecordDamage = (d: DamagedDeviceView) =>
  d.status === 'ACTIVE' &&
  Boolean(d.serialNumber) &&
  diagnosedForDamage(d) &&
  d.nextAction !== 'CONTINUE_PURCHASE' &&
  d.nextAction !== 'REPLACED'

/**
 * Hạng mục sửa (tại công trình hoặc mang đi), thiết bị đang dùng chưa ghi hư và không có lần mua: khối Thiết bị hư hỏng không có việc gì
 * cho thiết bị này nên không hiện. Backend xét "chưa ghi hư" trước "cách sửa" nên vẫn trả RECORD_DAMAGE, nhưng ghi hư chỉ để mời mua thiết
 * bị thay thế; luồng sửa (báo giá, sửa, báo cáo) không cần. Chẩn đoán lại thành Thay thiết bị, hoặc đã ghi hư, thì hiện lại
 */
export const repairNeedsNoDamage = (
  d: Pick<DamagedDeviceView, 'status' | 'repairMethod' | 'nonOperationalSince' | 'replacementPurchase'>,
) =>
  d.status === 'ACTIVE' &&
  (d.repairMethod === 'ON_SITE' || d.repairMethod === 'OFF_SITE') &&
  !d.nonOperationalSince &&
  !d.replacementPurchase

/** Ảnh dùng làm bằng chứng: chỉ ảnh của chính buổi này (backend từ chối ảnh của buổi khác) */
export const visitEvidence = (v: Pick<TechnicianVisitView, 'visitId' | 'evidence'>): ServiceEvidenceView[] =>
  v.evidence.filter((e) => !e.visitId || e.visitId === v.visitId)

const sameSerial = (a: string, b: string | null) => Boolean(b) && a.trim().toUpperCase() === b!.trim().toUpperCase()

export type DamageDraft = { serialNumber: string; physicalCondition: string; reason: string; evidenceIds: string[] }

export const emptyDamage = (): DamageDraft => ({ serialNumber: '', physicalCondition: '', reason: '', evidenceIds: [] })

/** Kiểm trước khi gửi; serial phải khớp thiết bị đang chọn (không so với thiết bị khác, không tạo thiết bị mới) */
export function damageError(device: Pick<DamagedDeviceView, 'serialNumber'>, d: DamageDraft): string | null {
  const serial = d.serialNumber.trim()
  if (!serial) return 'Gõ serial đọc trên tem của thiết bị.'
  if (serial.length > SERIAL_MAX) return `Serial tối đa ${SERIAL_MAX} ký tự.`
  if (!sameSerial(serial, device.serialNumber))
    return 'Serial không khớp thiết bị này. Đọc lại tem trên thiết bị đang kiểm tra.'
  if (!d.physicalCondition.trim()) return 'Ghi tình trạng bên ngoài của thiết bị.'
  if (d.physicalCondition.trim().length > CONDITION_MAX) return `Tình trạng tối đa ${CONDITION_MAX} ký tự.`
  if (!d.reason.trim()) return 'Ghi vì sao thiết bị hư hoặc không hoạt động.'
  if (d.reason.trim().length > CAUSE_MAX) return `Nguyên nhân tối đa ${CAUSE_MAX} ký tự.`
  const photos = new Set(d.evidenceIds).size
  if (photos < 1) return 'Chọn ít nhất một ảnh của buổi này. Chụp ở mục Ảnh hiện trường nếu chưa có.'
  if (photos > EVIDENCE_MAX) return `Chọn tối đa ${EVIDENCE_MAX} ảnh.`
  return null
}

export const damageBody = (device: Pick<DamagedDeviceView, 'itemId'>, d: DamageDraft) => ({
  serialNumber: d.serialNumber.trim(),
  itemId: device.itemId!,
  physicalCondition: d.physicalCondition.trim(),
  reason: d.reason.trim(),
  evidenceIds: [...new Set(d.evidenceIds)],
})

// ---------- Xác nhận thay đổi trước khi mở mua (`changesRequired`, backend dc7dc5a) ----------

/** Câu xác nhận bắt buộc ở cả hai hộp thoại mua (tại công trình và từ buổi trả thiết bị) */
export const NO_CHANGE_CONFIRMATION = 'Thiết bị thay thế không cần thay đổi kết cấu, đấu nối điện hay cấu hình hệ thống'

export { CHANGE_KINDS, type ChangeKind }

/** null: chưa trả lời; 'none': xác nhận không cần thay đổi; 'some': có thay đổi (cần khảo sát mới, backend không mở gì) */
export type ChangesDraft = CompatibilityDraft

/** Không chọn sẵn: kỹ thuật viên phải tự trả lời */
export const emptyChanges = (): ChangesDraft => ({ answer: null, kinds: [] })

export function changesError(d: ChangesDraft): string | null {
  if (d.answer === null) return `Xác nhận: ${NO_CHANGE_CONFIRMATION.toLowerCase()}, hoặc chọn thay đổi cần làm.`
  if (d.answer === 'some' && d.kinds.length === 0) return 'Chọn thay đổi mà thiết bị thay thế cần.'
  return null
}

/** `changesRequired` gửi đi: [] chỉ khi đã xác nhận không cần thay đổi; có thay đổi thì gửi đúng các loại đã chọn */
export const changesRequiredOf = (d: ChangesDraft): string[] =>
  d.answer === 'none' ? [] : [...new Set(d.kinds)].filter((k) => CHANGE_KINDS.some((c) => c.value === k))

/** Chỉ gửi khi khách đã đồng ý: `customerAgreed` luôn true, không có đường nào gửi false */
export const purchaseBody = (device: Pick<DamagedDeviceView, 'itemId'>, note: string, changes: ChangesDraft) => ({
  itemId: device.itemId!,
  customerAgreed: true as const,
  note: note.trim() || null,
  changesRequired: changesRequiredOf(changes),
})

/**
 * 409 AFTER_SALES_REPLACEMENT_SURVEY_REQUIRED: không dùng lại được biên bản gốc hoặc có thay đổi, không có gì được mở. Lý do bằng tiếng
 * Việt (`details.reasons`) và các ô biên bản gốc còn thiếu (`details.missing`)
 */
export function surveyRequiredDetails(details: unknown): { reasons: string[]; missing: string[] } {
  const { reasons, missing } = reassessmentDetails(details)
  return { reasons: [...new Set(reasons)].map(reassessmentReasonText), missing }
}

/** Việc tiếp theo của một lần mua đang mở: sang báo giá (mọi lần mua mới), hoặc dùng biên bản gốc trên lịch cũ (lần mua trước dc7dc5a) */
export type PurchaseNext =
  { kind: 'quotation'; surveyRequestId: string } | { kind: 'legacy-survey'; appointmentId: string }

/**
 * Theo `awaitsSurvey` của backend. Máy chủ chưa có cờ này thì suy ra: còn lịch và yêu cầu khảo sát chưa Completed là lần mua cũ chờ khảo
 * sát. Lần mua đã đóng (rút, huỷ) thì không còn việc
 */
export function purchaseNext(
  p: Pick<ReplacementPurchaseFact, 'surveyRequestId' | 'appointmentId' | 'surveyRequestStatus'> &
    Partial<Pick<ReplacementPurchaseFact, 'awaitsSurvey' | 'isOpen'>>,
): PurchaseNext | null {
  if (p.isOpen === false) return null
  const awaits =
    p.awaitsSurvey ?? (hasAppointment(p.appointmentId) && p.surveyRequestStatus?.toUpperCase() !== 'COMPLETED')
  if (!awaits) return { kind: 'quotation', surveyRequestId: p.surveyRequestId }
  return hasAppointment(p.appointmentId) ? { kind: 'legacy-survey', appointmentId: p.appointmentId! } : null
}

/** Kết quả của lệnh mở mua (OnSiteReplacementPurchaseView / ReplacementPurchaseView): cùng luật, theo trạng thái yêu cầu khảo sát */
export const openedPurchaseNext = (v: {
  surveyRequestId: string
  appointmentId: string | null
  surveyRequestStatus?: string | null
}): PurchaseNext | null => purchaseNext({ ...v, surveyRequestStatus: v.surveyRequestStatus ?? null })

export function declineError(reason: string): string | null {
  if (!reason.trim()) return 'Ghi lý do khách không mua.'
  if (reason.trim().length > DECLINE_REASON_MAX) return `Lý do tối đa ${DECLINE_REASON_MAX} ký tự.`
  return null
}

export const declineBody = (device: Pick<DamagedDeviceView, 'itemId'>, reason: string) => ({
  itemId: device.itemId!,
  reason: reason.trim(),
})

/** Lần mua mới không có lịch (null); bản cũ trả Guid rỗng khi không còn lịch: không mở đường dẫn rỗng */
export const hasAppointment = (id: string | null | undefined) => Boolean(id) && !/^[0-]+$/.test(id!)

/** Câu báo khi ghi hư hỏng, mở hoặc từ chối mua lỗi; null thì dùng câu chung của mã lỗi */
const WRITE_ERRORS: Record<string, string> = {
  SERVICE_VISIT_NOT_FOUND: 'Buổi này không còn là của bạn. Tải lại trang.',
  AFTER_SALES_ASSET_NOT_FOUND: 'Serial này không phải thiết bị của công trình này. Đọc lại tem trên thiết bị.',
  SERVICE_ITEM_NOT_FOUND: 'Hạng mục không thuộc yêu cầu này hoặc không gắn với thiết bị này. Đã tải lại.',
  SERVICE_EVIDENCE_NOT_FOUND: 'Có ảnh không thuộc buổi này. Chọn ảnh chụp trong buổi này.',
  AFTER_SALES_INVALID_STATE:
    'Chưa làm được: buổi chưa bắt đầu, yêu cầu đã đóng, thiết bị không còn đang dùng, hoặc đã có thiết bị thay chờ nghiệm thu. Đã tải lại.',
  AFTER_SALES_REPLACEMENT_SURVEY_REQUIRED:
    'Không dùng lại được biên bản khảo sát gốc nên chưa mở mua. Thiết bị vẫn ghi là hư. Thiết bị thay thế cần khảo sát mới: khách gửi yêu cầu khảo sát cho công trình như bình thường.',
  AFTER_SALES_DAMAGE_NOT_RECORDED: 'Ghi hư hỏng của thiết bị trước.',
  AFTER_SALES_DIAGNOSIS_UNRESOLVED: 'Chẩn đoán thiết bị trước: chọn mã lỗi cho hạng mục của thiết bị.',
  AFTER_SALES_REPAIR_POSSIBLE:
    'Cách sửa không phải thay thiết bị: sửa theo quy trình sửa chữa. Không sửa được thì chẩn đoán lại với cách sửa Thay thiết bị.',
  AFTER_SALES_ENTITLEMENT_UNRESOLVED:
    'Bảo hành chưa được quyết định. Bổ sung thông tin ở khối Bảo hành theo hợp đồng rồi thử lại.',
  AFTER_SALES_FREE_REPLACEMENT_APPLICABLE: 'Bảo hành chịu thiết bị: thay theo quy trình bảo hành, không bán cho khách.',
  AFTER_SALES_REPLACEMENT_PURCHASE_EXISTS:
    'Hạng mục đã được báo giá, trả tiền hoặc làm xong trong yêu cầu này: làm tiếp ở đó, không bán lần nữa.',
  AFTER_SALES_EQUIPMENT_OFF_SITE: 'Thiết bị đang được mang đi sửa: việc thay xử lý khi thiết bị về.',
  AFTER_SALES_ASSET_NOT_SERIALISED: 'Thiết bị nằm trong lô: tách thiết bị khỏi lô (ghi serial) trước.',
  AFTER_SALES_REASON_REQUIRED: 'Ghi lý do khách không mua.',
  AFTER_SALES_REPLACEMENT_PURCHASE_RACE: 'Lần mua của thiết bị này vừa được mở ở nơi khác. Đã tải lại.',
  AFTER_SALES_STALE_REVISION: 'Yêu cầu vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
}
export const damageWriteErrorText = (code: string | null | undefined) => (code ? (WRITE_ERRORS[code] ?? null) : null)

/** Thiết bị cần làm gì lên trước, đã thay xuống cuối */
/**
 * Backend liệt kê thiết bị hư của cả công trình (75ce204, DevicesAsync), cả thiết bị ghi hư ở yêu cầu trước mà chưa được thay. Thiết bị
 * thuộc buổi này: có hạng mục trong yêu cầu này (`itemId`) hoặc đang có lần mua dở (làm tiếp được từ đây). Còn lại là thiết bị hư từ yêu
 * cầu khác, chỉ để xem; khách báo lại thì thêm hạng mục cho thiết bị đó
 */
export function splitDamagedDevices<
  T extends Pick<DamagedDeviceView, 'itemId' | 'nextAction'> & { replacementPurchase?: unknown },
>(devices: readonly T[]) {
  const here = (d: T) => d.itemId !== null || d.nextAction === 'CONTINUE_PURCHASE'
  return { current: devices.filter(here), elsewhere: devices.filter((d) => !here(d)) }
}

export function byUrgency(a: DamagedDeviceView, b: DamagedDeviceView) {
  const rank = (d: DamagedDeviceView) =>
    d.nextAction === 'OFFER_REPLACEMENT_PURCHASE' || d.nextAction === 'RECORD_DAMAGE'
      ? 0
      : d.nextAction === 'REPLACED' || d.nextAction === 'NONE'
        ? 2
        : 1
  return rank(a) - rank(b)
}

/** Tên lỗi tiếng Việt theo danh mục mã lỗi; không có trong danh mục thì giữ mã */
export const faultLabel = (code: string | null | undefined, faults: { code: string; name: string }[] | undefined) =>
  code ? (faults?.find((f) => f.code === code)?.name ?? code) : null

/**
 * Lý do không hoạt động backend ghi (tiếng Anh, hai mẫu cố định): "Damaged ({số yêu cầu}[, {mã lỗi}]): {tình trạng}; cause: {nguyên nhân}"
 * (ghi hư tại công trình) và "Off-site repair failed ({số phiếu}): {lý do}" (mang đi sửa không được). Viết lại bằng tiếng Việt; mẫu
 * khác thì giữ nguyên văn. `faults` null: người xem không có danh mục mã lỗi (khách), bỏ phần lỗi thay vì hiện mã tiếng Anh
 */
export function nonOperationalReasonText(
  reason: string | null | undefined,
  faults?: { code: string; name: string }[] | null,
): string | null {
  if (!reason?.trim()) return null
  const damaged = /^Damaged \(([^,)]+)(?:, ([^)]+))?\): ([\s\S]*?)(?:; cause: ([\s\S]*))?$/.exec(reason.trim())
  if (damaged) {
    const [, request, code, condition, cause] = damaged
    const fault = faults === null ? null : faultLabel(code, faults)
    return [
      `Tình trạng: ${condition!.trim()}.`,
      cause?.trim() ? `Nguyên nhân: ${cause.trim()}.` : null,
      `Ghi ở yêu cầu ${request!.trim()}${fault ? `, lỗi ${fault}` : ''}.`,
    ]
      .filter(Boolean)
      .join(' ')
  }
  const offSite = /^Off-site repair failed \(([^)]+)\): ([\s\S]*)$/.exec(reason.trim())
  if (offSite) return `Mang đi sửa không được (phiếu ${offSite[1]!.trim()}): ${offSite[2]!.trim()}`
  return reason.trim()
}

/**
 * Kết quả của hạng mục do backend tự ghi (tiếng Anh, ba mẫu cố định, 9bff5a9): khách mua thiết bị thay thế (kèm mã yêu cầu khảo sát, không
 * hiện cho người xem; có thể kèm ghi chú sau "; "), khách không mua (kèm lý do), trả lại thiết bị chưa sửa được. Kết quả kỹ thuật viên tự
 * gõ thì giữ nguyên văn
 */
export function workResultText(result: string | null | undefined): string | null {
  const text = result?.trim()
  if (!text) return null
  const bought =
    /^Not repaired: the customer buys a replacement device under a new contract \(purchase survey request [^)]*\)(?:; ([\s\S]*))?$/.exec(
      text,
    )
  if (bought)
    return `Không sửa: khách mua thiết bị mới thay thế theo hợp đồng mới${bought[1]?.trim() ? `. Ghi chú: ${bought[1].trim()}` : ''}`
  const declined = /^Not repaired: the customer declined the replacement purchase \(([\s\S]*)\)$/.exec(text)
  if (declined) return `Không sửa: khách không mua thiết bị thay thế. Lý do: ${declined[1]!.trim()}`
  const unrepaired = /^Returned unrepaired: ([\s\S]*)$/.exec(text)
  if (unrepaired) return `Trả lại thiết bị chưa sửa được: ${unrepaired[1]!.trim()}`
  return text
}
