import type { Tone } from '@/components/common/ui/badge'

// Enum và giới hạn của hợp đồng lắp đặt phía nhân viên (Modules.CustomerContracts: ContractStatuses, SignatureOutcomes,
// ContractHandlers; Modules.Payments: PaymentStatuses). Hợp đồng phía khách đọc lại nhãn ở đây khi có màn của khách

/** Nhãn theo người xem: cùng một trạng thái, việc tiếp theo là của quản lý / quản trị hay của khách */
export const CONTRACT_STATUSES: Record<string, { staff: string; customer: string; tone: Tone }> = {
  DRAFT: { staff: 'Bản nháp', customer: 'Bản nháp', tone: 'neutral' },
  ISSUED: { staff: 'Đã phát hành, chưa gửi khách', customer: 'Đang chuẩn bị', tone: 'info' },
  AWAITING_SIGNATURE: { staff: 'Chờ khách ký', customer: 'Chờ bạn ký', tone: 'info' },
  UNDER_REVIEW: { staff: 'Chờ duyệt bản ký', customer: 'Đang kiểm tra bản ký', tone: 'info' },
  SIGNATURE_REJECTED: { staff: 'Bản ký bị từ chối', customer: 'Cần ký lại', tone: 'warn' },
  SIGNED: { staff: 'Đã ký, chờ thanh toán', customer: 'Chờ thanh toán', tone: 'info' },
  PAID: { staff: 'Đã thanh toán', customer: 'Đã thanh toán', tone: 'ok' },
  SUPERSEDED: { staff: 'Đã có phụ lục thay', customer: 'Đã có bản mới', tone: 'neutral' },
  /** Bản nháp đầu bị quản lý / quản trị huỷ */
  DISCARDED: { staff: 'Bản nháp đã huỷ', customer: 'Đã huỷ', tone: 'neutral' },
}

/** ContractEvent.EventType, cho lịch sử phía nhân viên */
export const CONTRACT_EVENT_TYPES: Record<string, string> = {
  CREATED: 'Lập hợp đồng',
  AUTO_DRAFTED: 'Tự lập khi khách đồng ý báo giá (cách cũ)',
  PAID_BEFORE_CONTRACT: 'Đã thanh toán báo giá trước khi lập hợp đồng',
  DISCARDED: 'Huỷ bản nháp',
  AMENDMENT_CREATED: 'Lập phụ lục',
  UPDATED: 'Sửa bản nháp',
  STATUS_CHANGED: 'Đổi trạng thái',
  OFFICIAL_DOCUMENT_ATTACHED: 'Gắn PDF chính thức',
  SUPERSEDED: 'Bị phụ lục thay',
}

/** SignatureOutcomes của một lần khách gửi bản ký */
export const SIGNATURE_OUTCOMES: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: 'Chờ duyệt', tone: 'info' },
  APPROVED: { label: 'Đã duyệt', tone: 'ok' },
  REJECTED: { label: 'Bị từ chối', tone: 'neutral' },
}

/** Quyết định duyệt bản ký (ContractReviewRequest.decision) */
export const CONTRACT_REVIEW_DECISIONS = {
  approve: 'APPROVE',
  reject: 'REJECT',
} as const

/**
 * PaymentStatuses của một lần thanh toán, nhãn cho nhân viên. PayOS: chỉ backend xác nhận đã nhận tiền (webhook có chữ ký hoặc
 * đối soát với PayOS). Tiền mặt: quản lý / quản trị ghi nhận kèm phiếu thu. REVIEW_REQUIRED (và REFUND_REQUIRED cũ) là tiền đã nhận, chưa áp dụng: chỉ đối soát
 */
export const STAFF_PAYMENT_ATTEMPT_STATUSES: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: 'Chờ khách trả tiền', tone: 'info' },
  PROCESSING: { label: 'PayOS đang xử lý', tone: 'info' },
  PAID: { label: 'Đã nhận tiền', tone: 'ok' },
  CANCELLED: { label: 'Link đã huỷ', tone: 'neutral' },
  EXPIRED: { label: 'Link hết hạn', tone: 'neutral' },
  FAILED: { label: 'Không tạo được link', tone: 'neutral' },
  // REFUND_REQUIRED chỉ còn ở dòng cũ: hiện giống REVIEW_REQUIRED, không hứa hoàn tiền
  REVIEW_REQUIRED: { label: 'Đã nhận, chưa áp dụng', tone: 'warn' },
  REFUND_REQUIRED: { label: 'Đã nhận, chưa áp dụng', tone: 'warn' },
}

/** Cách thanh toán của một lần thanh toán */
export const PAYMENT_METHODS: Record<string, string> = {
  ONLINE: 'PayOS',
  CASH: 'Tiền mặt',
}

/**
 * ContractPaymentStates: trạng thái thanh toán suy ra của hợp đồng. Khách chọn tiền mặt thì hợp đồng vẫn SIGNED; chỉ PAID là đã
 * nhận tiền. Nhãn theo người xem; đỏ cho nhân viên khi tiền mặt chờ xác nhận (việc của kinh doanh / quản trị)
 */
export const CONTRACT_PAYMENT_STATES: Record<string, { staff: string; customer: string; tone: Tone }> = {
  NOT_PAYABLE: { staff: 'Chưa tới bước thanh toán', customer: 'Chưa tới bước thanh toán', tone: 'neutral' },
  AWAITING_PAYMENT: { staff: 'Chờ khách chọn cách thanh toán', customer: 'Chờ bạn thanh toán', tone: 'info' },
  ONLINE_IN_PROGRESS: { staff: 'Khách đang trả qua PayOS', customer: 'Đang trả qua PayOS', tone: 'info' },
  AWAITING_CASH_CONFIRMATION: {
    staff: 'Khách chọn tiền mặt, chờ xác nhận',
    customer: 'Chờ Smart Solar xác nhận tiền mặt',
    tone: 'info',
  },
  PAID: { staff: 'Đã thanh toán', customer: 'Đã thanh toán', tone: 'ok' },
}

/** PaymentEvent.EventType (PaymentService) */
export const PAYMENT_EVENT_TYPES: Record<string, string> = {
  CREATED: 'Khách tạo lần thanh toán',
  CASH_SELECTED: 'Khách chọn trả tiền mặt',
  CASH_CONFIRMED: 'Xác nhận đã nhận tiền mặt',
  LINK_CREATED: 'Đã có link PayOS',
  LINK_FAILED: 'Không tạo được link PayOS',
  STATUS_CHANGED: 'Đổi trạng thái',
  PAID: 'Đã nhận tiền',
  AMOUNT_MISMATCH: 'Số tiền nhận được không khớp',
  DUPLICATE_PAYMENT: 'Khách trả lần hai',
  CONTRACT_STATE_MISMATCH: 'Nhận tiền khi hợp đồng không ở trạng thái đã ký',
}

/** PaymentSources của lịch sử thanh toán */
export const PAYMENT_EVENT_SOURCES: Record<string, string> = {
  WEBHOOK: 'PayOS báo về',
  RECONCILIATION: 'Đối soát với PayOS',
  CUSTOMER: 'Khách',
  TECHNICIAN: 'Kỹ thuật viên tại công trình',
  SYSTEM: 'Hệ thống',
  STAFF: 'Quản lý / quản trị',
}

// Nút Xem / Tải về PDF hợp đồng và bản ký (`…/official-document/url`, `…/submissions/{id}/url`). Chạy với backend chưa có
// các API này thì đặt VITE_CONTRACT_DOCUMENT_LINKS=false: nút ẩn, khách in hợp đồng từ trang (`?.` vì unit test chạy bằng
// node không có import.meta.env)
export const CONTRACT_DOCUMENT_LINKS = import.meta.env?.VITE_CONTRACT_DOCUMENT_LINKS !== 'false'

/** Giới hạn của backend (cột trong DB, Trim của ContractHandlers) */
export const CONTRACT_LIMITS = {
  // Điều khoản không còn giới hạn ký tự (backend 9a1b0f6: cột text, không cắt); chỉ thân request bị giới hạn 1 MiB (413)
  /** Lý do từ chối bản ký */
  rejectionReasonLength: 2000,
  /** Mỗi người 10 lệnh ghi / phút, 60 lệnh đọc / phút */
  writesPerMinute: 10,
  /** Xác nhận tiền mặt: số phiếu thu, ghi chú */
  receiptReferenceLength: 100,
  cashNoteLength: 500,
} as const
