import { ROUTES, withId } from '@/routes/paths'

// Đường dẫn phiếu thu theo cổng đang mở: kinh doanh, quản lý và quản trị dùng chung trang, khác tiền tố

export type ReceiptPortal = 'sales' | 'manager' | 'admin'

const PORTAL_ROUTES = {
  sales: { queue: ROUTES.ops.cashReceipts, detail: ROUTES.ops.cashReceipt, contract: ROUTES.ops.contract },
  manager: { queue: ROUTES.manage.cashReceipts, detail: ROUTES.manage.cashReceipt, contract: ROUTES.manage.contract },
  admin: { queue: ROUTES.admin.cashReceipts, detail: ROUTES.admin.cashReceipt, contract: ROUTES.admin.contract },
} as const

const under = (pathname: string, home: string) => pathname === home || pathname.startsWith(`${home}/`)

export const receiptPortalOf = (pathname: string): ReceiptPortal =>
  under(pathname, ROUTES.admin.home) ? 'admin' : under(pathname, ROUTES.ops.home) ? 'sales' : 'manager'

export const receiptQueuePath = (portal: ReceiptPortal) => PORTAL_ROUTES[portal].queue

export const receiptDetailPath = (portal: ReceiptPortal, receiptId: string) =>
  withId(PORTAL_ROUTES[portal].detail, receiptId)

export const receiptContractPath = (portal: ReceiptPortal, contractId: string) =>
  withId(PORTAL_ROUTES[portal].contract, contractId)
