import type { SigningPackageView } from '@/types/res/contractSigningRes'

// Nhãn và luật hiển thị của chuẩn bị hợp đồng và ký trên ứng dụng (backend a36a92c, Business V4 20f05cf, 41c6517). Từ V4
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
  SURVEY_CONDITIONS_NOT_CONFIRMED: 'Kỹ thuật viên khảo sát chưa xác nhận điều kiện của biên bản đã đáp ứng.',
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

/** Mục gợi ý; mục khác kỹ thuật viên tự đặt tên. Khách hàng là cá nhân (B2C, backend 9b9a1c5): không gợi ý mục doanh nghiệp */
export const SUPPLEMENT_SUGGESTIONS: Record<string, string> = {
  identityDocument: 'Giấy tờ tuỳ thân',
  identityNumber: 'Số CCCD',
  siteAccess: 'Lối vào công trình',
}

/**
 * Mục doanh nghiệp phía khách backend từ chối (ContractTechnicalReviewHandlers.CorporateCustomerKeys, so không phân biệt hoa thường,
 * bỏ "_" và "-"): Smart Solar chỉ ký với khách hàng cá nhân
 */
const CORPORATE_KEYS = [
  'companyname',
  'businessname',
  'enterprisename',
  'taxcode',
  'taxnumber',
  'businessregistrationnumber',
  'representativename',
  'representativetitle',
  'representativeposition',
  'representativephone',
  'representativeemail',
]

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

// Nhãn thông tin bổ sung khi trình bày hợp đồng, cùng bảng với PDF (backend eaea35b, ContractPresentation.SupplementLabels): so khoá
// không phân biệt hoa thường, bỏ "_" và "-". 9b9a1c5 bỏ nhãn doanh nghiệp / người đại diện như backend. Khoá không có nhãn định sẵn ghi "Thông tin bổ sung khác", giá trị giữ nguyên như đã nhập
const PRESENTATION_SUPPLEMENT_LABELS: Record<string, string> = {
  customerName: 'Tên khách hàng',
  customerPhone: 'Số điện thoại khách hàng',
  customerEmail: 'Email khách hàng',
  propertyName: 'Tên công trình',
  province: 'Tỉnh/Thành phố',
  district: 'Quận/Huyện',
  ward: 'Phường/Xã',
  commune: 'Phường/Xã',
  streetLine: 'Số nhà, đường',
  address: 'Địa chỉ',
  authorizationDocument: 'Giấy ủy quyền',
  authorizationNumber: 'Số giấy ủy quyền',
  identityDocumentType: 'Loại giấy tờ tùy thân',
  identityDocumentNumber: 'Số giấy tờ tùy thân',
  identityNumber: 'Số giấy tờ tùy thân',
  identityIssuedAt: 'Ngày cấp giấy tờ tùy thân',
  identityIssuedDate: 'Ngày cấp giấy tờ tùy thân',
  identityIssuedBy: 'Nơi cấp giấy tờ tùy thân',
  idNumber: 'Số CCCD',
  citizenId: 'Số CCCD',
  citizenIdNumber: 'Số CCCD',
  passportNumber: 'Số hộ chiếu',
  dateOfBirth: 'Ngày sinh',
  birthDate: 'Ngày sinh',
  permanentAddress: 'Địa chỉ thường trú',
  contactName: 'Người liên hệ',
  contactPhone: 'Số điện thoại liên hệ',
  contactEmail: 'Email liên hệ',
  email: 'Email',
  phone: 'Số điện thoại',
  siteAccess: 'Lối vào công trình',
  siteAccessNotes: 'Ghi chú lối vào công trình',
  bankAccount: 'Số tài khoản ngân hàng',
  bankAccountNumber: 'Số tài khoản ngân hàng',
  bankAccountName: 'Chủ tài khoản ngân hàng',
  bankName: 'Ngân hàng',
  invoiceName: 'Tên xuất hóa đơn',
  invoiceAddress: 'Địa chỉ xuất hóa đơn',
  invoiceEmail: 'Email nhận hóa đơn',
  note: 'Ghi chú',
  notes: 'Ghi chú',
}

const normalizeSupplementKey = (key: string) => key.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()

const PRESENTATION_LABELS_BY_KEY = new Map(
  Object.entries(PRESENTATION_SUPPLEMENT_LABELS).map(([key, label]) => [normalizeSupplementKey(key), label]),
)

export const UNKNOWN_SUPPLEMENT_LABEL = 'Thông tin bổ sung khác'

/** Nhãn một mục thông tin bổ sung trên nội dung hợp đồng, giống PDF */
export const supplementPresentationLabel = (key: string) =>
  PRESENTATION_LABELS_BY_KEY.get(normalizeSupplementKey(key)) ?? UNKNOWN_SUPPLEMENT_LABEL

/** Thông tin bổ sung để trình bày (không dùng cho form sửa: form cần nhãn đảo lại được thành khoá) */
export const supplementPresentationRows = (supplement: unknown): SupplementRow[] =>
  supplement && typeof supplement === 'object' && !Array.isArray(supplement)
    ? Object.entries(supplement).map(([key, value]) => ({
        label: supplementPresentationLabel(key),
        value: String(value ?? ''),
      }))
    : []

// Phần các bên trên nội dung hợp đồng như PDF (backend 97b8329, ContractCustomerIdentity): ngoài họ tên lấy từ tài khoản, chỉ in số
// định danh cá nhân / CCCD lấy từ thông tin bổ sung (khoá chuẩn trước, rồi các khoá cũ). Mục bổ sung khác (người đại diện…) không in
export const IDENTITY_NUMBER_LABEL = 'Số định danh cá nhân/CCCD'
const IDENTITY_NUMBER_KEYS = ['identityNumber', 'identityDocumentNumber', 'idNumber', 'citizenId', 'citizenIdNumber']

export function contractIdentityNumber(supplement: unknown): string | null {
  if (!supplement || typeof supplement !== 'object' || Array.isArray(supplement)) return null
  const entries = Object.entries(supplement)
  for (const key of IDENTITY_NUMBER_KEYS) {
    const hit = entries.find(([k, v]) => k.toLowerCase() === key.toLowerCase() && typeof v === 'string' && v.trim())
    if (hit) return (hit[1] as string).trim()
  }
  return null
}

// Số định danh của khách (backend 17bde5f, ContractCustomerIdentity): khoá chuẩn `identityNumber`, đúng 12 chữ số, gửi dạng chuỗi
// để giữ số 0 đầu. Backend bắt buộc khi kỹ thuật viên hoàn tất hợp đồng 30/70 (CONTRACT_CUSTOMER_IDENTITY_VALIDATION_FAILED). Khoá cũ
// cùng nghĩa đọc như `identityNumber` và gửi lại dưới khoá này. Họ tên khách luôn lấy từ tài khoản, không bao giờ gửi
export const IDENTITY_KEY = 'identityNumber'
const NAME_KEYS = ['customername', 'customerfullname', 'fullname', 'name']

export const isIdentityKey = (key: string) =>
  IDENTITY_NUMBER_KEYS.some((k) => k.toLowerCase() === key.trim().toLowerCase())
const isNameKey = (key: string) => NAME_KEYS.includes(key.trim().toLowerCase())

/** Số định danh chuẩn: bỏ khoảng trắng, đúng 12 chữ số; null khi không hợp lệ */
export function normalizeIdentity(value: string | null | undefined): string | null {
  const digits = (value ?? '').replace(/\s/g, '')
  return /^[0-9]{12}$/.test(digits) ? digits : null
}

/** Lỗi ô số định danh; `required` khi sắp hoàn tất để ký */
export function identityError(value: string, required = false): string | undefined {
  if (!value.trim()) return required ? `Nhập ${IDENTITY_NUMBER_LABEL} (12 chữ số) trước khi hoàn tất để ký.` : undefined
  return normalizeIdentity(value) ? undefined : `${IDENTITY_NUMBER_LABEL} gồm đúng 12 chữ số.`
}

/** Hợp đồng đã lưu số định danh hợp lệ chưa (điều kiện hoàn tất của backend) */
export const hasIdentityNumber = (supplement: unknown) => normalizeIdentity(contractIdentityNumber(supplement)) !== null

/** Câu lỗi khi backend từ chối hoàn tất vì thiếu định danh; không hiện số định danh */
export function identityFailureText(fields: Record<string, unknown>): string {
  const keys = Object.keys(fields).map((k) => k.toLowerCase())
  const parts: string[] = []
  if (keys.includes(IDENTITY_KEY.toLowerCase())) parts.push(`nhập ${IDENTITY_NUMBER_LABEL} gồm đúng 12 chữ số rồi lưu`)
  if (keys.includes('customername')) parts.push('khách cập nhật họ tên trong hồ sơ tài khoản')
  return `Chưa hoàn tất được: ${parts.length ? parts.join('; ') : `kiểm tra ${IDENTITY_NUMBER_LABEL} và họ tên khách`}. Sau đó bấm Hoàn tất lại.`
}

// Chức danh người ký của Smart Solar hiện cho người đọc (ContractPresentation.SignatoryTitle): chức danh tiếng Anh đã biết thì ghi
// tiếng Việt, chức danh khác ghi như đã nhập. Chỉ để hiển thị: chức danh lưu ở backend và vai trò không đổi
const SIGNATORY_TITLES: Record<string, string> = {
  'technical manager': 'Quản lý kỹ thuật',
  manager: 'Quản lý',
  director: 'Giám đốc',
  'general director': 'Tổng giám đốc',
  administrator: 'Quản trị viên',
}

export function signatoryTitleLabel(title: string | null | undefined): string | null {
  const key = title?.trim().split(/\s+/).join(' ')
  if (!key) return null
  return SIGNATORY_TITLES[key.toLowerCase()] ?? title!.trim()
}

// Hạn trả của một đợt khi nội dung không có `dueText` (nội dung chốt trước backend eaea35b, hoặc bản chưa khoá để ký)
export const PAYMENT_DUE_FALLBACK_SIGNED = 'Theo các điều khoản thanh toán trong phần điều khoản hợp đồng đã ký'
export const PAYMENT_DUE_FALLBACK_DRAFT = 'Theo các điều khoản thanh toán trong phần điều khoản hợp đồng'

const PAYMENT_KINDS: Record<string, string> = {
  DEPOSIT: 'Đặt cọc',
  BALANCE: 'Thanh toán phần còn lại',
}

/** Tên một đợt thanh toán: "Đợt 1: Đặt cọc"; loại lạ thì chỉ ghi số đợt */
export const paymentObligationLabel = (p: { sequence: number; kind: string }) =>
  PAYMENT_KINDS[p.kind] ? `Đợt ${p.sequence}: ${PAYMENT_KINDS[p.kind]}` : `Đợt ${p.sequence}`

/** Hạn trả hiện cho khách và nhân viên: câu backend soạn, không có thì câu dẫn về điều khoản */
export const paymentDueText = (p: { dueText?: string | null }, frozen: boolean) =>
  p.dueText?.trim() || (frozen ? PAYMENT_DUE_FALLBACK_SIGNED : PAYMENT_DUE_FALLBACK_DRAFT)

/** Các mục bổ sung ngoài số định danh (số định danh có ô riêng) và họ tên (lấy từ tài khoản) */
export const supplementRows = (supplement: unknown): SupplementRow[] =>
  supplement && typeof supplement === 'object' && !Array.isArray(supplement)
    ? Object.entries(supplement)
        .filter(([key]) => !isIdentityKey(key) && !isNameKey(key))
        .map(([key, value]) => ({ label: supplementLabel(key), value: String(value ?? '') }))
    : []

/** Số định danh đã lưu (khoá chuẩn trước, rồi khoá cũ), để điền sẵn ô riêng */
export const supplementIdentity = (supplement: unknown) => contractIdentityNumber(supplement) ?? ''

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
    else if (isIdentityKey(key)) errors[i] = `Ghi ${IDENTITY_NUMBER_LABEL} ở ô riêng phía trên.`
    else if (isNameKey(key)) errors[i] = 'Họ tên khách lấy từ tài khoản của khách, không ghi ở đây.'
    else if (key.length > SUPPLEMENT_LIMITS.key) errors[i] = `Tên mục tối đa ${SUPPLEMENT_LIMITS.key} ký tự.`
    else if (taken.has(key.toLowerCase())) errors[i] = 'Hợp đồng đã có thông tin này, không ghi đè được.'
    else if (FORBIDDEN.includes(compact)) errors[i] = 'Không bổ sung giá, số lượng hay điều khoản bảo hành ở đây.'
    else if (CORPORATE_KEYS.includes(compact.replace(/-/g, '')))
      errors[i] =
        'Smart Solar chỉ ký với khách hàng cá nhân: không bổ sung tên doanh nghiệp, mã số thuế hay người đại diện.'
    else if (seen.has(key)) errors[i] = 'Mục này đã có ở dòng khác.'
    else if (!row.value.trim()) errors[i] = 'Ghi nội dung.'
    else if (row.value.trim().length > SUPPLEMENT_LIMITS.value)
      errors[i] = `Nội dung tối đa ${SUPPLEMENT_LIMITS.value} ký tự.`
    seen.add(key)
  })
  return errors
}

/** Bảng gửi đi (thay cả bảng): số định danh hợp lệ dưới khoá `identityNumber` trước, rồi các mục khác */
export function supplementBody(rows: SupplementRow[], identity = ''): Record<string, string> {
  const id = normalizeIdentity(identity)
  return {
    ...(id ? { [IDENTITY_KEY]: id } : {}),
    ...Object.fromEntries(rows.map((r) => [supplementKey(r.label), r.value.trim()])),
  }
}

/** Lời cam kết ký hiển thị cho người ký, bỏ câu giải thích kỹ thuật về băm SHA-256 mà backend gửi kèm */
export const statementDisplayText = (text: string) => text.replace(/[^.]*SHA-256[^.]*\.\s*/g, '').trim()
