import type { ComponentType, ReactNode } from 'react'
import { Navigate, type RouteObject } from 'react-router'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { TechLayout } from '@/components/layout/TechLayout'
import { CustomerLayout } from '@/components/layout/customer-layout'
import { ManageLayout } from '@/components/layout/manage-layout'
import { OpsLayout } from '@/components/layout/ops-layout'
import { PageSkeleton } from '@/components/common/ui/states'
import type { UserRole } from '@/common/role'
import { page } from '@/routes/lazyPage'
import { ROUTES } from '@/routes/paths'
import { RequireRole } from '@/routes/RequireRole'

// Khách hàng
const CustomerDashboardPage = page(() => import('@/pages/customer/customer-dashboard-page'), 'CustomerDashboardPage')
const AssessmentPage = page(() => import('@/pages/customer/assessment-page'), 'AssessmentPage')
const CustomerRequestsPage = page(() => import('@/pages/customer/requests-page'), 'CustomerRequestsPage')
const CustomerRequestPage = page(() => import('@/pages/customer/request-page'), 'CustomerRequestPage')
const CustomerDirectBookingPage = page(
  () => import('@/pages/customer/direct-booking-page'),
  'CustomerDirectBookingPage',
)
const CustomerProjectsPage = page(() => import('@/pages/customer/projects-page'), 'CustomerProjectsPage')
const CustomerProjectPage = page(() => import('@/pages/customer/project-page'), 'CustomerProjectPage')
const CustomerContractsPage = page(() => import('@/pages/customer/contracts-page'), 'CustomerContractsPage')
const CustomerContractPage = page(() => import('@/pages/customer/contract-page'), 'CustomerContractPage')
const CustomerPackagesPage = page(() => import('@/pages/customer/packages-page'), 'CustomerPackagesPage')
const CustomerNotificationsPage = page(() => import('@/pages/customer/notifications-page'), 'CustomerNotificationsPage')
const CustomerAfterSalesPage = page(() => import('@/pages/customer/after-sales-page'), 'CustomerAfterSalesPage')
const CustomerAfterSalesRequestPage = page(
  () => import('@/pages/customer/after-sales-request-page'),
  'CustomerAfterSalesRequestPage',
)
const CustomerCatalogPage = page(() => import('@/pages/catalog-page'), 'CustomerCatalogPage')
const CustomerCatalogProductPage = page(() => import('@/pages/catalog-product-page'), 'CustomerCatalogProductPage')

// Kinh doanh
const OpsDashboardPage = page(() => import('@/pages/ops/dashboard-page'), 'OpsDashboardPage')
const ManageDashboardPage = page(() => import('@/pages/manage/dashboard-page'), 'ManageDashboardPage')
const TechDashboardPage = page(() => import('@/pages/tech/dashboard-page'), 'TechDashboardPage')
const OpsSurveysPage = page(() => import('@/pages/ops/surveys-page'), 'OpsSurveysPage')
const OpsMySurveysPage = page(() => import('@/pages/ops/my-surveys-page'), 'OpsMySurveysPage')
const OpsSurveyRequestPage = page(() => import('@/pages/ops/survey-request-page'), 'OpsSurveyRequestPage')
const OpsAfterSalesPage = page(() => import('@/pages/ops/after-sales-page'), 'OpsAfterSalesPage')
const OpsAfterSalesRequestPage = page(() => import('@/pages/ops/after-sales-request-page'), 'OpsAfterSalesRequestPage')
const OpsContractPage = page(() => import('@/pages/contract-page'), 'OpsContractPage')
const OpsContractsPage = page(() => import('@/pages/contracts-page'), 'OpsContractsPage')
const OpsCollectionsPage = page(() => import('@/pages/collections-page'), 'OpsCollectionsPage')
const OpsCollectionPage = page(() => import('@/pages/collection-page'), 'OpsCollectionPage')
const TechContractsPage = page(() => import('@/pages/contracts-page'), 'TechContractsPage')
const TechContractPage = page(() => import('@/pages/contract-page'), 'TechContractPage')
const ManageCollectionsPage = page(() => import('@/pages/collections-page'), 'ManageCollectionsPage')
const ManageCollectionPage = page(() => import('@/pages/collection-page'), 'ManageCollectionPage')
const AdminCollectionsPage = page(() => import('@/pages/collections-page'), 'AdminCollectionsPage')
const AdminCollectionPage = page(() => import('@/pages/collection-page'), 'AdminCollectionPage')
const OpsCatalogPage = page(() => import('@/pages/catalog-page'), 'OpsCatalogPage')
const OpsCatalogProductPage = page(() => import('@/pages/catalog-product-page'), 'OpsCatalogProductPage')

// Kỹ thuật viên
const TechJobsPage = page(() => import('@/pages/tech/jobs-page'), 'TechJobsPage')
const TechJobPage = page(() => import('@/pages/tech/job-page'), 'TechJobPage')
const TechOpenJobPage = page(() => import('@/pages/tech/open-job-page'), 'TechOpenJobPage')
const TechInstallationsPage = page(() => import('@/pages/tech/installations-page'), 'TechInstallationsPage')
const TechInstallationPage = page(() => import('@/pages/tech/installation-page'), 'TechInstallationPage')
const TechInstallationSchedulesPage = page(
  () => import('@/pages/tech/installation-schedules-page'),
  'TechInstallationSchedulesPage',
)
const TechAfterSalesPage = page(() => import('@/pages/tech/after-sales-page'), 'TechAfterSalesPage')
const TechAfterSalesVisitPage = page(() => import('@/pages/tech/after-sales-visit-page'), 'TechAfterSalesVisitPage')
const TechSchedulePage = page(() => import('@/pages/tech/schedule-page'), 'TechSchedulePage')
const TechCatalogPage = page(() => import('@/pages/catalog-page'), 'TechCatalogPage')
const TechCatalogProductPage = page(() => import('@/pages/catalog-product-page'), 'TechCatalogProductPage')

// Quản lý
const ManageTechniciansPage = page(() => import('@/pages/technicians-page'), 'ManageTechniciansPage')
const ManageTechnicianPage = page(() => import('@/pages/technician-page'), 'ManageTechnicianPage')
const ManageCatalogPage = page(() => import('@/pages/catalog-page'), 'ManageCatalogPage')
const ManageCatalogProductPage = page(() => import('@/pages/catalog-product-page'), 'ManageCatalogProductPage')
const ManageInstallationProjectsPage = page(
  () => import('@/pages/installation-projects-page'),
  'ManageInstallationProjectsPage',
)
const ManageInstallationProjectPage = page(
  () => import('@/pages/installation-project-page'),
  'ManageInstallationProjectPage',
)
const ManageContractPage = page(() => import('@/pages/contract-page'), 'ManageContractPage')
const ManageContractsPage = page(() => import('@/pages/contracts-page'), 'ManageContractsPage')
const OpsPaymentsPage = page(() => import('@/pages/payments-page'), 'OpsPaymentsPage')
const ManagePaymentsPage = page(() => import('@/pages/payments-page'), 'ManagePaymentsPage')
const AdminPaymentsPage = page(() => import('@/pages/payments-page'), 'AdminPaymentsPage')
const OpsCashReceiptsPage = page(() => import('@/pages/cash-receipts-page'), 'OpsCashReceiptsPage')
const ManageCashReceiptsPage = page(() => import('@/pages/cash-receipts-page'), 'ManageCashReceiptsPage')
const AdminCashReceiptsPage = page(() => import('@/pages/cash-receipts-page'), 'AdminCashReceiptsPage')
const OpsCashReceiptPage = page(() => import('@/pages/cash-receipt-page'), 'OpsCashReceiptPage')
const ManageCashReceiptPage = page(() => import('@/pages/cash-receipt-page'), 'ManageCashReceiptPage')
const AdminCashReceiptPage = page(() => import('@/pages/cash-receipt-page'), 'AdminCashReceiptPage')
const ManageInstallationSchedulesPage = page(
  () => import('@/pages/installation-schedules-page'),
  'ManageInstallationSchedulesPage',
)

// Điều phối khảo sát (quản lý và quản trị dùng chung trang)
const ManageDispatchRequestsPage = page(() => import('@/pages/dispatch-requests-page'), 'ManageDispatchRequestsPage')
const ManageDispatchRequestPage = page(() => import('@/pages/dispatch-request-page'), 'ManageDispatchRequestPage')
const AdminDispatchRequestsPage = page(() => import('@/pages/dispatch-requests-page'), 'AdminDispatchRequestsPage')
const AdminDispatchRequestPage = page(() => import('@/pages/dispatch-request-page'), 'AdminDispatchRequestPage')

// Quản trị
const ManageAfterSalesPage = page(() => import('@/pages/after-sales-requests-page'), 'ManageAfterSalesPage')
const ManageBundledPackagesPage = page(() => import('@/pages/bundled-packages-page'), 'ManageBundledPackagesPage')
const ManageSubscriptionsPage = page(() => import('@/pages/subscriptions-page'), 'ManageSubscriptionsPage')
const ManageAfterSalesRequestPage = page(
  () => import('@/pages/after-sales-request-page'),
  'ManageAfterSalesRequestPage',
)
const ManageSalesTasksPage = page(() => import('@/pages/sales-tasks-page'), 'ManageSalesTasksPage')

const AdminDashboardPage = page(() => import('@/pages/admin/AdminDashboardPage'), 'AdminDashboardPage')
const AdminUsersPage = page(() => import('@/pages/admin/users-page'), 'AdminUsersPage')
const AdminUserPage = page(() => import('@/pages/admin/user-page'), 'AdminUserPage')
const AdminTechniciansPage = page(() => import('@/pages/technicians-page'), 'AdminTechniciansPage')
const AdminTechnicianPage = page(() => import('@/pages/technician-page'), 'AdminTechnicianPage')
const AdminProductsPage = page(() => import('@/pages/admin/products-page'), 'AdminProductsPage')
const AdminProductPage = page(() => import('@/pages/admin/product-page'), 'AdminProductPage')
const AdminPackagesPage = page(() => import('@/pages/admin/packages-page'), 'AdminPackagesPage')
const AdminBundledPackagesPage = page(() => import('@/pages/bundled-packages-page'), 'AdminBundledPackagesPage')
const AdminSubscriptionsPage = page(() => import('@/pages/subscriptions-page'), 'AdminSubscriptionsPage')
const AdminInstallationProjectsPage = page(
  () => import('@/pages/installation-projects-page'),
  'AdminInstallationProjectsPage',
)
const AdminInstallationProjectPage = page(
  () => import('@/pages/installation-project-page'),
  'AdminInstallationProjectPage',
)
const AdminContractPage = page(() => import('@/pages/contract-page'), 'AdminContractPage')
const AdminContractsPage = page(() => import('@/pages/contracts-page'), 'AdminContractsPage')
const AdminInstallationSchedulesPage = page(
  () => import('@/pages/installation-schedules-page'),
  'AdminInstallationSchedulesPage',
)
const AdminAfterSalesPage = page(() => import('@/pages/after-sales-requests-page'), 'AdminAfterSalesPage')
const AdminAfterSalesRequestPage = page(() => import('@/pages/after-sales-request-page'), 'AdminAfterSalesRequestPage')
const AdminSettingsPage = page(() => import('@/pages/admin/settings-page'), 'AdminSettingsPage')
const AdminZonesPage = page(() => import('@/pages/admin/zones-page'), 'AdminZonesPage')
const AdminZonePage = page(() => import('@/pages/admin/zone-page'), 'AdminZonePage')
const AdminWarrantyOptionsPage = page(() => import('@/pages/admin/warranty-options-page'), 'AdminWarrantyOptionsPage')
const AdminSalesTasksPage = page(() => import('@/pages/sales-tasks-page'), 'AdminSalesTasksPage')
const AdminReportsPage = page(() => import('@/pages/admin/reports-page'), 'AdminReportsPage')
const AdminAiUsagePage = page(() => import('@/pages/admin/ai-usage-page'), 'AdminAiUsagePage')
const AdminIotDevicesPage = page(() => import('@/pages/admin/iot-devices-page'), 'AdminIotDevicesPage')
const AdminKnowledgeDocumentsPage = page(
  () => import('@/pages/admin/knowledge-documents-page'),
  'AdminKnowledgeDocumentsPage',
)
const AdminKnowledgeDocumentPage = page(
  () => import('@/pages/admin/knowledge-document-page'),
  'AdminKnowledgeDocumentPage',
)

// Duyệt kỹ thuật, ký trên ứng dụng, điều kiện thi công, bảo hành theo mã lỗi, hoàn tiền sửa không được
const AdminBusinessReadinessPage = page(() => import('@/pages/business-readiness-page'), 'AdminBusinessReadinessPage')
const ManageBusinessReadinessPage = page(() => import('@/pages/business-readiness-page'), 'ManageBusinessReadinessPage')
const AdminContractSignatoriesPage = page(
  () => import('@/pages/admin/contract-signatories-page'),
  'AdminContractSignatoriesPage',
)
const AdminDiagnosticFaultsPage = page(() => import('@/pages/diagnostic-faults-page'), 'AdminDiagnosticFaultsPage')
const ManageDiagnosticFaultsPage = page(() => import('@/pages/diagnostic-faults-page'), 'ManageDiagnosticFaultsPage')
const AdminWarrantyPoliciesPage = page(() => import('@/pages/warranty-policies-page'), 'AdminWarrantyPoliciesPage')
const ManageWarrantyPoliciesPage = page(() => import('@/pages/warranty-policies-page'), 'ManageWarrantyPoliciesPage')
const ManageContractReviewsPage = page(() => import('@/pages/contract-reviews-page'), 'ManageContractReviewsPage')
const ManageContractReviewPage = page(() => import('@/pages/contract-review-page'), 'ManageContractReviewPage')
const TechContractReviewPage = page(() => import('@/pages/contract-review-page'), 'TechContractReviewPage')
const OpsContractSigningPage = page(() => import('@/pages/contract-signing-page'), 'OpsContractSigningPage')
const TechContractSigningPage = page(() => import('@/pages/contract-signing-page'), 'TechContractSigningPage')
const ManageContractSigningPage = page(() => import('@/pages/contract-signing-page'), 'ManageContractSigningPage')
const AdminContractSigningPage = page(() => import('@/pages/contract-signing-page'), 'AdminContractSigningPage')
const CustomerContractSigningPage = page(
  () => import('@/pages/customer/contract-signing-page'),
  'CustomerContractSigningPage',
)
const ManageInstallationReadinessPage = page(
  () => import('@/pages/installation-readiness-page'),
  'ManageInstallationReadinessPage',
)
const AdminInstallationReadinessPage = page(
  () => import('@/pages/installation-readiness-page'),
  'AdminInstallationReadinessPage',
)
const OpsRefundsPage = page(() => import('@/pages/refunds-page'), 'OpsRefundsPage')
const AdminRefundsPage = page(() => import('@/pages/refunds-page'), 'AdminRefundsPage')

// Dùng chung mọi cổng: backend cho mọi người đăng nhập dùng chatbot

type PortalConfig = {
  role: UserRole
  path: string
  Layout: ComponentType<{ children?: ReactNode }>
  /** Trang mở khi vào đường gốc. Đường lạ trong portal (màn mock đã ẩn, link cũ, gõ sai) cũng về đây */
  start: string
  pages: RouteObject[]
}

// Layout được vẽ làm khung chờ trước RequireRole, nên query trong layout phải chờ có user đúng vai trò
function portal({ role, path, Layout, start, pages }: PortalConfig): RouteObject {
  return {
    path,
    element: (
      <RequireRole role={role}>
        <Layout />
      </RequireRole>
    ),
    hydrateFallbackElement: (
      <Layout>
        <PageSkeleton />
      </Layout>
    ),
    children: [
      { index: true, element: <Navigate to={start} replace /> },
      ...pages,
      { path: '*', element: <Navigate to={start} replace /> },
    ],
  }
}

const { customer, ops, tech, manage, admin } = ROUTES

// Chỉ màn có dữ liệu thật mới có route. Màn mock nối API xong thì thêm route ở đây và mục menu trong config/portals.ts
export const protectedRoutes: RouteObject[] = [
  portal({
    role: 'customer',
    path: customer.home,
    Layout: CustomerLayout,
    start: customer.dashboard,
    pages: [
      { path: customer.dashboard, lazy: CustomerDashboardPage },
      { path: customer.assessment, lazy: AssessmentPage },
      { path: customer.requests, lazy: CustomerRequestsPage },
      { path: customer.directBooking, lazy: CustomerDirectBookingPage },
      { path: customer.request, lazy: CustomerRequestPage },
      { path: customer.projects, lazy: CustomerProjectsPage },
      { path: customer.project, lazy: CustomerProjectPage },
      { path: customer.contracts, lazy: CustomerContractsPage },
      { path: customer.contract, lazy: CustomerContractPage },
      { path: customer.contractSigning, lazy: CustomerContractSigningPage },
      { path: customer.packages, lazy: CustomerPackagesPage },
      { path: customer.notifications, lazy: CustomerNotificationsPage },
      { path: customer.afterSales, lazy: CustomerAfterSalesPage },
      { path: customer.afterSalesRequest, lazy: CustomerAfterSalesRequestPage },
      { path: customer.products, lazy: CustomerCatalogPage },
      { path: customer.product, lazy: CustomerCatalogProductPage },
    ],
  }),

  portal({
    role: 'sales',
    path: ops.home,
    Layout: OpsLayout,
    start: ops.dashboard,
    pages: [
      { path: ops.dashboard, lazy: OpsDashboardPage },
      { path: ops.surveys, lazy: OpsSurveysPage },
      { path: ops.surveysMine, lazy: OpsMySurveysPage },
      { path: ops.survey, lazy: OpsSurveyRequestPage },
      { path: ops.contracts, lazy: OpsContractsPage },
      { path: ops.contract, lazy: OpsContractPage },
      { path: ops.contractSigning, lazy: OpsContractSigningPage },
      { path: ops.payments, lazy: OpsPaymentsPage },
      { path: ops.cashReceipts, lazy: OpsCashReceiptsPage },
      { path: ops.cashReceipt, lazy: OpsCashReceiptPage },
      { path: ops.collections, lazy: OpsCollectionsPage },
      { path: ops.collection, lazy: OpsCollectionPage },
      { path: ops.afterSales, lazy: OpsAfterSalesPage },
      { path: ops.afterSalesRequest, lazy: OpsAfterSalesRequestPage },
      { path: ops.refunds, lazy: OpsRefundsPage },
      { path: ops.products, lazy: OpsCatalogPage },
      { path: ops.product, lazy: OpsCatalogProductPage },
    ],
  }),

  portal({
    role: 'technician',
    path: tech.home,
    Layout: TechLayout,
    start: tech.dashboard,
    pages: [
      { path: tech.dashboard, lazy: TechDashboardPage },
      { path: tech.jobs, lazy: TechJobsPage },
      { path: tech.job, lazy: TechJobPage },
      { path: tech.openJob, lazy: TechOpenJobPage },
      { path: tech.installations, lazy: TechInstallationsPage },
      { path: tech.installation, lazy: TechInstallationPage },
      { path: tech.installationSchedules, lazy: TechInstallationSchedulesPage },
      { path: tech.contracts, lazy: TechContractsPage },
      { path: tech.contract, lazy: TechContractPage },
      { path: tech.contractSigning, lazy: TechContractSigningPage },
      { path: tech.contractReview, lazy: TechContractReviewPage },
      { path: tech.afterSales, lazy: TechAfterSalesPage },
      { path: tech.afterSalesVisit, lazy: TechAfterSalesVisitPage },
      { path: tech.schedule, lazy: TechSchedulePage },
      { path: tech.products, lazy: TechCatalogPage },
      { path: tech.product, lazy: TechCatalogProductPage },
    ],
  }),

  // Quản lý dùng chung trang kỹ thuật viên và trang thi công với quản trị
  portal({
    role: 'manager',
    path: manage.home,
    Layout: ManageLayout,
    start: manage.dashboard,
    pages: [
      { path: manage.dashboard, lazy: ManageDashboardPage },
      { path: manage.installations, lazy: ManageInstallationProjectsPage },
      { path: manage.installation, lazy: ManageInstallationProjectPage },
      { path: manage.installationReadiness, lazy: ManageInstallationReadinessPage },
      { path: manage.contracts, lazy: ManageContractsPage },
      { path: manage.contract, lazy: ManageContractPage },
      { path: manage.contractSigning, lazy: ManageContractSigningPage },
      { path: manage.contractReviews, lazy: ManageContractReviewsPage },
      { path: manage.contractReview, lazy: ManageContractReviewPage },
      { path: manage.installationSchedules, lazy: ManageInstallationSchedulesPage },
      { path: manage.payments, lazy: ManagePaymentsPage },
      { path: manage.cashReceipts, lazy: ManageCashReceiptsPage },
      { path: manage.cashReceipt, lazy: ManageCashReceiptPage },
      { path: manage.collections, lazy: ManageCollectionsPage },
      { path: manage.collection, lazy: ManageCollectionPage },
      { path: manage.afterSales, lazy: ManageAfterSalesPage },
      { path: manage.afterSalesRequest, lazy: ManageAfterSalesRequestPage },
      { path: manage.bundledPackages, lazy: ManageBundledPackagesPage },
      { path: manage.subscriptions, lazy: ManageSubscriptionsPage },
      { path: manage.salesTasks, lazy: ManageSalesTasksPage },
      { path: manage.businessReadiness, lazy: ManageBusinessReadinessPage },
      { path: manage.diagnosticFaults, lazy: ManageDiagnosticFaultsPage },
      { path: manage.warrantyPolicies, lazy: ManageWarrantyPoliciesPage },
      { path: manage.dispatch, lazy: ManageDispatchRequestsPage },
      { path: manage.dispatchRequest, lazy: ManageDispatchRequestPage },
      { path: manage.technicians, lazy: ManageTechniciansPage },
      { path: manage.technician, lazy: ManageTechnicianPage },
      { path: manage.products, lazy: ManageCatalogPage },
      { path: manage.product, lazy: ManageCatalogProductPage },
    ],
  }),

  portal({
    role: 'admin',
    path: admin.home,
    Layout: AdminLayout,
    start: admin.dashboard,
    pages: [
      { path: admin.dashboard, lazy: AdminDashboardPage },
      { path: admin.users, lazy: AdminUsersPage },
      { path: admin.user, lazy: AdminUserPage },
      { path: admin.technicians, lazy: AdminTechniciansPage },
      { path: admin.technician, lazy: AdminTechnicianPage },
      { path: admin.products, lazy: AdminProductsPage },
      { path: admin.product, lazy: AdminProductPage },
      { path: admin.installations, lazy: AdminInstallationProjectsPage },
      { path: admin.installation, lazy: AdminInstallationProjectPage },
      { path: admin.installationReadiness, lazy: AdminInstallationReadinessPage },
      { path: admin.contracts, lazy: AdminContractsPage },
      { path: admin.contract, lazy: AdminContractPage },
      { path: admin.contractSigning, lazy: AdminContractSigningPage },
      { path: admin.installationSchedules, lazy: AdminInstallationSchedulesPage },
      { path: admin.payments, lazy: AdminPaymentsPage },
      { path: admin.cashReceipts, lazy: AdminCashReceiptsPage },
      { path: admin.cashReceipt, lazy: AdminCashReceiptPage },
      { path: admin.collections, lazy: AdminCollectionsPage },
      { path: admin.collection, lazy: AdminCollectionPage },
      { path: admin.packages, lazy: AdminPackagesPage },
      { path: admin.bundledPackages, lazy: AdminBundledPackagesPage },
      { path: admin.subscriptions, lazy: AdminSubscriptionsPage },
      { path: admin.afterSales, lazy: AdminAfterSalesPage },
      { path: admin.dispatch, lazy: AdminDispatchRequestsPage },
      { path: admin.dispatchRequest, lazy: AdminDispatchRequestPage },
      { path: admin.afterSalesRequest, lazy: AdminAfterSalesRequestPage },
      { path: admin.refunds, lazy: AdminRefundsPage },
      { path: admin.settings, lazy: AdminSettingsPage },
      { path: admin.zones, lazy: AdminZonesPage },
      { path: admin.zone, lazy: AdminZonePage },
      { path: admin.warrantyOptions, lazy: AdminWarrantyOptionsPage },
      { path: admin.businessReadiness, lazy: AdminBusinessReadinessPage },
      { path: admin.contractSignatories, lazy: AdminContractSignatoriesPage },
      { path: admin.diagnosticFaults, lazy: AdminDiagnosticFaultsPage },
      { path: admin.warrantyPolicies, lazy: AdminWarrantyPoliciesPage },
      { path: admin.salesTasks, lazy: AdminSalesTasksPage },
      { path: admin.reports, lazy: AdminReportsPage },
      { path: admin.knowledgeBase, lazy: AdminKnowledgeDocumentsPage },
      { path: admin.knowledgeDocument, lazy: AdminKnowledgeDocumentPage },
      { path: admin.aiUsage, lazy: AdminAiUsagePage },
      { path: admin.iotDevices, lazy: AdminIotDevicesPage },
    ],
  }),

  // /field cũ chuyển về /tech
  { path: `${ROUTES.field.home}/*`, element: <Navigate to={tech.home} replace /> },
]
