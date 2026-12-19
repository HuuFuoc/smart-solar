import type { BusinessV3ReadinessView } from '@/types/res/warrantyRes'

// Nhãn của cấu hình bảo hành và đánh giá bảo hành (backend a36a92c, Modules.Warranty). Không import giá trị qua "@/" để chạy
// được bằng node --test

type Tone = 'neutral' | 'info' | 'ok' | 'warn' | 'danger'
type Meta = { label: string; tone: Tone }

export const FAULT_SCOPES = [
  { value: 'PANEL', label: 'Tấm pin' },
  { value: 'INVERTER', label: 'Biến tần' },
  { value: 'BATTERY', label: 'Pin lưu trữ' },
  { value: 'METER', label: 'Thiết bị đo' },
  { value: 'INSTALLATION', label: 'Phần thi công' },
] as const

export const POLICY_CATEGORIES = [
  { value: 'MANUFACTURER', label: 'Bảo hành của hãng' },
  { value: 'INSTALLATION_WORKMANSHIP', label: 'Bảo hành thi công' },
  { value: 'REPAIR_WORKMANSHIP', label: 'Bảo hành sửa chữa' },
] as const

// Cùng câu với hợp đồng và PDF (backend 97b8329, ContractPresentation.StartRule)
export const START_RULES: Record<string, string> = {
  INSTALLATION_ACCEPTANCE: 'Kể từ ngày nghiệm thu công trình',
  MANUFACTURER_ACTIVATION: 'Kể từ ngày kích hoạt bảo hành của nhà sản xuất',
  HANDOVER: 'Kể từ ngày bàn giao công trình',
  REPAIR_COMPLETION: 'Kể từ ngày hoàn thành sửa chữa',
}

export const REMEDIES = [
  { value: 'REPAIR', label: 'Sửa chữa' },
  { value: 'REPLACEMENT', label: 'Thay thiết bị' },
  { value: 'PARTS', label: 'Linh kiện' },
  { value: 'LABOR', label: 'Nhân công' },
  { value: 'TRANSPORT', label: 'Vận chuyển' },
] as const

// Mã đóng không có nhãn (bản backend sau) thì ghi "Không xác định", không in mã thô
const UNKNOWN = 'Không xác định'

const labelIn = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((x) => x.value === value)?.label ?? UNKNOWN

export const scopeLabel = (scope: string) => labelIn(FAULT_SCOPES, scope)
export const categoryLabel = (category: string) => labelIn(POLICY_CATEGORIES, category)
export const remedyLabel = (remedy: string) => labelIn(REMEDIES, remedy)
export const startRuleLabel = (rule: string | null) => (rule ? (START_RULES[rule] ?? UNKNOWN) : '—')

const VN_DATE = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** Mốc nghiệm thu đã có thì ghi ngày thật ("Từ ngày 18/12/2026"), chưa có thì giữ câu của hợp đồng */
export function startRuleText(rule: string | null | undefined, acceptedAt?: string | null) {
  if (rule === 'INSTALLATION_ACCEPTANCE' && acceptedAt) return `Từ ngày ${VN_DATE.format(new Date(acceptedAt))}`
  return rule ? (START_RULES[rule] ?? UNKNOWN) : '-'
}
export const remediesText = (remedies: readonly string[] | null | undefined) =>
  remedies && remedies.length > 0 ? remedies.map(remedyLabel).join(', ') : 'Không có'

// ---- bảo hành và đổi mới miễn phí trên hợp đồng (backend 97b8329, MigraDocContractPdfRenderer mục 5): mọi giá trị lấy từ bản chụp
// trong hợp đồng, chỉ ghi tên (không mã lỗi, mã / phiên bản chính sách, nguồn điều khoản). Không bao giờ suy đổi mới từ thời hạn bảo
// hành hay danh mục, không tự đặt thời hạn đổi mới

const CONTRACT_REMEDIES: Record<string, string> = {
  REPAIR: 'Sửa chữa',
  REPLACEMENT: 'Thay thế',
  PARTS: 'Linh kiện, vật tư',
  LABOR: 'Nhân công',
  TRANSPORT: 'Vận chuyển',
}

type ContractTermsInput = {
  category?: string | null
  provider: string | null
  durationMonths: number | null
  startRule: string | null
  conditions: string | null
  exclusions: string | null
  requiredEvidence: string | null
  remedyScope: readonly string[]
  covered: readonly { name: string }[]
  excluded: readonly { name: string }[]
  replacementTermsModel?: string | null
  replacementDurationMonths?: number | null
  replacementConditions?: string | null
  replacementExclusions?: string | null
  replaceable?: readonly { name: string }[]
  /** Ngày khách nghiệm thu công trình; có thì mốc "nghiệm thu" ghi thành ngày thật */
  acceptedAt?: string | null
}

type Row = { k: string; v: string }

/** "120 tháng", "24 tháng", "02 tháng": ít nhất hai chữ số như PDF */
export const contractMonths = (months: number) => `${String(months).padStart(2, '0')} tháng`

/** "02 tháng kể từ ngày nghiệm thu công trình"; mốc lạ thì nói theo mốc bảo hành của thiết bị */
export function periodFrom(months: number, startRule: string | null | undefined, acceptedAt?: string | null) {
  const start = startRule ? (acceptedAt ? startRuleText(startRule, acceptedAt) : START_RULES[startRule]) : undefined
  const from = start ? start.charAt(0).toLowerCase() + start.slice(1) : 'kể từ thời điểm bắt đầu bảo hành của thiết bị'
  return `${contractMonths(months)} ${from}`
}

const names = (faults: readonly { name: string }[] | undefined) => (faults ?? []).map((f) => f.name).join('; ')

/** Năm dòng "Chính sách bảo hành", đúng thứ tự PDF; dòng không có dữ liệu thì bỏ như PDF */
export function contractWarrantyRows(t: ContractTermsInput): Row[] {
  const scope = [
    names(t.covered),
    t.remedyScope.length > 0
      ? `Phương thức khắc phục: ${t.remedyScope.map((r) => CONTRACT_REMEDIES[r] ?? UNKNOWN).join(', ')}`
      : '',
  ].filter(Boolean)
  const conditions = [
    t.conditions?.trim(),
    t.requiredEvidence?.trim() ? `Hồ sơ cần có: ${t.requiredEvidence.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n')
  const excluded = [names(t.excluded), t.exclusions?.trim()].filter(Boolean).join('\n')
  return [
    { k: 'Thời hạn bảo hành', v: t.durationMonths ? contractMonths(t.durationMonths) : '-' },
    { k: 'Thời điểm bắt đầu', v: startRuleText(t.startRule, t.acceptedAt) },
    { k: 'Hạng mục bảo hành', v: scope.length > 0 ? scope.join('\n') : '-' },
    ...(conditions ? [{ k: 'Điều kiện bảo hành', v: conditions }] : []),
    ...(excluded ? [{ k: 'Trường hợp loại trừ', v: excluded }] : []),
  ]
}

const isManufacturer = (t: ContractTermsInput) =>
  t.category ? t.category === 'MANUFACTURER' : t.provider === 'MANUFACTURER'

/**
 * Dòng "Chính sách đổi mới miễn phí": chỉ dòng bảo hành của hãng (null với bảo hành thi công, sửa chữa). INDEPENDENT có thời hạn: thời
 * hạn kể từ mốc bắt đầu, lỗi được đổi, điều kiện, loại trừ. INDEPENDENT không thời hạn: "Không áp dụng". LEGACY_REMEDY_SCOPE (và hợp
 * đồng trước 12/12/2026 không có mô hình): không thời hạn, thay thế chỉ theo phương thức khắc phục "Thay thế" của bảo hành
 */
export function contractReplacementRows(t: ContractTermsInput): Row[] | null {
  if (!isManufacturer(t)) return null
  if (t.replacementTermsModel === 'INDEPENDENT') {
    if (t.replacementDurationMonths == null) return [{ k: 'Đổi mới miễn phí', v: 'Không áp dụng' }]
    return [
      { k: 'Thời hạn đổi mới', v: periodFrom(t.replacementDurationMonths, t.startRule, t.acceptedAt) },
      { k: 'Hạng mục đổi mới', v: names(t.replaceable) || '-' },
      {
        k: 'Điều kiện đổi mới',
        v:
          t.replacementConditions?.trim() ||
          'Lỗi do nhà sản xuất được xác nhận, có đủ bằng chứng và được SmartSolar phê duyệt.',
      },
      { k: 'Trường hợp loại trừ', v: t.replacementExclusions?.trim() || '-' },
    ]
  }
  return [
    {
      k: 'Đổi mới miễn phí',
      v: t.remedyScope.includes('REPLACEMENT')
        ? 'Không có thời hạn đổi mới riêng. Việc thay thế thiết bị được thực hiện theo phương thức khắc phục "Thay thế" của chính sách bảo hành nêu trên.'
        : 'Không áp dụng: chính sách bảo hành của thiết bị không có phương thức thay thế.',
    },
  ]
}

export function policyStatusMeta(status: string): Meta {
  if (status === 'DRAFT') return { label: 'Bản nháp', tone: 'warn' }
  if (status === 'ACTIVE') return { label: 'Đang áp dụng', tone: 'ok' }
  if (status === 'RETIRED') return { label: 'Đã ngừng', tone: 'neutral' }
  return { label: status, tone: 'neutral' }
}

/** Loại sản phẩm danh mục ứng với phạm vi mã lỗi; SOLAR_PANEL là PANEL. Loại khác không có bảo hành theo mã lỗi */
export function productScope(productType: string | null | undefined): string | null {
  const type = productType?.trim().toUpperCase()
  if (type === 'SOLAR_PANEL' || type === 'PANEL') return 'PANEL'
  if (type === 'INVERTER' || type === 'BATTERY' || type === 'METER') return type
  return null
}

// ---- màn Sẵn sàng vận hành

const CHECK_LABELS: Record<string, string> = {
  COMPANY_SIGNATORY: 'Quản lý được uỷ quyền ký xác nhận hợp đồng',
  COMPANY_IDENTITY: 'Thông tin pháp lý của công ty',
  PRIVATE_STORAGE_CONFIGURED: 'Kho tệp riêng tư',
  DIAGNOSTIC_FAULTS: 'Mã lỗi chẩn đoán cho mọi phạm vi cần dùng',
  INSTALLATION_WORKMANSHIP_POLICY: 'Chính sách bảo hành thi công',
  REPAIR_WORKMANSHIP_POLICY: 'Chính sách bảo hành sửa chữa',
  MANUFACTURER_POLICIES: 'Chính sách bảo hành hãng cho từng sản phẩm',
  POLICY_FAULT_DEFINITIONS: 'Mỗi chính sách có ít nhất một lỗi được bảo hành đang dùng',
  STORAGE_WRITE_VERIFIED: 'Đã ghi thử được vào kho tệp',
  PDF_RENDERING_VERIFIED: 'Đã tạo được PDF hợp đồng',
}
export const checkLabel = (code: string) => CHECK_LABELS[code] ?? code

/** Phạm vi còn thiếu mã lỗi, đọc từ câu của mục DIAGNOSTIC_FAULTS ("no active fault code for: A, B") */
export function missingFaultScopes(view: Pick<BusinessV3ReadinessView, 'checks'>): string[] {
  const check = view.checks.find((c) => c.code === 'DIAGNOSTIC_FAULTS' && !c.ready)
  const list = check?.detail?.match(/no active fault code for:\s*([A-Z_, ]+)/)?.[1]
  return list
    ? list
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : []
}

/**
 * Mục này chưa nói lên điều gì: backend trả true khi chưa có chính sách nào đang áp dụng (không có gì để kiểm), nên không được
 * hiện là "đạt"
 */
export function checkIsVacuous(view: Pick<BusinessV3ReadinessView, 'checks'>, code: string) {
  if (code !== 'POLICY_FAULT_DEFINITIONS') return false
  const ready = (c: string) => view.checks.find((x) => x.code === c)?.ready === true
  return (
    !ready('INSTALLATION_WORKMANSHIP_POLICY') && !ready('REPAIR_WORKMANSHIP_POLICY') && !ready('MANUFACTURER_POLICIES')
  )
}

// ---- đánh giá bảo hành của một lỗi

const WARRANTY_TYPES: Record<string, string> = {
  MANUFACTURER: 'Bảo hành của hãng',
  WARRANTY_EXTENSION: 'Gia hạn bảo hành',
  INSTALLATION_WORKMANSHIP: 'Bảo hành thi công',
  REPAIR_WORKMANSHIP: 'Bảo hành sửa chữa',
  DISASTER_PROTECTION: 'Gói bảo vệ thiên tai',
}
export const warrantyTypeLabel = (type: string | null | undefined) =>
  type ? (WARRANTY_TYPES[type] ?? 'Bảo hành khác') : '—'

/** `coverage` của quyết định ứng với loại bảo hành backend đánh giá */
const COVERAGE_TYPES: Record<string, string> = {
  MANUFACTURER_WARRANTY: 'MANUFACTURER',
  WARRANTY_EXTENSION: 'WARRANTY_EXTENSION',
  INSTALLATION_WARRANTY: 'INSTALLATION_WORKMANSHIP',
  REPAIR_WARRANTY: 'REPAIR_WORKMANSHIP',
  DISASTER_PROTECTION: 'DISASTER_PROTECTION',
}
export const coverageWarrantyType = (coverage: string) => COVERAGE_TYPES[coverage] ?? null

export function eligibilityMeta(result: string | null | undefined): Meta {
  if (result === 'ELIGIBLE') return { label: 'Được bảo hành', tone: 'ok' }
  if (result === 'NOT_ELIGIBLE') return { label: 'Không được bảo hành', tone: 'neutral' }
  if (result === 'REQUIRES_REVIEW') return { label: 'Còn thiếu thông tin', tone: 'warn' }
  return { label: 'Chưa đánh giá', tone: 'neutral' }
}

const REASONS: Record<string, string> = {
  WITHIN_WARRANTY_PERIOD: 'Còn trong thời hạn',
  WARRANTY_EXPIRED: 'Đã hết hạn lúc khách báo lỗi',
  WARRANTY_NOT_STARTED: 'Chưa tới ngày bắt đầu bảo hành',
  WARRANTY_START_NOT_DETERMINED: 'Chưa xác định được ngày bắt đầu bảo hành',
  FAULT_COVERED: 'Lỗi nằm trong danh sách bảo hành',
  FAULT_EXCLUDED: 'Lỗi nằm trong danh sách loại trừ',
  FAULT_NOT_COVERED: 'Lỗi không có trong chính sách',
  POLICY_SNAPSHOT_MISSING: 'Hợp đồng không ghi điều khoản bảo hành này',
  POLICY_MISSING_AT_CONTRACT: 'Lúc lập hợp đồng chưa có chính sách cho thiết bị này',
  ASSET_NOT_ACTIVE: 'Thiết bị không còn hoạt động trên công trình',
  // Bốn mã dưới chỉ còn trong đánh giá cũ (backend c8fd08f không tạo nữa: điều khoản không còn là điều kiện chờ)
  CONDITIONS_TO_CONFIRM: 'Điều kiện áp dụng (đánh giá cũ)',
  CONDITIONS_UNCONFIRMED: 'Điều kiện áp dụng chưa ghi (đánh giá cũ)',
  EXCLUSIONS_UNCONFIRMED: 'Trường hợp loại trừ chưa ghi (đánh giá cũ)',
  EVIDENCE_UNCONFIRMED: 'Bằng chứng chưa ghi (đánh giá cũ)',
  REQUIRED_EVIDENCE_MISSING: 'Thiếu bằng chứng bắt buộc',
  EXCLUSION_ESTABLISHED: 'Có trường hợp loại trừ',
  CONDITIONS_NOT_MET: 'Không đạt điều kiện áp dụng',
  NO_WARRANTY_EXTENSION: 'Thiết bị không có gia hạn bảo hành',
  WARRANTY_EXTENSION_IN_FORCE: 'Gia hạn bảo hành đang hiệu lực',
  REPAIR_WARRANTY_IN_FORCE: 'Bảo hành sửa chữa đang hiệu lực',
  FAULT_OUTSIDE_REPAIR_SCOPE: 'Lỗi khác với phần đã sửa trước đó',
  LEGACY_REPAIR_WARRANTY_WITHOUT_SCOPE: 'Bảo hành sửa chữa cũ không ghi phạm vi',
  // Hỗ trợ thiên tai tự xét (f302d0d)
  DISASTER_CLAIM_APPROVED: 'Đủ điều kiện hỗ trợ của gói thiên tai',
  DISASTER_CLAIM_PENDING: 'Chờ ảnh hiện trạng thiệt hại của kỹ thuật viên',
  DISASTER_CLAIM_NOT_APPROVED: 'Không đủ điều kiện hỗ trợ của gói thiên tai',
  NO_APPLICABLE_WARRANTY: 'Không có bảo hành nào áp dụng',
}

/**
 * Việc cần làm khi bảo hành của hãng chưa xét được vì thiết bị không ở trạng thái ACTIVE (ASSET_NOT_ACTIVE, backend
 * WarrantyEligibility.Manufacturer): thiết bị mới lắp đang chờ khách nghiệm thu thì bảo hành chưa bắt đầu; thiết bị đã bị thay thì
 * bảo hành nằm ở thiết bị mới. null khi trạng thái khác
 */
export function assetNotActiveText(status: string | null | undefined): string | null {
  if (status === 'PENDING_ACCEPTANCE')
    return 'Thiết bị này vừa lắp và đang chờ khách nghiệm thu lắp đặt, nên bảo hành của hãng chưa bắt đầu. Khách nghiệm thu xong thì bấm Xét lại.'
  if (status === 'REPLACED')
    return 'Thiết bị này đã được thay bằng thiết bị khác. Chọn thiết bị đang lắp trên công trình rồi gửi lại chẩn đoán.'
  return null
}

/** Lý do của đánh giá đổi mới miễn phí (replacementEvaluation.reasonCodes, backend 45e0452) */
const REPLACEMENT_REASONS: Record<string, string> = {
  DEVICE_NOT_IN_CONTRACT_SCHEDULE: 'Thiết bị không có trong bảng bảo hành của hợp đồng',
  NO_REPLACEMENT_ENTITLEMENT: 'Hợp đồng không có quyền đổi mới miễn phí',
  WITHIN_REPLACEMENT_PERIOD: 'Còn trong thời hạn đổi mới',
  REPLACEMENT_PERIOD_EXPIRED: 'Đã hết thời hạn đổi mới lúc khách báo lỗi',
  REPLACEMENT_PERIOD_NOT_STARTED: 'Chưa tới thời hạn đổi mới',
  WARRANTY_START_NOT_DETERMINED: 'Chưa xác định được ngày bắt đầu bảo hành',
  DIAGNOSIS_UNRESOLVED: 'Chẩn đoán chưa chốt mã lỗi',
  FAULT_REPLACEMENT_ELIGIBLE: 'Lỗi thuộc danh sách được đổi mới',
  FAULT_NOT_REPLACEMENT_ELIGIBLE: 'Lỗi không thuộc danh sách được đổi mới',
  // *_UNCONFIRMED: chỉ còn trong đánh giá cũ (c8fd08f)
  DEFECT_CAUSE_UNCONFIRMED: 'Nguyên nhân lỗi chưa ghi (đánh giá cũ)',
  NOT_PRODUCT_DEFECT: 'Không phải lỗi của sản phẩm',
  REPLACEMENT_CONDITIONS_UNCONFIRMED: 'Điều kiện đổi mới chưa ghi (đánh giá cũ)',
  REPLACEMENT_CONDITIONS_NOT_MET: 'Không đạt điều kiện đổi mới',
  REPLACEMENT_EXCLUSIONS_UNCONFIRMED: 'Trường hợp không đổi mới chưa ghi (đánh giá cũ)',
  REPLACEMENT_EXCLUSION_ESTABLISHED: 'Thuộc trường hợp không đổi mới',
  REQUIRED_EVIDENCE_MISSING: 'Thiếu bằng chứng bắt buộc',
  EVIDENCE_UNCONFIRMED: 'Bằng chứng chưa ghi (đánh giá cũ)',
  EVIDENCE_INSUFFICIENT: 'Bằng chứng chưa đủ',
  LEGACY_REMEDY_INCLUDES_REPLACEMENT: 'Điều khoản cũ có thay thiết bị trong phần miễn phí',
  LEGACY_REMEDY_EXCLUDES_REPLACEMENT: 'Điều khoản cũ không có thay thiết bị trong phần miễn phí',
  LEGACY_DEVICE_WITHOUT_SNAPSHOT: 'Thiết bị của hợp đồng cũ, không có điều khoản chụp vào hợp đồng',
  WARRANTY_COVERAGE_NOT_DECIDED: 'Chưa quyết định cách tính chi phí bảo hành',
}

/** null khi mã chưa có nhãn: khi đó hiện câu giải thích của backend */
export const replacementReasonLabel = (code: string) => REPLACEMENT_REASONS[code] ?? null

export function replacementEligibilityMeta(result: string | null | undefined): Meta {
  if (result === 'ELIGIBLE') return { label: 'Được đổi mới miễn phí', tone: 'ok' }
  if (result === 'NOT_ELIGIBLE') return { label: 'Không được đổi mới miễn phí', tone: 'neutral' }
  if (result === 'REQUIRES_REVIEW') return { label: 'Còn thiếu thông tin', tone: 'warn' }
  return { label: 'Chưa đánh giá', tone: 'neutral' }
}
/** null khi mã chưa có nhãn: không in mã thô */
export const reasonLabel = (code: string) => REASONS[code] ?? null

export const REPAIR_METHODS = [
  { value: 'ON_SITE', label: 'Sửa tại công trình' },
  { value: 'OFF_SITE', label: 'Mang đi sửa' },
  { value: 'REPLACEMENT', label: 'Thay thiết bị' },
] as const
export const repairMethodLabel = (method: string | null | undefined) =>
  method ? labelIn(REPAIR_METHODS, method) : 'Chưa chọn'

export function diagnosisStateMeta(state: string | null | undefined): Meta | null {
  if (state === 'CLASSIFIED') return { label: 'Đã xác định lỗi', tone: 'ok' }
  if (state === 'UNRESOLVED') return { label: 'Chưa xác định được lỗi', tone: 'warn' }
  if (state === 'CORRECTION_REQUIRED') return { label: 'Cần sửa chẩn đoán', tone: 'danger' }
  return null
}

// ---- Bảo hành miễn phí không áp được cho cách sửa (AFTER_SALES_PARTIAL_REMEDY_UNDETERMINED, backend WarrantyDiagnosis.CoverageProblemAsync)
// Mỗi cách sửa cần một số phần việc (RequiredRemedies); phần chính sách không gồm thì khách trả. Backend chỉ tách được khi phần khách
// trả và phần bảo hành trả thuộc hai loại tiền khác nhau của báo giá (sửa chữa và nhân công cùng là tiền công; linh kiện và thay
// thiết bị cùng là tiền thiết bị). Không tách được, hoặc chính sách không gồm phần nào, thì hạng mục còn chờ: chọn cách sửa khác

const REMEDY_KIND: Record<string, string> = {
  REPAIR: 'LABOR',
  LABOR: 'LABOR',
  PARTS: 'PARTS',
  REPLACEMENT: 'PARTS',
  TRANSPORT: 'TRANSPORT',
}

/** Phần việc một cách sửa cần (RequiredRemedies của backend); `hasParts`: hạng mục có ghi vật tư cần */
export function requiredRemedies(method: string | null | undefined, hasParts = false): string[] {
  if (method === 'ON_SITE') return hasParts ? ['REPAIR', 'LABOR', 'PARTS'] : ['REPAIR', 'LABOR']
  if (method === 'OFF_SITE')
    return hasParts ? ['REPAIR', 'LABOR', 'TRANSPORT', 'PARTS'] : ['REPAIR', 'LABOR', 'TRANSPORT']
  if (method === 'REPLACEMENT') return ['REPLACEMENT', 'LABOR']
  return []
}

/** Chính sách có phạm vi `scope` không áp được cho cách sửa: phần không được gồm; null khi áp được (đủ, hoặc tách được phần khách trả) */
export function remedyConflict(method: string | null | undefined, scope: readonly string[], hasParts = false) {
  const required = requiredRemedies(method, hasParts)
  const uncovered = required.filter((r) => !scope.includes(r))
  if (uncovered.length === 0) return null
  const covered = required.filter((r) => scope.includes(r))
  const coveredKinds = new Set(covered.map((r) => REMEDY_KIND[r]))
  if (covered.length > 0 && !uncovered.some((r) => coveredKinds.has(REMEDY_KIND[r]))) return null
  return { uncovered, noneCovered: covered.length === 0 }
}

const remedyWords = (codes: readonly string[]) =>
  codes.map((c) => (REMEDIES.find((r) => r.value === c)?.label ?? c).toLowerCase()).join(', ')

/**
 * Câu cho kỹ thuật viên khi bảo hành miễn phí được nhưng không áp được cho cách sửa đã chọn, kèm cách sửa áp được. null khi không vướng.
 * Thay thiết bị miễn phí của hãng còn xét điều kiện đổi mới riêng, nên chỉ gợi ý, backend quyết định
 */
export function remedyConflictText(
  warrantyName: string,
  method: string | null | undefined,
  scope: readonly string[],
  hasParts = false,
): string | null {
  const conflict = remedyConflict(method, scope, hasParts)
  if (!conflict) return null
  const others = REPAIR_METHODS.filter((m) => m.value !== method && !remedyConflict(m.value, scope, hasParts)).map(
    (m) => m.label.toLowerCase(),
  )
  const why = conflict.noneCovered
    ? `${warrantyName} không gồm phần nào của cách ${repairMethodLabel(method).toLowerCase()}.`
    : `${warrantyName} không gồm ${remedyWords(conflict.uncovered)}, nên với cách ${repairMethodLabel(method).toLowerCase()} hệ thống không tách được phần bảo hành trả và phần khách trả.`
  return others.length > 0
    ? `${why} Sửa chẩn đoán, chọn cách sửa ${others.join(' hoặc ')}.`
    : `${why} Không cách sửa nào áp được chính sách này; báo quản lý.`
}

const FREE_WARRANTY_TYPES = ['MANUFACTURER', 'WARRANTY_EXTENSION', 'INSTALLATION_WORKMANSHIP', 'REPAIR_WORKMANSHIP']

/** Các câu vướng cách sửa của mọi bảo hành miễn phí đang "Được bảo hành" trong một đánh giá */
export function evaluationRemedyConflicts(
  evaluation:
    | { candidates: readonly { warrantyType: string; result: string; remedyScope: readonly string[] }[] }
    | null
    | undefined,
  method: string | null | undefined,
  hasParts = false,
): string[] {
  if (!evaluation || !method) return []
  return evaluation.candidates
    .filter((c) => c.result === 'ELIGIBLE' && FREE_WARRANTY_TYPES.includes(c.warrantyType))
    .map((c) => remedyConflictText(warrantyTypeLabel(c.warrantyType), method, c.remedyScope, hasParts))
    .filter((t): t is string => t !== null)
}
