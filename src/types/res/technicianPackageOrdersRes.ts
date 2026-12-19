/* Sinh tự động từ docs/api/swagger.json bằng `npm run gen:api`, KHÔNG sửa tay. */
import type { PaymentAttemptView } from '@/types/res/customerPaymentsRes'

export type ExcludedPanelView = {
  /** Format: uuid */
  assetId?: string
  serialNumber?: string | null
  /** Format: int32 */
  quantity?: number
  status?: string | null
  reason?: string | null
}

export type KindCapacityView = {
  kind?: string | null
  /** Format: int32 */
  activePanelUnits?: number
  /** Format: int32 */
  heldUnits?: number
  /** Format: int32 */
  availableUnits?: number
  blocker?: string | null
  renewableSubscriptionIds?: string[] | null
  /** Format: int32 */
  defaultQuantity?: number
  selectionRequired?: boolean
}

export type OffSiteDisclosure = {
  /** Format: uuid */
  assetId?: string
  productName?: string | null
  manufacturer?: string | null
  model?: string | null
  serialNumber?: string | null
  contractNumber?: string | null
  receiptNumber?: string | null
  /** Format: date-time */
  collectedAt?: string
  destinationType?: string | null
  destinationName?: string | null
  repairStatus?: string | null
  latestOutcome?: string | null
  /** Format: date-time */
  expectedReturnAt?: string | null
  resultUnknown?: boolean
  message?: string | null
}

export type PackageView = {
  /** Format: uuid */
  packageId?: string
  kind?: string | null
  name?: string | null
  description?: string | null
  /** Format: double */
  price?: number
  /** Format: int32 */
  durationMonths?: number
  visitMonths?: number[] | null
  coveredDisasterTypes?: string[] | null
  /** Format: double */
  coveragePercent?: number | null
  /** Format: double */
  perIncidentLimit?: number | null
  /** Format: double */
  termLimit?: number | null
  isActive?: boolean
  /** Format: int32 */
  revision?: number
  imageUrl?: string | null
  pricingUnit?: string | null
}

export type PanelAssetView = {
  /** Format: uuid */
  assetId?: string
  manufacturer?: string | null
  model?: string | null
  serialNumber?: string | null
  isLot?: boolean
  /** Format: int32 */
  quantity?: number
  positionCode?: string | null
  coverage?: PanelUnitsView[] | null
  offSite?: OffSiteDisclosure
}

export type PanelEligibilityView = {
  /** Format: uuid */
  contractId?: string
  /** Format: uuid */
  projectId?: string | null
  contractFullyPaid?: boolean
  handedOver?: boolean
  canPurchase?: boolean
  reason?: string | null
  panels?: PanelAssetView[] | null
  kinds?: KindCapacityView[] | null
  perPanelPackages?: PackageView[] | null
  /** Format: int32 */
  contractedPanelUnits?: number | null
  excludedPanels?: ExcludedPanelView[] | null
}

export type PanelUnitsView = {
  kind?: string | null
  /** Format: int32 */
  heldUnits?: number
  /** Format: int32 */
  availableUnits?: number
}

export type PurchaseView = {
  checkout?: PaymentAttemptView
  subscriptionIds?: string[] | null
}
