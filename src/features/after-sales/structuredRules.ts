import type { AfterSalesEventView, ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'
import type {
  ReplacementEvaluationView,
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
  'DISASTER_CLAIM_PENDING',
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
    return isLegacyOnly(own) ? { blocked: null, reasonRequired: true } : no('cần xác nhận thêm')
  }
  if (free) return no('đang có bảo hành miễn phí')
  const disaster = candidates.find((c) => c.warrantyType === 'DISASTER_PROTECTION')?.result === 'ELIGIBLE'
  if (coverage === 'DISASTER_PROTECTION')
    return disaster && request.claim?.status === 'APPROVED' ? open : no('chưa duyệt hỗ trợ')
  if (disaster) return no('đã duyệt gói thiên tai')
  const review = candidates.filter((c) => c.result === 'REQUIRES_REVIEW')
  if (review.some((c) => !isLegacyOnly(c))) return no('cần xác nhận thêm')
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

const factsOf = (warrantyType: string, lines: string[]): PendingFact[] =>
  lines.flatMap((line) => {
    const match = FACT_LINE.exec(line)
    if (!match) return []
    const fact = match[1] as PolicyFact
    // Câu của backend cho nguyên nhân lỗi là tiếng Anh, không phải điều khoản do quản trị viết
    const text =
      fact === 'DEFECT_CAUSE'
        ? 'Xác nhận, kèm ảnh, nguyên nhân là lỗi của sản phẩm hoặc nhà sản xuất.'
        : match[2]!.replace(/ \(no visit evidence yet\)$/, '')
    return [{ warrantyType, fact, text }]
  })

/** Dòng "FACT: nội dung" của backend: thay tên điều khoản bằng tiêu đề tiếng Việt; dòng khác giữ nguyên */
export function missingConditionText(line: string) {
  const match = FACT_LINE.exec(line)
  if (!match) return line
  const fact = match[1] as PolicyFact
  return fact === 'DEFECT_CAUSE' ? 'Chưa xác nhận nguyên nhân là lỗi của sản phẩm' : `${FACTS[fact].title}: ${match[2]}`
}

/**
 * Điều khoản còn chờ quản lý xác nhận, đọc từ `missingConditions` ("CONDITIONS: …") của loại bảo hành có ghi điều khoản và của
 * đánh giá đổi mới miễn phí (điều khoản mới của hãng). Mục trùng (cùng loại, cùng điều khoản) chỉ lấy một lần
 */
export function pendingFacts(
  evaluation: WarrantyEvaluationView | null,
  replacement?: ReplacementEvaluationView | null,
): PendingFact[] {
  const all = [
    ...(evaluation?.candidates ?? []).flatMap((c) =>
      c.result !== 'REQUIRES_REVIEW' || !c.policySnapshotId ? [] : factsOf(c.warrantyType, c.missingConditions),
    ),
    ...(replacement?.result === 'REQUIRES_REVIEW' &&
    replacement.basis === 'INDEPENDENT_REPLACEMENT_POLICY' &&
    replacement.policySnapshotId
      ? factsOf('MANUFACTURER', replacement.missingConditions)
      : []),
  ]
  return all.filter((f, i) => all.findIndex((x) => x.warrantyType === f.warrantyType && x.fact === f.fact) === i)
}

export function factError(outcome: string, evidenceIds: readonly string[], reason: string) {
  if (!outcome) return 'Chọn kết luận.'
  if ((outcome === 'SUFFICIENT' || outcome === 'PRODUCT_DEFECT') && evidenceIds.length === 0)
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
