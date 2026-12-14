import type { QuotationView } from '@/types/res/quotationsRes'
import type { ContractView, SignatureSubmissionView } from '@/types/res/customerContractsRes'
import type { WarrantyOptionView } from '@/types/res/salesAfterSalesRes'
import type { PaymentAttemptView } from '@/types/res/customerAfterSalesRes'
import type { OfficialDocumentRequest } from '@/types/req/salesContractsReq'
import type { CashConfirmationRequest } from '@/types/req/staffPaymentsReq'
import type { ContractPaymentView } from '@/types/res/staffPaymentsRes'

// Luật hợp đồng lắp đặt phía nhân viên, bám ContractHandlers của backend (CreateAsync, UpdateTermsAsync, IssueAsync,
// AttachOfficialDocumentAsync, PublishAsync, ReviewAsync, CreateAmendmentAsync) và PaymentService.ConfirmCashAsync. Lệnh ghi hợp
// đồng là của quản lý / quản trị. Thu tiền mặt hợp đồng trả 100% cũ (Business V4, backend 0b95388): chỉ quản trị ghi nhận; kinh
// doanh, quản lý chỉ đọc. Chỉ để bật / tắt nút và báo lỗi trước khi gửi; backend vẫn kiểm lại. Không import giá trị qua "@/" để
// chạy được bằng node --test

/**
 * Điều khoản hợp đồng không giới hạn ký tự (backend 9a1b0f6, cột PostgreSQL text, không bao giờ cắt). Ba lệnh nhận điều khoản
 * (POST /api/quotations/{id}/contracts, PUT /api/contracts/{id}, POST /api/contracts/{id}/amendments) chỉ nhận thân request tới
 * 1 MiB, quá thì máy chủ trả 413. Kiểm trước để báo rõ thay vì chờ 413; chừa 4 KB cho các trường khác của request
 */
export const CONTRACT_TERMS_BODY_MAX_BYTES = 1024 * 1024
const BODY_RESERVE_BYTES = 4 * 1024
/** Cột rejection_reason */
export const REJECTION_REASON_MAX = 2000

/** Người xem trang hợp đồng phía nhân viên */
/** Kỹ thuật viên đọc mọi hợp đồng (backend 7d27054); chỉ ghi được khoản trả và trang ký của hợp đồng 30/70 mình đã khảo sát */
export type ContractViewer = 'sales' | 'technician' | 'manager' | 'admin'

/** Soạn, phát hành, gắn PDF, gửi ký, duyệt bản ký, phụ lục, huỷ nháp: chỉ quản lý / quản trị */
export const canWriteContract = (viewer: ContractViewer) => viewer === 'manager' || viewer === 'admin'

/** Bàn thu tiền, phiếu thu, GET /contracts/{id}/payments: kinh doanh, quản lý, quản trị (kỹ thuật viên 403) */
export const canReadPaymentDesk = (viewer: ContractViewer) =>
  viewer === 'sales' || viewer === 'manager' || viewer === 'admin'

/** Xác nhận tiền mặt hợp đồng trả 100% cũ, tải ảnh phiếu thu: chỉ quản trị (Business V4; kinh doanh, quản lý bị 403) */
export const canWriteCash = (viewer: ContractViewer) => viewer === 'admin'

export const canSeePayments = canReadPaymentDesk

/** Bản bị phụ lục thay (SUPERSEDED) hoặc bản nháp đã huỷ (DISCARDED, backend từ 31/10) không còn ràng buộc */
export const isLiveContract = (c: Pick<ContractView, 'status'>) => c.status !== 'SUPERSEDED' && c.status !== 'DISCARDED'

export const byVersionDesc = (a: ContractView, b: ContractView) => b.version - a.version

/** Bản đang làm việc của một yêu cầu: phiên bản còn hiệu lực mới nhất (phụ lục nháp nếu đang soạn) */
export function currentContract(list: ContractView[]): ContractView | null {
  return [...list].sort(byVersionDesc).find(isLiveContract) ?? null
}

/** Bản đang ràng buộc khách khi đang soạn phụ lục: bản đã phát hành mới nhất còn hiệu lực */
export function bindingContract(list: ContractView[]): ContractView | null {
  return [...list].sort(byVersionDesc).find((c) => isLiveContract(c) && c.status !== 'DRAFT') ?? null
}

/** Báo giá khách đã đồng ý của yêu cầu (mỗi yêu cầu nhiều nhất một bản) */
export function acceptedQuotation(quotations: QuotationView[]): QuotationView | null {
  return quotations.find((q) => q.status === 'ACCEPTED') ?? null
}

/**
 * Lập hợp đồng tay từ báo giá (đường khôi phục): báo giá ACCEPTED và chưa có phiên bản nào khác SUPERSEDED từ báo giá đó
 * (backend: CONTRACT_QUOTATION_NOT_ACCEPTED, CONTRACT_ALREADY_EXISTS; từ 31/10 bản nháp đã huỷ cũng chặn). Từ backend 462733c còn
 * cần thanh toán đã xác minh (409 CONTRACT_PAYMENT_REQUIRED); bình thường chính thanh toán đó đã tự lập hợp đồng. Báo giá có gói
 * dịch vụ đi kèm không bao giờ lập tay được (CONTRACT_PAYMENT_PLAN_NOT_APPLICABLE)
 */
export function canCreateContract(quotation: QuotationView | null, contracts: ContractView[]) {
  if (!quotation || quotation.status !== 'ACCEPTED') return false
  // Báo giá có gói đi kèm chỉ thành hợp đồng qua thoả thuận 30/70 tại công trình (backend 763cb0b từ chối đường lập tay)
  if (Array.isArray(quotation.servicePackages) && quotation.servicePackages.length > 0) return false
  return !contracts.some((c) => c.quotationId === quotation.quotationId && c.status !== 'SUPERSEDED')
}

export const canEditDraft = (c: Pick<ContractView, 'status'>) => c.status === 'DRAFT'

/** Chỉ huỷ được bản nháp đầu tiên của báo giá, không phải phụ lục nháp (backend: CONTRACT_NOT_DISCARDABLE) */
export const canDiscard = (c: Pick<ContractView, 'status' | 'previousContractId'>) =>
  c.status === 'DRAFT' && c.previousContractId === null

/** Lý do chưa phát hành được bản nháp (backend: CONTRACT_TERMS_REQUIRED, CONTRACT_WARRANTY_REQUIRED) */
export function issueBlockers(c: Pick<ContractView, 'status' | 'warrantyMonths' | 'terms'>): string[] {
  if (c.status !== 'DRAFT') return []
  const blockers: string[] = []
  if (!c.terms?.trim()) blockers.push('Chưa ghi điều khoản hợp đồng.')
  if (c.warrantyMonths == null) blockers.push('Chưa chọn thời hạn bảo hành lắp đặt.')
  return blockers
}

/** PDF chính thức gắn sau khi phát hành và trước khi gửi khách; gắn lại được (thay tệp) tới lúc gửi */
export const canAttachOfficialDocument = (c: Pick<ContractView, 'status' | 'canonicalHash'>) =>
  c.status === 'ISSUED' && Boolean(c.canonicalHash)

/** Gửi khách ký: đã phát hành và đã gắn PDF chính thức (backend: CONTRACT_DOCUMENT_MISSING) */
export const canPublish = (c: Pick<ContractView, 'status' | 'officialDocument'>) =>
  c.status === 'ISSUED' && c.officialDocument != null

/** Lần gửi bản ký đang chờ duyệt (mỗi lúc nhiều nhất một) */
export function pendingSubmission(c: Pick<ContractView, 'submissions'>): SignatureSubmissionView | null {
  return c.submissions?.find((s) => s.outcome === 'PENDING') ?? null
}

/** Quản lý / quản trị duyệt bản ký; kinh doanh chỉ xem */
export const canReview = (c: Pick<ContractView, 'status' | 'submissions'>, viewer: ContractViewer) =>
  canWriteContract(viewer) && c.status === 'UNDER_REVIEW' && pendingSubmission(c) !== null

/** Bản ký khách gửi có đúng là bản in từ PDF chính thức hiện tại không (so SHA-256 do backend tính) */
export function submissionMatchesOfficial(
  submission: Pick<SignatureSubmissionView, 'officialDocumentSha256'>,
  c: Pick<ContractView, 'officialDocument'>,
) {
  const official = c.officialDocument?.sha256
  return Boolean(official) && submission.officialDocumentSha256.toLowerCase() === official!.toLowerCase()
}

/**
 * Lập phụ lục: bản đã phát hành, chưa thanh toán, chưa bị thay, và chưa có bản nháp nào khác của cùng báo giá
 * (backend: CONTRACT_INVALID_STATE, CONTRACT_ALREADY_EXISTS). `versions`: mọi phiên bản của yêu cầu
 */
export function canAmend(c: ContractView, versions: ContractView[]) {
  if (['DRAFT', 'PAID', 'SUPERSEDED', 'DISCARDED'].includes(c.status)) return false
  return !versions.some((v) => v.quotationId === c.quotationId && v.status === 'DRAFT')
}

/** Lý do vì sao không lập được phụ lục, để ghi cạnh chỗ đáng lẽ có nút */
export function amendBlocker(c: ContractView, versions: ContractView[]): string | null {
  if (c.status === 'PAID') return 'Hợp đồng đã thanh toán nên không sửa được nữa.'
  if (c.status === 'SUPERSEDED') return 'Phiên bản này đã bị phụ lục thay.'
  if (c.status === 'DRAFT' || c.status === 'DISCARDED') return null
  const draft = versions.find((v) => v.quotationId === c.quotationId && v.status === 'DRAFT')
  return draft ? `Đang có phụ lục nháp (phiên bản ${draft.version}); phát hành bản đó trước.` : null
}

/** Ô điều khoản: không giới hạn ký tự, chỉ chặn khi thân request vượt giới hạn 1 MiB của máy chủ (đếm byte UTF-8 sau khi mã JSON) */
export function termsError(text: string) {
  const bytes = new TextEncoder().encode(JSON.stringify(text.trim())).length
  return bytes > CONTRACT_TERMS_BODY_MAX_BYTES - BODY_RESERVE_BYTES
    ? 'Điều khoản quá lớn để gửi (vượt giới hạn 1 MB của máy chủ). Rút gọn rồi lưu lại.'
    : null
}

/** Lý do từ chối bản ký (backend: CONTRACT_REJECTION_REASON_REQUIRED) */
export function rejectionReasonError(text: string) {
  if (!text.trim()) return 'Ghi lý do để khách biết cần ký lại thế nào.'
  if (text.trim().length > REJECTION_REASON_MAX) return `Lý do tối đa ${REJECTION_REASON_MAX} ký tự.`
  return null
}

/** Thời hạn bảo hành lắp đặt đang bật, ít tháng trước */
export function activeWarrantyOptions(options: WarrantyOptionView[]) {
  return options.filter((o) => o.isActive && o.kind === 'INSTALLATION').sort((a, b) => a.months - b.months)
}

export function defaultWarrantyOption(options: WarrantyOptionView[]) {
  return activeWarrantyOptions(options).find((o) => o.isDefault) ?? null
}

/**
 * Thời hạn gửi lên: chọn "mặc định" thì gửi null để backend tự lấy (lập mới: tuỳ chọn mặc định; phụ lục và sửa nháp: giữ
 * thời hạn đang có). Số đã chọn phải là tuỳ chọn đang bật (backend: CONTRACT_WARRANTY_VALIDATION_FAILED)
 */
export function warrantyMonthsToSend(choice: string, options: WarrantyOptionView[]): number | null | 'invalid' {
  if (choice === '') return null
  const months = Number(choice)
  return activeWarrantyOptions(options).some((o) => o.months === months) ? months : 'invalid'
}

/** Body gắn PDF chính thức: revision và canonicalHash của đúng phiên bản đang xem lúc mở hộp thoại, không tự tính */
export function officialDocumentBody(
  c: Pick<ContractView, 'revision' | 'canonicalHash'>,
  fileId: string,
): OfficialDocumentRequest | null {
  if (!c.canonicalHash) return null
  return { revision: c.revision, fileId, canonicalHash: c.canonicalHash }
}

/** "a1b2c3d4 e5f6…": phần đầu của mã nội dung để đối chiếu bằng mắt */
export function shortHash(hash: string | null | undefined, groups = 3) {
  if (!hash) return '—'
  const parts = hash.toLowerCase().match(/.{1,4}/g) ?? []
  return parts.length > groups ? `${parts.slice(0, groups).join(' ')}…` : parts.join(' ')
}

/** Lần thanh toán cần người xử lý tay: số tiền không khớp, hoặc trả lần hai cho hợp đồng đã thanh toán */
export function paymentsNeedingAttention(attempts: PaymentAttemptView[]) {
  return attempts.filter((a) => a.status === 'REVIEW_REQUIRED' || a.status === 'REFUND_REQUIRED')
}

/** Hợp đồng chờ khách trả tiền: hỏi lại trạng thái thanh toán định kỳ */
export const isAwaitingPayment = (c: Pick<ContractView, 'status' | 'paymentCompleted'>) =>
  c.status === 'SIGNED' && !c.paymentCompleted

/**
 * Hợp đồng lập từ báo giá khách đã trả tiền với kỹ thuật viên (backend 462733c): trả trước, ký sau. Trạng thái hợp đồng đi DRAFT →
 * … → SIGNED rồi thành PAID ngay khi duyệt bản ký, không thu lại. Hợp đồng cũ không có `paymentAttemptId`
 */
export const isPrepaidContract = (c: Pick<ContractView, 'paymentCompleted' | 'paymentAttemptId'>) =>
  c.paymentCompleted === true && c.paymentAttemptId != null

/** Có thể đã có lần thanh toán để xem: hợp đồng cũ đã ký, hoặc hợp đồng đã trả trước */
export const hasPaymentStage = (
  c: Pick<ContractView, 'status' | 'signedAt' | 'paymentCompleted' | 'paymentAttemptId'>,
) =>
  isPrepaidContract(c) ||
  c.status === 'SIGNED' ||
  c.status === 'PAID' ||
  (c.status === 'SUPERSEDED' && c.signedAt != null)

/** Số phiếu thu tối đa 100 ký tự, ghi chú tối đa 500 (ConfirmCashAsync) */
export const CASH_RECEIPT_MAX = 100
export const CASH_NOTE_MAX = 500

/** Khách đã chọn tiền mặt và chưa có ai xác nhận: chỉ quản trị ghi nhận được (PaymentDeskRoles.CashWrite, Business V4) */
export function awaitingCashConfirmation(
  view: Pick<ContractPaymentView, 'paymentState' | 'current'> | null | undefined,
) {
  if (!view) return false
  if (view.paymentState) return view.paymentState === 'AWAITING_CASH_CONFIRMATION'
  return view.current?.method === 'CASH' && view.current.status === 'PENDING'
}

export const canConfirmCash = (
  view: Pick<ContractPaymentView, 'paymentState' | 'current'> | null | undefined,
  viewer: ContractViewer,
) => canWriteCash(viewer) && awaitingCashConfirmation(view)

export type CashForm = { amount: number | null; receiptReference: string; evidenceFileId: string | null; note: string }

/**
 * Lỗi của form xác nhận tiền mặt, theo luật backend: số tiền đúng bằng tổng hợp đồng (không ghi nhận trả thiếu / dư), số phiếu thu
 * bắt buộc, có tệp phiếu thu, ghi chú ngắn. `expected` là tổng hợp đồng
 */
export function cashConfirmErrors(form: CashForm, expected: number): Partial<Record<keyof CashForm, string>> {
  const errors: Partial<Record<keyof CashForm, string>> = {}
  if (form.amount === null || !Number.isInteger(form.amount) || form.amount <= 0)
    errors.amount = 'Ghi số tiền là số đồng nguyên.'
  else if (form.amount !== expected) errors.amount = 'Số tiền phải đúng bằng tổng cần thu.'
  const receipt = form.receiptReference.trim()
  if (!receipt) errors.receiptReference = 'Ghi số phiếu thu.'
  else if (receipt.length > CASH_RECEIPT_MAX) errors.receiptReference = `Số phiếu thu tối đa ${CASH_RECEIPT_MAX} ký tự.`
  if (!form.evidenceFileId) errors.evidenceFileId = 'Tải ảnh hoặc PDF phiếu thu.'
  if (form.note.trim().length > CASH_NOTE_MAX) errors.note = `Ghi chú tối đa ${CASH_NOTE_MAX} ký tự.`
  return errors
}

/** Body gửi lên khi form đã hợp lệ */
export const cashConfirmBody = (form: CashForm): CashConfirmationRequest => ({
  amount: form.amount,
  receiptReference: form.receiptReference.trim(),
  evidenceFileId: form.evidenceFileId,
  note: form.note.trim() || null,
})

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

/** Mở hợp đồng theo mã dán vào: lấy mã cuối cùng trong chuỗi (dán cả đường dẫn trang hợp đồng / yêu cầu cũng được) */
export function extractId(text: string) {
  const all = text.match(UUID)
  return all ? all[all.length - 1]!.toLowerCase() : null
}

/** Ghi chú của bản ký giấy: backend giữ tối đa 300 ký tự */
export const PAPER_NOTE_MAX = 300

/**
 * Nhân viên tải bản quét hợp đồng giấy khi hợp đồng đang chờ ký hoặc bản ký trước bị từ chối, và đã có PDF chính thức (bản ký
 * phải là của đúng PDF đó). Kinh doanh không phụ trách yêu cầu thì backend trả 404
 */
export const canUploadPaperScan = (c: Pick<ContractView, 'status' | 'officialDocument'>) =>
  (c.status === 'AWAITING_SIGNATURE' || c.status === 'SIGNATURE_REJECTED') && Boolean(c.officialDocument?.sha256)

/** Ngày ký ghi trên giấy: không bắt buộc, không sau hôm nay (giờ Việt Nam); ghi chú ≤ 300 */
export function paperScanErrors(signedOn: string, note: string, today: string) {
  const errors: { signedOn?: string; note?: string } = {}
  if (signedOn && signedOn > today) errors.signedOn = 'Ngày ký không được sau hôm nay.'
  if (note.trim().length > PAPER_NOTE_MAX) errors.note = `Tối đa ${PAPER_NOTE_MAX} ký tự.`
  return errors
}
