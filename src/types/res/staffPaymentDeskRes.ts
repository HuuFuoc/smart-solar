/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */
import type { CashReceiptView } from '@/types/res/contractDirectoryRes'

export type PaymentLineView = {
  itemType?: string | null
  /** Format: double */
  amount?: number
  status?: string | null
  /** Format: uuid */
  contractId?: string | null
  /** Format: uuid */
  subscriptionId?: string | null
  /** Format: uuid */
  quotationId?: string | null
  /** Format: uuid */
  installationQuotationId?: string | null
  /** Format: uuid */
  contractInstallmentId?: string | null
}

export type StaffCashReceiptDetail = {
  current?: StaffCashReceiptView
  history?: CashReceiptView[] | null
  lines?: PaymentLineView[] | null
}

export type StaffCashReceiptView = {
  receipt?: CashReceiptView
  contractNumber?: string | null
  /** Format: int32 */
  installmentSequence?: number | null
  installmentKind?: string | null
  /** Format: uuid */
  customerUserId?: string
  customerName?: string | null
  collectedByName?: string | null
  paymentStatus?: string | null
  context?: string | null
  /** Format: uuid */
  serviceRequestId?: string | null
  serviceRequestNumber?: string | null
  serviceRequestKind?: string | null
  /** Format: uuid */
  serviceQuotationId?: string | null
  /** Format: int32 */
  quotationVersion?: number | null
}

export type StaffCashReceiptViewPagedResult = {
  items?: StaffCashReceiptView[] | null
  /** Format: int32 */
  page?: number
  /** Format: int32 */
  pageSize?: number
  /** Format: int32 */
  totalItems?: number
  /** Format: int32 */
  totalPages?: number
}
