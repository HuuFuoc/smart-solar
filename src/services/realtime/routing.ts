// Gói tin hub -> nhóm query cần tải lại, theo vai trò đang đăng nhập. Chỉ trả TÊN nhóm; queryFamilies.ts đổi tên sang khoá thật
// lấy từ các key factory có sẵn. resourceId không bao giờ được dùng làm mã hợp đồng / dự án / lượt hẹn: chỉ tải lại theo tiền tố,
// và React Query chỉ gọi lại query đang mở (refetchType 'active'). Backend chọn người nhận; FE không suy ra ai nhận gì

import type { RealtimeEnvelope } from './contract.ts'

export type RealtimeRole = 'customer' | 'technician' | 'sales' | 'manager' | 'admin'

export const FAMILIES = [
  'customer.notifications',
  'customer.bookings',
  'customer.dispatch',
  'customer.contracts',
  'customer.paymentPlan',
  'customer.installations',
  'customer.installationSchedules',
  'customer.serviceRequests',
  'customer.subscriptions',
  'technician.jobs',
  'technician.visits',
  'staff.contracts',
  'staff.surveys',
  'staff.dispatch',
  'staff.payments',
  'staff.installations',
  'sales.afterSales',
  'manager.afterSales',
  'manager.bundledPackages',
] as const

export type Family = (typeof FAMILIES)[number]

// MAINTENANCE_DUE đã bỏ cùng bảo trì định kỳ (backend a82c8bb); PACKAGE_EXPIRING và các thông báo gói khác vẫn còn
const SUBSCRIPTION_TYPES = /^PACKAGE_/
// Nghiệm thu xong thì tới hạn trả 70%: hợp đồng và khoản trả cũng đổi
const INSTALLATION_PAYMENT_TYPES = new Set(['INSTALLATION_ACCEPTANCE_REQUESTED', 'INSTALLATION_COMPLETED'])

function customerFamilies(e: RealtimeEnvelope): Family[] {
  if (e.source !== 'IN_APP') return []
  const out: Family[] = ['customer.notifications']
  // Đánh dấu đã đọc chỉ đổi danh sách thông báo (đồng bộ tab khác)
  if (e.eventType === 'NotificationRead') return out
  const type = e.notificationType
  // Mua thiết bị thay thế (9bff5a9) mở một yêu cầu khảo sát mới: lịch khảo sát cũng đổi
  if (type.startsWith('SURVEY_') || type === 'REPLACEMENT_PURCHASE_OPENED')
    out.push('customer.bookings', 'customer.dispatch')
  if (type.startsWith('CONTRACT_'))
    out.push('customer.contracts', 'customer.paymentPlan', 'customer.installations', 'customer.installationSchedules')
  if (type.startsWith('INSTALLATION_') || type === 'EQUIPMENT_SUBSTITUTION_RECORDED') {
    out.push('customer.installations', 'customer.installationSchedules')
    if (INSTALLATION_PAYMENT_TYPES.has(type)) out.push('customer.contracts', 'customer.paymentPlan')
  }
  // Thiết bị mang về xưởng: sẵn sàng trả, không sửa được, chờ xác nhận đã nhận lại
  if (
    e.resourceType === 'ServiceRequest' ||
    type.startsWith('EQUIPMENT_') ||
    type.startsWith('FREE_REPLACEMENT_') ||
    type === 'UNREPAIRED_RETURN_AUTHORIZED' ||
    type === 'REPLACEMENT_PURCHASE_OPENED'
  )
    out.push('customer.serviceRequests')
  if (e.resourceType === 'ServiceSubscription' || SUBSCRIPTION_TYPES.test(type)) out.push('customer.subscriptions')
  return out
}

// Business V4: hợp đồng chờ quản lý ký xác nhận, đã ký đủ, bị quản lý từ chối, ký lại. Chỉ là tín hiệu tải lại (gói tin không có nội
// dung): kỹ thuật viên, quản lý, quản trị tải lại hợp đồng, gói ký, khoản trả đang mở
const STAFF_CONTRACT_ROLES = new Set(['technician', 'manager', 'admin'])

function staffFamilies(role: Exclude<RealtimeRole, 'customer'>, e: RealtimeEnvelope): Family[] {
  // Nhân viên không có API danh sách / đã đọc thông báo: không có gì để đồng bộ khi đánh dấu đọc
  if (e.eventType !== 'NotificationCreated') return []
  if (e.source === 'IN_APP' && e.notificationType.startsWith('CONTRACT_') && STAFF_CONTRACT_ROLES.has(role))
    return ['staff.contracts']
  // Backend 41c6517: kỹ thuật viên báo công trình chưa an toàn, gửi quản trị và quản lý của dự án
  if (
    e.source === 'IN_APP' &&
    e.notificationType === 'SITE_SAFETY_ISSUE_REPORTED' &&
    (role === 'manager' || role === 'admin')
  )
    return ['staff.installations']
  if (role === 'technician') return e.source === 'IN_APP' ? ['technician.visits'] : ['technician.jobs']
  if (role === 'sales') return e.source === 'IN_APP' ? ['sales.afterSales'] : ['staff.surveys']
  // manager / admin
  if (e.source === 'SCHEDULING') return ['staff.surveys']
  if (e.source === 'DISPATCH') return ['staff.dispatch', 'staff.surveys']
  return e.notificationType === 'PACKAGE_RECONCILIATION' ? ['manager.bundledPackages'] : ['manager.afterSales']
}

/** Nhóm query cần tải lại cho một gói tin; trùng lặp được bỏ */
export function familiesFor(role: RealtimeRole, e: RealtimeEnvelope): Family[] {
  return [...new Set(role === 'customer' ? customerFamilies(e) : staffFamilies(role, e))]
}

// staff.payments chỉ có ở đây: thu tiền, phiếu thu không có gói tin nào (backend không ghi thông báo), polling cũ vẫn chạy
const RESYNC: Record<RealtimeRole, Family[]> = {
  customer: FAMILIES.filter((f) => f.startsWith('customer.')),
  technician: ['technician.jobs', 'technician.visits', 'staff.contracts'],
  sales: ['staff.surveys', 'sales.afterSales', 'staff.payments'],
  manager: [
    'staff.surveys',
    'staff.dispatch',
    'manager.afterSales',
    'manager.bundledPackages',
    'staff.payments',
    'staff.contracts',
    'staff.installations',
  ],
  admin: [
    'staff.surveys',
    'staff.dispatch',
    'manager.afterSales',
    'manager.bundledPackages',
    'staff.payments',
    'staff.contracts',
    'staff.installations',
  ],
}

/** Kết nối xong / nối lại: tải lại mọi nhóm của vai trò, vì gói tin lỡ trong lúc mất kết nối không được gửi lại */
export function resyncFamilies(role: RealtimeRole): Family[] {
  return RESYNC[role]
}
