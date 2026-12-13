// Viết tay: các path của gói thanh toán 30/70 chưa có trong docs/api/swagger.json. Theo record C# của backend `main` 7d27054
// (SmartSolar.Api.Contracts.InstallationWorkflow.InstallationRequests)

/** InstallmentPaymentRequest */
export type InstallmentPaymentRequest = { method: 'ONLINE' | 'CASH' }

/** StartSignatureSetRequest: số trang 1–50, ngày ký YYYY-MM-DD, ghi chú ≤ 500 */
export type StartSignatureSetRequest = { expectedPageCount: number; signedOn?: string | null; note?: string | null }

/** SignedPageRequest: tệp SIGNED_CONTRACT_PAGE đã xác minh do chính người gọi tải lên */
export type SignedPageRequest = { fileId: string }

/** FinalizeSignatureSetRequest */
export type FinalizeSignatureSetRequest = { expectedRevision?: number | null }

/** CustomerAcceptanceRequest: lý do bắt buộc khi không nghiệm thu; ảnh / PDF ACCEPTANCE_EVIDENCE chỉ kèm khi không nghiệm thu */
export type CustomerAcceptanceRequest = {
  decision: 'ACCEPT' | 'REQUEST_REWORK' | 'REJECT'
  reason?: string | null
  evidenceFileIds?: string[] | null
  expectedRevision?: number | null
}

/** Bộ lọc của GET /api/contracts */
export type ContractDirectoryQuery = {
  page?: number
  pageSize?: number
  customerId?: string
  status?: string
  paymentPlan?: 'DEPOSIT_30_BALANCE_70' | 'LEGACY'
  surveyRequestId?: string
  propertySiteId?: string
  quotationId?: string
  projectId?: string
  search?: string
  overdue?: boolean
}
