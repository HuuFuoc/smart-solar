import type { SigningPackageView } from '@/types/res/contractSigningRes'

// Nhãn và luật hiển thị của chuẩn bị hợp đồng, ký trên ứng dụng, điều kiện thi công (backend a36a92c, Business V4 20f05cf). Từ V4
// không còn bước quản lý duyệt riêng: PENDING_REVIEW là "đã hoàn tất, mở cho hai bên ký", APPROVED là "quản lý đã ký xác nhận". Không
// import giá trị qua "@/" để chạy được bằng node --test

type Tone = 'neutral' | 'info' | 'ok' | 'warn' | 'danger'
type Meta = { label: string; tone: Tone }

/**
 * Bộ lọc hàng chờ của quản lý. AWAITING_COUNTERSIGNATURE (mặc định của backend) không phải trạng thái của hợp đồng mà là nhóm "khách
 * đã ký, chờ quản lý"; các dòng trong nhóm vẫn ghi PENDING_REVIEW
 */
export const REVIEW_STATUSES = ['AWAITING_COUNTERSIGNATURE', 'PENDING_REVIEW', 'RETURNED', 'DRAFT', 'APPROVED'] as const
export const DEFAULT_REVIEW_FILTER = 'AWAITING_COUNTERSIGNATURE'

const REVIEW_FILTER_LABELS: Record<(typeof REVIEW_STATUSES)[number], string> = {
  AWAITING_COUNTERSIGNATURE: 'Chờ bạn ký xác nhận',
  PENDING_REVIEW: 'Đã hoàn tất, đang chờ ký',
  RETURNED: 'Đã từ chối',
  DRAFT: 'Kỹ thuật viên đang soạn',
  APPROVED: 'Hai bên đã ký',
}

export const reviewFilterLabel = (status: (typeof REVIEW_STATUSES)[number]) => REVIEW_FILTER_LABELS[status]

export function reviewStatusMeta(status: string | null | undefined): Meta {
  switch (status) {
    case 'DRAFT':
      return { label: 'Kỹ thuật viên đang soạn', tone: 'warn' }
    case 'PENDING_REVIEW':
      return { label: 'Đã hoàn tất, chờ ký', tone: 'info' }
    case 'APPROVED':
      return { label: 'Hai bên đã ký', tone: 'ok' }
    case 'RETURNED':
      return { label: 'Quản lý đã từ chối', tone: 'danger' }
    case null:
    case undefined:
      return { label: 'Hợp đồng cũ, không qua bước này', tone: 'neutral' }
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
      return { label: 'Chờ quản lý ký xác nhận', tone: 'warn' }
    case 'SIGNED_IN_APP':
      return { label: 'Đã ký trên ứng dụng', tone: 'ok' }
    case 'SIGNED_ON_PAPER':
      return { label: 'Đã ký bản giấy', tone: 'ok' }
    default:
      return { label: state, tone: 'neutral' }
  }
}

// Business V4 bỏ DEPOSIT_NOT_VERIFIED và MANAGER_TECHNICAL_APPROVAL_NOT_CURRENT: ký trước, trả 30% sau, không còn duyệt riêng
const BLOCKERS: Record<string, string> = {
  CONTRACT_NOT_FINALIZED: 'Kỹ thuật viên chưa hoàn tất hợp đồng để ký.',
  SURVEY_NOT_FEASIBLE: 'Biên bản khảo sát chưa đủ đánh giá bắt buộc hoặc kết luận không lắp được.',
  WARRANTY_POLICY_MISSING: 'Có hạng mục chưa có chính sách bảo hành đang áp dụng.',
  SIGNING_RESET_PENDING: 'Đang chờ khách trả lời đề nghị ký lại.',
  LEGACY_CONTRACT_PAPER_FLOW_ONLY: 'Hợp đồng lập theo quy trình cũ, chỉ ký bản giấy.',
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
 * Điều kiện hiện nút ký xác nhận phía công ty: chỉ quản lý (Business V4, quản trị không ký), sau khi khách đã ký. Gói ký không cho biết
 * người đang xem có được uỷ quyền hay không: người chưa được uỷ quyền vẫn thấy nút và nhận 409 CONTRACT_SIGNATORY_NOT_AUTHORIZED
 */
export function canCompanySign(
  p: Pick<SigningPackageView, 'state' | 'blockers' | 'documentHash' | 'approvedRevision' | 'pendingResetRequest'>,
  role: string | null | undefined,
) {
  return (
    role === 'manager' &&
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

/** Khách ký được trên web: đúng bước chờ khách, không còn điều kiện chặn, đã có nội dung khoá để ký */
export const canCustomerSign = (
  p: Pick<SigningPackageView, 'state' | 'blockers' | 'documentHash' | 'approvedRevision' | 'signingContent'>,
) =>
  p.state === 'AWAITING_CUSTOMER_SIGNATURE' &&
  p.blockers.length === 0 &&
  Boolean(p.documentHash) &&
  p.approvedRevision !== null &&
  p.signingContent !== null

export const REJECT_REASON_MAX = 1000

export const canRequestReset = (
  p: Pick<SigningPackageView, 'signatures' | 'pendingResetRequest'>,
  role: string | null | undefined,
) => (role === 'manager' || role === 'admin') && signedByCustomerOnly(p) && p.pendingResetRequest === null

/** Điều kiện còn chặn để hiện. Đã ký xong thì backend vẫn trả CONTRACT_SIGNED, không phải việc cần làm */
export const openBlockers = (p: Pick<SigningPackageView, 'state' | 'blockers'>) =>
  p.state.startsWith('SIGNED_') ? [] : p.blockers.filter((code) => code !== 'SIGNING_RESET_PENDING')

const PAPER_BLOCKERS = ['LEGACY_CONTRACT_PAPER_FLOW_ONLY', 'SIGNED_ON_PAPER', 'PAPER_SIGNATURE_IN_PROGRESS']

/**
 * Hợp đồng ký trên ứng dụng (Business V4): trang hợp đồng hiện khối ký, PDF đủ chữ ký và nội dung đã khoá để ký thay cho các khối
 * hợp đồng giấy. Hợp đồng lập theo quy trình cũ, đã ký hoặc đang ký bản giấy thì giữ các khối cũ
 */
export const isInAppSigning = (p: Pick<SigningPackageView, 'state' | 'blockers'>) =>
  p.state !== 'SIGNED_ON_PAPER' && !p.blockers.some((code) => PAPER_BLOCKERS.includes(code))

export type InAppViewer = 'customer' | 'sales' | 'technician' | 'manager' | 'admin'

/** Câu tình trạng ký ở khối hợp đồng trên trang hợp đồng, theo người xem */
export function inAppContractNote(
  p: Pick<SigningPackageView, 'state' | 'blockers' | 'pendingResetRequest'>,
  viewer: InAppViewer,
): string {
  const customer = viewer === 'customer'
  if (p.pendingResetRequest)
    return customer
      ? 'Smart Solar đề nghị bạn ký lại. Mở trang ký để trả lời.'
      : 'Đang chờ khách trả lời đề nghị ký lại.'
  switch (p.state) {
    case 'AWAITING_CUSTOMER_SIGNATURE':
      return customer
        ? 'Đọc toàn bộ nội dung hợp đồng bên dưới rồi ký. Ký trên web hay ứng dụng điện thoại đều được.'
        : 'Chờ khách ký trên web hoặc ứng dụng điện thoại.'
    case 'AWAITING_COMPANY_SIGNATURE':
      if (customer) return 'Bạn đã ký. Chờ quản lý Smart Solar ký xác nhận, sau đó bạn trả khoản 30%.'
      return viewer === 'manager'
        ? 'Khách đã ký. Đọc hợp đồng rồi ký xác nhận hoặc từ chối.'
        : 'Khách đã ký, chờ quản lý ký xác nhận.'
    case 'SIGNED_IN_APP':
      return customer
        ? 'Hai bên đã ký. Bản PDF bên dưới là hợp đồng có hiệu lực.'
        : 'Hai bên đã ký trên ứng dụng. Bản PDF bên dưới là hợp đồng có hiệu lực.'
    default:
      return customer
        ? 'Smart Solar đang hoàn tất hợp đồng. Bạn ký được khi hợp đồng sẵn sàng.'
        : 'Hợp đồng chưa ký được.'
  }
}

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
