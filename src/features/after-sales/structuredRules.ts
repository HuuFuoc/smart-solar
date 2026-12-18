import type { AfterSalesEventView, ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'
import type {
  ServiceItemDiagnosisView,
  WarrantyCandidateView,
  WarrantyEvaluationView,
} from '@/types/res/structuredAfterSalesRes'
import { coverageWarrantyType } from '../warranty/warrantyDisplay.ts'

// Luật hạng mục có mã lỗi (backend a36a92c, WarrantyDiagnosis.CoverageProblemAsync). Backend đánh giá lại khi lưu; ở đây chỉ để mở
// đúng lựa chọn và báo trước việc còn thiếu. Không import giá trị qua "@/" để chạy được bằng node --test

export const STRUCTURED_COVERAGES = [
  'MANUFACTURER_WARRANTY',
  'WARRANTY_EXTENSION',
  'INSTALLATION_WARRANTY',
  'REPAIR_WARRANTY',
  'DISASTER_PROTECTION',
  'CHARGEABLE',
] as const

const FREE_TYPES = ['MANUFACTURER', 'WARRANTY_EXTENSION', 'INSTALLATION_WORKMANSHIP', 'REPAIR_WORKMANSHIP']
const LEGACY_REASONS = ['POLICY_SNAPSHOT_MISSING', 'LEGACY_REPAIR_WARRANTY_WITHOUT_SCOPE']
const FACT_REASONS = [
  'REQUIRED_EVIDENCE_MISSING',
  'WARRANTY_START_NOT_DETERMINED',
  'ASSET_NOT_ACTIVE',
  'POLICY_MISSING_AT_CONTRACT',
  // f302d0d: chờ ảnh hiện trạng thiệt hại của buổi
  'DISASTER_CLAIM_PENDING',
  // Ba mã dưới chỉ còn trong đánh giá cũ (c8fd08f không tạo nữa)
  'CONDITIONS_UNCONFIRMED',
  'EXCLUSIONS_UNCONFIRMED',
  'EVIDENCE_UNCONFIRMED',
]

/** Hồ sơ cũ không ghi điều khoản: quản lý quyết theo cách cũ, bắt buộc ghi lý do */
export const isLegacyOnly = (c: Pick<WarrantyCandidateView, 'reasonCodes'>) =>
  c.reasonCodes.some((r) => LEGACY_REASONS.includes(r)) && !c.reasonCodes.some((r) => FACT_REASONS.includes(r))

export const isStructured = (i: Pick<ServiceItemDiagnosisView, 'diagnosisState'>) => i.diagnosisState !== null

/** Chưa chốt được chi phí khi kỹ thuật viên chưa xác định lỗi hoặc đang phải sửa chẩn đoán */
export const diagnosisBlocks = (i: Pick<ServiceItemDiagnosisView, 'diagnosisState'>) =>
  i.diagnosisState === 'UNRESOLVED' || i.diagnosisState === 'CORRECTION_REQUIRED'

type Context = Pick<ServiceRequestView, 'withinInstallationWarranty' | 'withinRepairWarranty' | 'claim'>
type Check = { blocked: string | null; reasonRequired: boolean }

const open: Check = { blocked: null, reasonRequired: false }
const no = (blocked: string): Check => ({ blocked, reasonRequired: false })

/** Cách tính chi phí này có lưu được không, và có phải ghi lý do không */
export function coverageCheck(evaluation: WarrantyEvaluationView | null, coverage: string, request: Context): Check {
  const candidates = evaluation?.candidates ?? []
  const free = candidates.find((c) => c.result === 'ELIGIBLE' && FREE_TYPES.includes(c.warrantyType))
  const type = coverageWarrantyType(coverage)
  const own = candidates.find((c) => c.warrantyType === type)

  if (type && FREE_TYPES.includes(type)) {
    if (!own || own.result === 'NOT_ELIGIBLE') return no('không áp dụng')
    if (coverage === 'INSTALLATION_WARRANTY' && !request.withinInstallationWarranty) return no('hết hạn')
    if (coverage === 'REPAIR_WARRANTY' && !request.withinRepairWarranty) return no('không có')
    if (own.result === 'ELIGIBLE') return open
    return isLegacyOnly(own) ? { blocked: null, reasonRequired: true } : no('còn thiếu thông tin')
  }
  if (free) return no('đang có bảo hành miễn phí')
  const disaster = candidates.find((c) => c.warrantyType === 'DISASTER_PROTECTION')?.result === 'ELIGIBLE'
  if (coverage === 'DISASTER_PROTECTION')
    return disaster && request.claim?.status === 'APPROVED' ? open : no('chưa đủ điều kiện hỗ trợ')
  if (disaster) return no('đã duyệt gói thiên tai')
  const review = candidates.filter((c) => c.result === 'REQUIRES_REVIEW')
  if (review.some((c) => !isLegacyOnly(c))) return no('còn thiếu thông tin')
  return { blocked: null, reasonRequired: review.length > 0 }
}

/** Lựa chọn chọn sẵn: cách đầu tiên lưu được; chưa cách nào được thì để trống */
export const suggestedCoverage = (evaluation: WarrantyEvaluationView | null, request: Context) =>
  STRUCTURED_COVERAGES.find((c) => coverageCheck(evaluation, c, request).blocked === null) ?? ''

// ---------------------------------------------------------------- xác nhận điều khoản của chính sách

export type PolicyFact =
  'CONDITIONS' | 'EXCLUSIONS' | 'EVIDENCE' | 'DEFECT_CAUSE' | 'REPLACE_CONDITIONS' | 'REPLACE_EXCLUSIONS'

export const FACTS: Record<PolicyFact, { title: string; yes: [string, string]; no: [string, string] }> = {
  CONDITIONS: {
    title: 'Điều kiện áp dụng',
    yes: ['SATISFIED', 'Đạt điều kiện'],
    no: ['NOT_SATISFIED', 'Không đạt điều kiện'],
  },
  EXCLUSIONS: {
    title: 'Trường hợp loại trừ',
    yes: ['NOT_APPLICABLE', 'Không thuộc trường hợp loại trừ'],
    no: ['APPLIES', 'Thuộc trường hợp loại trừ'],
  },
  EVIDENCE: {
    title: 'Bằng chứng bắt buộc',
    yes: ['SUFFICIENT', 'Đủ bằng chứng'],
    no: ['INSUFFICIENT', 'Chưa đủ bằng chứng'],
  },
  // Ba mục dưới chỉ để xét đổi mới miễn phí theo điều khoản mới của hãng
  DEFECT_CAUSE: {
    title: 'Nguyên nhân lỗi',
    yes: ['PRODUCT_DEFECT', 'Lỗi của sản phẩm, nhà sản xuất'],
    no: ['NOT_PRODUCT_DEFECT', 'Không phải lỗi của sản phẩm'],
  },
  REPLACE_CONDITIONS: {
    title: 'Điều kiện đổi mới',
    yes: ['SATISFIED', 'Đạt điều kiện đổi mới'],
    no: ['NOT_SATISFIED', 'Không đạt điều kiện đổi mới'],
  },
  REPLACE_EXCLUSIONS: {
    title: 'Trường hợp không đổi mới',
    yes: ['NOT_APPLICABLE', 'Không thuộc trường hợp không đổi mới'],
    no: ['APPLIES', 'Thuộc trường hợp không đổi mới'],
  },
}

const FACT_LINE = /^(CONDITIONS|EXCLUSIONS|EVIDENCE|DEFECT_CAUSE|REPLACE_CONDITIONS|REPLACE_EXCLUSIONS): ([\s\S]*)$/

export type PendingFact = { warrantyType: string; fact: PolicyFact; text: string }

/** Hậu tố tiếng Anh backend gắn vào dòng bằng chứng còn thiếu (c8fd08f) */
const EVIDENCE_SUFFIX: [RegExp, string][] = [
  [/ \(no visit evidence yet\)$/, ' (buổi chưa có ảnh)'],
  [/ \(recorded as insufficient\)$/, ' (đã ghi là chưa đủ)'],
]
const withoutSuffix = (text: string) => EVIDENCE_SUFFIX.reduce((t, [re]) => t.replace(re, ''), text)
const translateSuffix = (text: string) => EVIDENCE_SUFFIX.reduce((t, [re, vi]) => t.replace(re, vi), text)

/** Câu tiếng Anh của backend cho dữ liệu đổi mới còn thiếu (ReplacementEligibilityEngine, c8fd08f) */
const MISSING_SENTENCES: [RegExp, string][] = [
  [
    /^the original warranty start is not recorded yet/i,
    'Chưa có ngày bắt đầu bảo hành gốc (nghiệm thu lắp đặt hoặc ngày kích hoạt của hãng)',
  ],
  [/visit evidence \(photos\) of the damage/i, 'Chưa có ảnh hiện trạng thiệt hại của buổi kiểm tra'],
  [/visit evidence/i, 'Buổi kiểm tra chưa có ảnh của lỗi'],
]

/**
 * Dòng thông tin còn thiếu của backend ("FACT: nội dung" hoặc câu tiếng Anh): thay tên điều khoản bằng tiêu đề tiếng Việt, dịch hậu tố
 * và các câu đã biết; dòng khác giữ nguyên
 */
/** Có chữ tiếng Việt có dấu: câu người ghi (điều khoản, ghi chú), hiện được nguyên văn */
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i
const GENERIC_MISSING = 'Còn thiếu thông tin để xét bảo hành'

/** Câu backend chưa có bản dịch: câu tiếng Việt giữ nguyên, câu tiếng Anh thay bằng câu chung */
const knownOrGeneric = (text: string) =>
  MISSING_SENTENCES.find(([re]) => re.test(text))?.[1] ?? (VIETNAMESE.test(text) ? text : GENERIC_MISSING)

export function missingConditionText(line: string) {
  const match = FACT_LINE.exec(line)
  if (!match) return knownOrGeneric(line)
  const fact = match[1] as PolicyFact
  return fact === 'DEFECT_CAUSE' ? 'Nguyên nhân lỗi chưa rõ' : `${FACTS[fact].title}: ${translateSuffix(match[2]!)}`
}

/**
 * Thông tin quản lý được sửa (không bắt buộc, backend c8fd08f): bảo hành tự xét không chờ xác nhận nào; quản lý chỉ ghi khi kiểm tra
 * cho thấy có trường hợp loại trừ, không đạt điều kiện hoặc bằng chứng chưa đủ (kèm ảnh). Chỉ liệt kê điều khoản mà điều khoản đã
 * ký của hạng mục có ghi: điều kiện / loại trừ của từng loại bảo hành có bản chụp hợp đồng khi hạng mục còn mở, chưa có kết quả;
 * nguyên nhân lỗi, điều kiện / loại trừ đổi mới của hãng khi hợp đồng có điều khoản đổi mới riêng. Bằng chứng chỉ khi backend đang
 * báo thiếu (không có văn bản điều khoản trong view)
 */
export function correctableFacts(
  d: Pick<ServiceItemDiagnosisView, 'diagnosisState' | 'status' | 'coverage' | 'evaluation' | 'replacementEvaluation'>,
): PendingFact[] {
  if (d.diagnosisState !== 'CLASSIFIED') return []
  const out: PendingFact[] = []
  const evidenceOf = (warrantyType: string, lines: string[]) =>
    lines.flatMap((line) => {
      const match = FACT_LINE.exec(line)
      return match?.[1] === 'EVIDENCE'
        ? [{ warrantyType, fact: 'EVIDENCE' as const, text: withoutSuffix(match[2]!) }]
        : []
    })
  if (d.status === 'OPEN' && d.coverage === 'PENDING')
    for (const c of d.evaluation?.candidates ?? []) {
      if (!c.policySnapshotId || !FREE_TYPES.includes(c.warrantyType)) continue
      if (c.conditions?.trim()) out.push({ warrantyType: c.warrantyType, fact: 'CONDITIONS', text: c.conditions })
      if (c.exclusions?.trim()) out.push({ warrantyType: c.warrantyType, fact: 'EXCLUSIONS', text: c.exclusions })
      out.push(...evidenceOf(c.warrantyType, c.missingConditions))
    }
  const r = d.replacementEvaluation
  const replacementOpen =
    d.status !== 'DONE' &&
    d.status !== 'DECLINED' &&
    (d.coverage === 'PENDING' || d.coverage === 'MANUFACTURER_WARRANTY')
  if (r && replacementOpen && r.basis === 'INDEPENDENT_REPLACEMENT_POLICY' && r.policySnapshotId) {
    out.push({
      warrantyType: 'MANUFACTURER',
      fact: 'DEFECT_CAUSE',
      text: 'Nguyên nhân lỗi là lỗi của sản phẩm hoặc nhà sản xuất.',
    })
    if (r.replacementConditions?.trim())
      out.push({ warrantyType: 'MANUFACTURER', fact: 'REPLACE_CONDITIONS', text: r.replacementConditions })
    if (r.replacementExclusions?.trim())
      out.push({ warrantyType: 'MANUFACTURER', fact: 'REPLACE_EXCLUSIONS', text: r.replacementExclusions })
    out.push(...evidenceOf('MANUFACTURER', r.missingConditions))
  }
  return out.filter((f, i) => out.findIndex((x) => x.warrantyType === f.warrantyType && x.fact === f.fact) === i)
}

export function factError(outcome: string, evidenceIds: readonly string[], reason: string, alwaysEvidence = false) {
  if (!outcome) return 'Chọn kết luận.'
  if ((alwaysEvidence || outcome === 'SUFFICIENT' || outcome === 'PRODUCT_DEFECT') && evidenceIds.length === 0)
    return 'Chọn ít nhất một ảnh làm bằng chứng.'
  if (evidenceIds.length > 20) return 'Chọn tối đa 20 ảnh.'
  if (!reason.trim()) return 'Ghi căn cứ của kết luận.'
  return null
}

// ---------------------------------------------------------------- thiết bị mang đi sửa không thành công

type Item = Pick<
  PickupItemView,
  'originalSerialNumber' | 'serviceItemId' | 'repairOutcome' | 'replacement' | 'status' | 'coverage'
>
type Receipt = Pick<PickupReceiptView, 'receiptNumber' | 'status'>

export type Resolution = {
  /** Hạng mục thay thế có tính tiền quản lý đã đề xuất */
  replacementItemId: string | null
  returnAuthorized: boolean
  /** UNRESOLVED: đã trả tiền sửa mà không sửa được (backend 41c6517, chỉ ghi nhận). Ba giá trị còn lại là lịch sử quy trình hoàn tiền cũ */
  financial: 'UNRESOLVED' | 'REVIEW' | 'REFUND_DUE' | 'NO_REFUND' | null
}

/**
 * Phiếu nhận không trả các quyết định này nên đọc từ lịch sử của yêu cầu (chỉ nhân viên thấy).
 * shortcut: bám câu ghi lịch sử của backend a36a92c, bỏ khi PickupItemView trả financialResolutionStatus và replacementServiceItemId
 */
export function pickupResolution(history: AfterSalesEventView[] | null, receipt: Receipt, item: Item): Resolution {
  const events = history ?? []
  const device = `${receipt.receiptNumber}: ${item.originalSerialNumber};`
  const own = (type: string) => events.find((e) => e.eventType === type && e.detail?.startsWith(device))
  const FINANCIAL = {
    PAID_REPAIR_NOT_COMPLETED: 'UNRESOLVED',
    FINANCIAL_REVIEW_REQUIRED: 'REVIEW',
    FAILED_REPAIR_REFUND_DUE: 'REFUND_DUE',
    NO_REFUND_DUE: 'NO_REFUND',
  }
  const money = events
    .filter(
      (e) =>
        e.eventType in FINANCIAL && e.detail?.toLowerCase().startsWith(`item ${item.serviceItemId}:`.toLowerCase()),
    )
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .at(-1)
  return {
    replacementItemId:
      /; item ([0-9a-f-]{36});/i.exec(own('CHARGEABLE_REPLACEMENT_PROPOSED')?.detail ?? '')?.[1] ?? null,
    returnAuthorized: own('UNREPAIRED_RETURN_AUTHORIZED') !== undefined,
    financial: money ? (FINANCIAL[money.eventType as keyof typeof FINANCIAL] as Resolution['financial']) : null,
  }
}

/** Bảo hành đã chọn có quyền đổi thiết bị không. Hạng mục cũ không có mã lỗi thì mọi bảo hành đều được đổi */
export function replacementEntitled(coverage: string, diagnosis: ServiceItemDiagnosisView | undefined) {
  const type = coverageWarrantyType(coverage)
  if (!type || coverage === 'DISASTER_PROTECTION') return false
  if (!diagnosis?.diagnosisState || !diagnosis.evaluation) return true
  return (
    diagnosis.evaluation.candidates.find((c) => c.warrantyType === type)?.remedyScope.includes('REPLACEMENT') ?? false
  )
}

/**
 * Quản lý còn quyết được gì với thiết bị sửa không thành công. Đề xuất thay có tính tiền đã bỏ (backend eaea35b, 410): khách muốn mua
 * thiết bị mới thì kỹ thuật viên mở hợp đồng mua thay thế ở buổi trả thiết bị. Đề xuất cũ đã trả tiền vẫn ghi được thiết bị thay
 */
export function failedPickupActions(
  receipt: Receipt,
  item: Item,
  resolution: Resolution,
  entitled: boolean,
  items: Pick<ServiceRequestView['items'][number], 'itemId' | 'status'>[],
) {
  const failed =
    receipt.status === 'CONFIRMED' &&
    item.status === 'UNDER_REPAIR' &&
    item.repairOutcome === 'NOT_REPAIRED' &&
    !item.replacement
  const proposal = items.find((i) => i.itemId === resolution.replacementItemId)
  const paid = proposal?.status === 'AUTHORIZED' || proposal?.status === 'DONE'
  return {
    returnUnrepaired: failed && !resolution.returnAuthorized && !paid,
    /** Thiết bị thay thế khách đã trả tiền: ghi được dù không thuộc bảo hành */
    purchasedReplacement: failed && !entitled && paid,
  }
}

// ---------------------------------------------------------------- xét quyền bảo hành tự động (backend 9b9a1c5)

const ENTITLEMENT_OUTCOMES: Record<string, { label: string; who: string }> = {
  DECIDED: { label: 'Đã xét xong', who: 'Không cần làm thêm.' },
  INSUFFICIENT_INFORMATION: {
    label: 'Thiếu thông tin',
    who: 'Còn thiếu ảnh, cách sửa hoặc ngày bắt đầu bảo hành. Bổ sung rồi xét lại; chưa tính tiền khách.',
  },
  DIAGNOSIS_UNRESOLVED: { label: 'Chưa xác định được lỗi', who: 'Kỹ thuật viên chẩn đoán lại bằng mã lỗi đã đăng ký.' },
  // Chỉ còn trong kết quả cũ (f302d0d không tạo nữa: hỗ trợ thiên tai tự xét)
  AWAITING_CLAIM_DECISION: {
    label: 'Chờ xét hỗ trợ thiên tai (kết quả cũ)',
    who: 'Kết quả cũ. Bấm Xét lại để hệ thống xét theo luật hiện tại.',
  },
  LEGACY_DECISION_REQUIRED: {
    label: 'Hợp đồng cũ, quản lý quyết định',
    who: 'Hợp đồng ký trước khi có lịch bảo hành: quản lý quyết định chi phí kèm lý do.',
  },
}

export const entitlementOutcomeMeta = (outcome: string | null | undefined) =>
  outcome ? (ENTITLEMENT_OUTCOMES[outcome] ?? { label: 'Đang xét bảo hành', who: '' }) : null

/** Hạng mục của hợp đồng cũ không có lịch bảo hành: chỉ những hạng mục này quản lý còn quyết định chi phí */
export const legacyDecisionItems = <T extends { coverage: string; status: string; entitlementOutcome?: string | null }>(
  items: readonly T[],
) =>
  items.filter(
    (i) => i.coverage === 'PENDING' && i.status === 'OPEN' && i.entitlementOutcome === 'LEGACY_DECISION_REQUIRED',
  )

const WARRANTY_PREFIX: Record<string, string> = {
  MANUFACTURER: 'Bảo hành của hãng',
  WARRANTY_EXTENSION: 'Gia hạn bảo hành',
  INSTALLATION_WORKMANSHIP: 'Bảo hành lắp đặt',
  REPAIR_WORKMANSHIP: 'Bảo hành sửa chữa',
  DISASTER_PROTECTION: 'Gói thiên tai',
}
const FACT_PREFIX: Record<string, string> = {
  CONDITIONS: 'điều kiện',
  EXCLUSIONS: 'trường hợp loại trừ',
  EVIDENCE: 'bằng chứng',
  DEFECT_CAUSE: 'nguyên nhân lỗi',
  REPLACE_CONDITIONS: 'điều kiện đổi mới',
  REPLACE_EXCLUSIONS: 'loại trừ khi đổi mới',
}

/**
 * Một dòng `missingInformation` của backend ("MANUFACTURER: EVIDENCE: Ảnh thiết bị…"): đổi hai tiền tố mã sang tiếng Việt, giữ
 * nguyên phần chữ của điều khoản. Dòng không theo mẫu thì giữ nguyên
 */
export function missingInformationText(line: string) {
  const parts = line.split(': ')
  const warranty = parts[0] ? WARRANTY_PREFIX[parts[0]] : undefined
  if (!warranty || parts.length < 2) return knownOrGeneric(line)
  const fact = parts[1] ? FACT_PREFIX[parts[1]] : undefined
  const raw = parts.slice(fact ? 2 : 1).join(': ')
  const translated = translateSuffix(raw)
  const rest =
    MISSING_SENTENCES.find(([re]) => re.test(raw))?.[1] ?? (VIETNAMESE.test(translated) ? translated : GENERIC_MISSING)
  return fact ? `${warranty}, ${fact}: ${rest}` : `${warranty}: ${rest}`
}
