import type { SigningPackageView } from '@/types/res/contractSigningRes'

// Nhãn và luật hiển thị của duyệt kỹ thuật, ký trên ứng dụng, điều kiện thi công (backend a36a92c). Không import giá trị qua "@/" để
// chạy được bằng node --test

type Tone = 'neutral' | 'info' | 'ok' | 'warn' | 'danger'
type Meta = { label: string; tone: Tone }

export const REVIEW_STATUSES = ['PENDING_REVIEW', 'RETURNED', 'DRAFT', 'APPROVED'] as const

export function reviewStatusMeta(status: string | null | undefined): Meta {
  switch (status) {
    case 'DRAFT':
      return { label: 'Chưa gửi duyệt', tone: 'warn' }
    case 'PENDING_REVIEW':
      return { label: 'Chờ quản lý duyệt', tone: 'info' }
    case 'APPROVED':
      return { label: 'Đã duyệt kỹ thuật', tone: 'ok' }
    case 'RETURNED':
      return { label: 'Bị trả lại', tone: 'danger' }
    case null:
    case undefined:
      return { label: 'Không cần duyệt (hợp đồng cũ)', tone: 'neutral' }
    default:
      return { label: status, tone: 'neutral' }
  }
}

export function signingStateMeta(state: string): Meta {
  switch (state) {
    case 'NOT_READY':
      return { label: 'Chưa ký được', tone: 'neutral' }
    case 'AWAITING_CUSTOMER_SIGNATURE':
      return { label: 'Chờ khách ký', tone: 'info' }
    case 'AWAITING_COMPANY_SIGNATURE':
      return { label: 'Chờ công ty ký', tone: 'warn' }
    case 'SIGNED_IN_APP':
      return { label: 'Đã ký trên ứng dụng', tone: 'ok' }
    case 'SIGNED_ON_PAPER':
      return { label: 'Đã ký bản giấy', tone: 'ok' }
    default:
      return { label: state, tone: 'neutral' }
  }
}

const BLOCKERS: Record<string, string> = {
  LEGACY_CONTRACT_PAPER_FLOW_ONLY: 'Hợp đồng lập theo quy trình cũ, chỉ ký bản giấy.',
  MANAGER_TECHNICAL_APPROVAL_NOT_CURRENT: 'Quản lý chưa duyệt kỹ thuật bản hiện tại.',
  DEPOSIT_NOT_VERIFIED: 'Chưa xác nhận được khoản trả 30%.',
  COMPANY_IDENTITY_NOT_CONFIGURED: 'Hệ thống chưa có thông tin pháp lý của công ty.',
  SIGNED_ON_PAPER: 'Hợp đồng đã ký bản giấy.',
  PAPER_SIGNATURE_IN_PROGRESS: 'Đang ký bản giấy. Một hợp đồng chỉ ký theo một cách.',
  SIGNING_CONTENT_INTEGRITY: 'Nội dung đã khoá để ký không còn khớp. Báo quản trị hệ thống.',
}

export function blockerText(code: string) {
  return BLOCKERS[code] ?? (code.startsWith('CONTRACT_') ? 'Hợp đồng không ở bước ký.' : `Chưa đủ điều kiện (${code}).`)
}

export function finalDocumentMeta(status: string): Meta {
  switch (status) {
    case 'PENDING':
    case 'GENERATING':
      return { label: 'Đang tạo PDF', tone: 'info' }
    case 'GENERATED':
      return { label: 'Đã có PDF', tone: 'ok' }
    case 'FAILED':
      return { label: 'Chưa tạo được PDF', tone: 'danger' }
    default:
      return { label: status, tone: 'neutral' }
  }
}

export function readinessMeta(status: string | null, gated: boolean): Meta {
  if (!gated) return { label: 'Không cần duyệt (công trình cũ)', tone: 'neutral' }
  if (status === 'APPROVED') return { label: 'Đủ điều kiện thi công', tone: 'ok' }
  if (status === 'REJECTED') return { label: 'Chưa đạt', tone: 'danger' }
  return { label: 'Chờ quản lý duyệt', tone: 'warn' }
}

/**
 * Điều kiện hiện nút ký của công ty. Gói ký không cho biết người đang xem có được uỷ quyền hay không: người chưa được uỷ quyền vẫn
 * thấy nút và nhận lỗi của backend
 */
export function canCompanySign(
  p: Pick<SigningPackageView, 'state' | 'blockers' | 'documentHash' | 'approvedRevision' | 'pendingResetRequest'>,
  role: string | null | undefined,
) {
  return (
    (role === 'manager' || role === 'admin') &&
    p.state === 'AWAITING_COMPANY_SIGNATURE' &&
    p.blockers.length === 0 &&
    p.pendingResetRequest === null &&
    p.documentHash !== null &&
    p.approvedRevision !== null
  )
}

/**
 * Mới có chữ ký của khách, công ty chưa ký: khách rút được, công ty đề nghị ký lại được. Xét theo chữ ký còn hiệu lực chứ không theo
 * `state`, vì có điều kiện chặn (vd. đang chờ trả lời ký lại) thì `state` là NOT_READY
 */
export function signedByCustomerOnly(p: Pick<SigningPackageView, 'signatures'>) {
  const valid = p.signatures.filter((s) => s.status === 'VALID').map((s) => s.party)
  return valid.includes('CUSTOMER') && !valid.includes('COMPANY')
}

export const canRequestReset = (
  p: Pick<SigningPackageView, 'signatures' | 'pendingResetRequest'>,
  role: string | null | undefined,
) => (role === 'manager' || role === 'admin') && signedByCustomerOnly(p) && p.pendingResetRequest === null

/** Điều kiện còn chặn để hiện. Đã ký xong thì backend vẫn trả CONTRACT_SIGNED, không phải việc cần làm */
export const openBlockers = (p: Pick<SigningPackageView, 'state' | 'blockers'>) =>
  p.state.startsWith('SIGNED_') ? [] : p.blockers.filter((code) => code !== 'SIGNING_RESET_PENDING')

// ---- thông tin bổ sung của hợp đồng: cặp mục / nội dung, backend chỉ nhận tên mục là chữ không dấu, số, gạch dưới

export const SUPPLEMENT_LIMITS = { entries: 30, key: 50, value: 500 } as const

/** Ba mục backend nêu làm ví dụ; mục khác kỹ thuật viên tự đặt tên */
export const SUPPLEMENT_SUGGESTIONS: Record<string, string> = {
  identityDocument: 'Giấy tờ tuỳ thân',
  representative: 'Người đại diện',
  siteAccess: 'Lối vào công trình',
}

const FORBIDDEN = [
  'price',
  'unitprice',
  'amount',
  'total',
  'totalamount',
  'discount',
  'tax',
  'quantity',
  'warranty',
  'warrantymonths',
  'terms',
]

export type SupplementRow = { label: string; value: string }

/** Tên mục người dùng gõ thành khoá gửi đi: "Số CCCD" thành "So_CCCD" */
export function supplementKey(label: string) {
  const known = Object.entries(SUPPLEMENT_SUGGESTIONS).find(
    ([key, text]) => text.toLowerCase() === label.trim().toLowerCase() || key === label.trim(),
  )
  if (known) return known[0]
  return label
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^[^A-Za-z]+|_+$/g, '')
}

export const supplementLabel = (key: string) => SUPPLEMENT_SUGGESTIONS[key] ?? key.replace(/_/g, ' ')

export const supplementRows = (supplement: unknown): SupplementRow[] =>
  supplement && typeof supplement === 'object' && !Array.isArray(supplement)
    ? Object.entries(supplement).map(([key, value]) => ({ label: supplementLabel(key), value: String(value ?? '') }))
    : []

/** Lỗi theo chỉ số dòng. `known`: dữ liệu khách, công trình hợp đồng đã có, backend không cho ghi đè */
export function supplementErrors(rows: SupplementRow[], known: unknown): Record<number, string> {
  const errors: Record<number, string> = {}
  const taken = new Set(
    known && typeof known === 'object'
      ? Object.entries(known)
          .filter(([, v]) => v !== null)
          .map(([k]) => k.toLowerCase())
      : [],
  )
  const seen = new Set<string>()
  rows.forEach((row, i) => {
    const key = supplementKey(row.label)
    const compact = key.replace(/_/g, '').toLowerCase()
    if (!key) errors[i] = 'Ghi tên mục bằng chữ.'
    else if (key.length > SUPPLEMENT_LIMITS.key) errors[i] = `Tên mục tối đa ${SUPPLEMENT_LIMITS.key} ký tự.`
    else if (taken.has(key.toLowerCase())) errors[i] = 'Hợp đồng đã có thông tin này, không ghi đè được.'
    else if (FORBIDDEN.includes(compact)) errors[i] = 'Không bổ sung giá, số lượng hay điều khoản bảo hành ở đây.'
    else if (seen.has(key)) errors[i] = 'Mục này đã có ở dòng khác.'
    else if (!row.value.trim()) errors[i] = 'Ghi nội dung.'
    else if (row.value.trim().length > SUPPLEMENT_LIMITS.value)
      errors[i] = `Nội dung tối đa ${SUPPLEMENT_LIMITS.value} ký tự.`
    seen.add(key)
  })
  return errors
}

export const supplementBody = (rows: SupplementRow[]): Record<string, string> =>
  Object.fromEntries(rows.map((r) => [supplementKey(r.label), r.value.trim()]))

// Bốn mục checklist của quy trình mới; backend chỉ có tên tiếng Anh. Mục khác dùng tên có sẵn của trang công trình
const READINESS_ITEMS: Record<string, string> = {
  INSTALLATION_CONFIGURATION_VERIFIED: 'Cấu hình lắp đặt khớp hợp đồng và khảo sát đã duyệt',
  ELECTRICAL_SAFETY_READINESS: 'Đấu nối điện và an toàn đã sẵn sàng',
  EQUIPMENT_MATERIALS_AVAILABLE: 'Đủ thiết bị và vật tư',
  OUTSTANDING_CONDITIONS_RESOLVED: 'Đã xử lý các điều kiện kỹ thuật còn tồn',
}

export const readinessItemTitle = (item: { code: string; title: string }) => READINESS_ITEMS[item.code] ?? item.title
