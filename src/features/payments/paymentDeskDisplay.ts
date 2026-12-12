// Câu lý do của khoản tiền chưa áp: backend ghi câu tiếng Anh nên dịch theo mẫu, câu lạ ghi chung

const REASONS: [RegExp, string][] = [
  [/already paid/i, 'Khoản này đã được trả bằng lần khác (khách trả trùng)'],
  [/not in SIGNED state|not payable/i, 'Nhận tiền khi khoản chưa / không còn chờ thanh toán'],
  [/amount/i, 'Số tiền nhận không khớp số cần thu'],
  [/expired|deadline|after/i, 'Khách trả sau hạn thanh toán'],
]

export function unappliedReasonText(reason: string | null | undefined) {
  if (reason) for (const [pattern, text] of REASONS) if (pattern.test(reason)) return text
  return 'Tiền đã nhận nhưng không áp được vào khoản nào'
}

// ---------- Tiền mặt sau Business V4 (backend 0b95388) ----------

type CashAttemptRow = {
  attempt: { method: string; status: string; contractId: string | null }
  lines: { itemType: string }[]
}

/**
 * Quản trị còn xác nhận tiền mặt trên bàn thu tiền chỉ cho luồng trả 100% cũ: lần thanh toán của hợp đồng trả 100% (có
 * `contractId`) hoặc báo giá lắp đặt trả trước (mọi dòng INSTALLATION_QUOTATION). Khoản 30/70, báo giá hậu mãi, gói dịch vụ do kỹ
 * thuật viên được giao xác nhận khi nhận tiền; backend trả 409 PAYMENT_CASH_CONFIRMED_BY_TECHNICIAN. Kinh doanh, quản lý bị 403
 */
export function adminCashConfirmable(row: CashAttemptRow, viewer: string) {
  const a = row.attempt
  if (viewer !== 'admin' || a.method !== 'CASH' || a.status !== 'PENDING') return false
  if (a.contractId) return true
  return row.lines.length > 0 && row.lines.every((l) => l.itemType === 'INSTALLATION_QUOTATION')
}

/**
 * Ai đã xác nhận một lần trả tiền mặt đã trả. Kỹ thuật viên xác nhận không kèm ảnh (`evidenceFileId` null); nhân viên luôn kèm ảnh
 * phiếu thu. null khi chưa có người xác nhận
 */
export function cashConfirmerLabel(attempt: {
  method: string
  status: string
  confirmedByUserId?: string | null
  evidenceFileId?: string | null
}) {
  if (attempt.method !== 'CASH' || attempt.status !== 'PAID' || !attempt.confirmedByUserId) return null
  return attempt.evidenceFileId ? 'Nhân viên xác nhận có ảnh phiếu thu' : 'Kỹ thuật viên xác nhận đã nhận tiền'
}
