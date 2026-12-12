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

export const START_RULES: Record<string, string> = {
  INSTALLATION_ACCEPTANCE: 'Từ ngày khách nghiệm thu lắp đặt',
  MANUFACTURER_ACTIVATION: 'Từ ngày kích hoạt với hãng',
  HANDOVER: 'Từ ngày bàn giao công trình',
  REPAIR_COMPLETION: 'Từ ngày hoàn thành sửa chữa',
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
export const remediesText = (remedies: readonly string[] | null | undefined) =>
  remedies && remedies.length > 0 ? remedies.map(remedyLabel).join(', ') : 'Không có'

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
export const warrantyTypeLabel = (type: string | null | undefined) => (type ? (WARRANTY_TYPES[type] ?? type) : '—')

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
  if (result === 'REQUIRES_REVIEW') return { label: 'Cần quản lý xác nhận', tone: 'warn' }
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
  CONDITIONS_TO_CONFIRM: 'Cần xác nhận điều kiện áp dụng',
  CONDITIONS_UNCONFIRMED: 'Chưa xác nhận điều kiện áp dụng',
  EXCLUSIONS_UNCONFIRMED: 'Chưa xác nhận trường hợp loại trừ',
  EVIDENCE_UNCONFIRMED: 'Chưa xác nhận đủ bằng chứng',
  REQUIRED_EVIDENCE_MISSING: 'Thiếu bằng chứng bắt buộc',
  EXCLUSION_ESTABLISHED: 'Có trường hợp loại trừ',
  CONDITIONS_NOT_MET: 'Không đạt điều kiện áp dụng',
  NO_WARRANTY_EXTENSION: 'Thiết bị không có gia hạn bảo hành',
  WARRANTY_EXTENSION_IN_FORCE: 'Gia hạn bảo hành đang hiệu lực',
  REPAIR_WARRANTY_IN_FORCE: 'Bảo hành sửa chữa đang hiệu lực',
  FAULT_OUTSIDE_REPAIR_SCOPE: 'Lỗi khác với phần đã sửa trước đó',
  LEGACY_REPAIR_WARRANTY_WITHOUT_SCOPE: 'Bảo hành sửa chữa cũ không ghi phạm vi',
  DISASTER_CLAIM_APPROVED: 'Yêu cầu hỗ trợ thiên tai đã duyệt',
  DISASTER_CLAIM_PENDING: 'Yêu cầu hỗ trợ thiên tai đang chờ duyệt',
  DISASTER_CLAIM_NOT_APPROVED: 'Yêu cầu hỗ trợ thiên tai không được duyệt',
  NO_APPLICABLE_WARRANTY: 'Không có bảo hành nào áp dụng',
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
  DEFECT_CAUSE_UNCONFIRMED: 'Chưa xác nhận lỗi do sản phẩm',
  NOT_PRODUCT_DEFECT: 'Không phải lỗi của sản phẩm',
  REPLACEMENT_CONDITIONS_UNCONFIRMED: 'Chưa xác nhận điều kiện đổi mới',
  REPLACEMENT_CONDITIONS_NOT_MET: 'Không đạt điều kiện đổi mới',
  REPLACEMENT_EXCLUSIONS_UNCONFIRMED: 'Chưa xác nhận trường hợp không đổi mới',
  REPLACEMENT_EXCLUSION_ESTABLISHED: 'Thuộc trường hợp không đổi mới',
  REQUIRED_EVIDENCE_MISSING: 'Thiếu bằng chứng bắt buộc',
  EVIDENCE_UNCONFIRMED: 'Chưa xác nhận đủ bằng chứng',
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
  if (result === 'REQUIRES_REVIEW') return { label: 'Cần quản lý xác nhận', tone: 'warn' }
  return { label: 'Chưa đánh giá', tone: 'neutral' }
}
export const reasonLabel = (code: string) => REASONS[code] ?? code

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
