// Tên nhóm (routing.ts) -> khoá React Query thật, chỉ lấy từ key factory có sẵn. Thiếu nhóm nào thì TypeScript báo lỗi
// Cố ý không gồm: năng lượng (energy), ảnh / link tải (evidence), giờ trống (slots, availability), danh mục tĩnh

import { cashReceiptKeys } from '@/hooks/cashReceiptKeys'
import { paymentPlanKeys } from '@/hooks/paymentPlanKeys'
import { bookingKeys } from '@/hooks/useBooking'
import { contractKeys } from '@/hooks/useContracts'
import { contractSigningKeys } from '@/hooks/useContractSigning'
import { customerAfterSalesKeys } from '@/hooks/useCustomerAfterSales'
import { customerContractKeys } from '@/hooks/useCustomerContracts'
import { customerInstallationKeys } from '@/hooks/useCustomerInstallations'
import { customerServiceKeys } from '@/hooks/useCustomerServiceRequests'
import { dispatchKeys } from '@/hooks/useDispatch'
import { installationScheduleKeys } from '@/hooks/useInstallationSchedules'
import { managerAfterSalesKeys } from '@/hooks/useManagerAfterSales'
import { managerInstallationKeys } from '@/hooks/useManagerInstallations'
import { paymentDeskKeys } from '@/hooks/usePaymentDesk'
import { salesAfterSalesKeys } from '@/hooks/useSalesAfterSales'
import { surveyRequestKeys } from '@/hooks/useSurveyRequests'
import { technicianAfterSalesKeys } from '@/hooks/useTechnicianAfterSales'
import { technicianJobKeys } from '@/hooks/useTechnicianJobs'
import type { Key } from '@/services/realtime/batcher'
import type { Family } from '@/services/realtime/routing'

export const FAMILY_KEYS: Record<Family, readonly Key[]> = {
  'customer.notifications': [customerServiceKeys.notifications()],
  'customer.bookings': [bookingKeys.all],
  // mine(surveyRequestId): chỉ tải lại theo tiền tố, không lấy resourceId của gói tin làm mã yêu cầu khảo sát
  'customer.dispatch': [[...dispatchKeys.all, 'mine']],
  'customer.contracts': [customerContractKeys.all],
  'customer.paymentPlan': [paymentPlanKeys.all],
  'customer.installations': [
    customerInstallationKeys.list(),
    [...customerInstallationKeys.all, 'detail'],
    [...customerInstallationKeys.all, 'handover'],
  ],
  'customer.installationSchedules': [installationScheduleKeys.customer()],
  'customer.serviceRequests': [customerServiceKeys.requests()],
  'customer.subscriptions': [customerAfterSalesKeys.subscriptions(), [...customerAfterSalesKeys.all, 'panel-coverage']],
  'technician.jobs': [technicianJobKeys.all],
  // visits() gồm cả visit(visitId); mã yêu cầu dịch vụ không phải mã lượt hẹn
  'technician.visits': [technicianAfterSalesKeys.visits()],
  // Hợp đồng, hàng chờ ký xác nhận, gói ký, khoản trả (danh sách hợp đồng nằm dưới paymentPlanKeys)
  'staff.contracts': [contractSigningKeys.all, contractKeys.all, paymentPlanKeys.all],
  'staff.surveys': [
    surveyRequestKeys.pending(),
    surveyRequestKeys.my(),
    surveyRequestKeys.escalated(),
    [...surveyRequestKeys.all, 'detail'],
  ],
  'staff.dispatch': [
    [...dispatchKeys.all, 'queue'],
    [...dispatchKeys.all, 'detail'],
  ],
  // Chỉ danh sách lần thanh toán, không gồm sổ tiền chưa áp (kinh doanh 403); danh sách và chi tiết phiếu thu (chỉ đọc)
  'staff.payments': [
    [...paymentDeskKeys.all, 'list'],
    [...cashReceiptKeys.all, 'queue'],
    [...cashReceiptKeys.all, 'detail'],
  ],
  // Danh sách và chi tiết dự án thi công (điều kiện bắt đầu, lần kiểm tra an toàn); bỏ link tải ảnh, sản lượng
  'staff.installations': [
    [...managerInstallationKeys.all, 'projects'],
    [...managerInstallationKeys.all, 'detail'],
  ],
  'sales.afterSales': [
    salesAfterSalesKeys.openTasks(),
    salesAfterSalesKeys.myTasks(),
    [...salesAfterSalesKeys.all, 'request'],
  ],
  'manager.afterSales': [managerAfterSalesKeys.requests(), [...managerAfterSalesKeys.all, 'tasks']],
  'manager.bundledPackages': [managerAfterSalesKeys.bundledPackages()],
}
