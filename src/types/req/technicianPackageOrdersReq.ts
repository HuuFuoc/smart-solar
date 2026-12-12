/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */
import type { PurchaseTargetAssetRequest } from '@/types/req/customerAfterSalesReq'

export type TechnicianPackageOrderRequest = {
  /** Format: uuid */
  disasterPackageId?: string | null
  /** Format: uuid */
  warrantyExtensionPackageId?: string | null
  paymentMethod?: string | null
  /** Format: int32 */
  quantity?: number | null
  targetAssets?: PurchaseTargetAssetRequest[] | null
  /** Format: uuid */
  renewsSubscriptionId?: string | null
}
