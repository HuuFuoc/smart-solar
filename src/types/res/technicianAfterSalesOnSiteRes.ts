/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */
import type { PaymentAttemptView } from '@/types/res/customerPaymentsRes'

export type ServiceQuotationPaymentView = {
  /** Format: uuid */
  quotationId?: string
  /** Format: int32 */
  version?: number
  quotationStatus?: string | null
  /** Format: double */
  customerAmount?: number
  nothingToPay?: boolean
  current?: PaymentAttemptView
}
