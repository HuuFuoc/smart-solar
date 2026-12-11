import { get, post, put } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'
import type { SignContractRequest, SigningResetAnswerRequest } from '@/types/req/customerContractSigningReq'
import type { ReadinessDecisionRequest, ReviewDecisionRequest } from '@/types/req/managerTechnicalReq'
import type {
  ContractTechnicalReviewView,
  FinalDocumentView,
  InstallationReadinessView,
  PreSurveyEstimateView,
  SigningPackageView,
  TechnicalReviewSummaryView,
} from '@/types/res/contractSigningRes'
import type { PagedResult } from '@/types/res/paymentPlanRes'
import type { ContractWarrantyScheduleView } from '@/types/res/warrantyRes'

// Duyệt kỹ thuật, ký trên ứng dụng và điều kiện thi công của hợp đồng 30/70. Link tệp ký sẵn xin đúng lúc bấm, không giữ lại

const {
  technicianContractReview: tech,
  managerContractReview: manager,
  contractWarrantySchedule: schedule,
  staffSigning,
  customerSigning,
  installationReadiness,
} = ENDPOINTS

type Disposition = 'inline' | 'attachment'
type FileLink = { url: string; contentType: string; fileName: string; expiresAt: string }
/** Khách đọc hợp đồng của mình; nhân viên đọc mọi hợp đồng */
export type SigningViewer = 'staff' | 'customer'

const signingOf = (viewer: SigningViewer) => (viewer === 'staff' ? staffSigning : customerSigning)

export const getPreSurveyEstimate = (appointmentId: string) =>
  get<PreSurveyEstimateView | null>(ENDPOINTS.technicianOnSiteSurvey.preSurveyEstimate(appointmentId))

// Kỹ thuật viên khảo sát
export const getTechnicianReview = (contractId: string) => get<ContractTechnicalReviewView>(tech.base(contractId))

export const saveSupplement = (contractId: string, expectedRevision: number, supplement: Record<string, string>) =>
  put<ContractTechnicalReviewView>(tech.supplement(contractId), { expectedRevision, supplement })

export const submitForReview = (contractId: string, expectedRevision: number) =>
  post<ContractTechnicalReviewView>(tech.submit(contractId), { expectedRevision })

// Quản lý
export const listTechnicalReviews = (params: { status?: string; page: number; pageSize: number }) =>
  get<PagedResult<TechnicalReviewSummaryView>>(manager.queue, { params })

export const getManagerReview = (contractId: string) => get<ContractTechnicalReviewView>(manager.base(contractId))

export const approveReview = (contractId: string, body: ReviewDecisionRequest) =>
  post<ContractTechnicalReviewView>(manager.approve(contractId), body)

export const returnReview = (contractId: string, body: ReviewDecisionRequest) =>
  post<ContractTechnicalReviewView>(manager.return(contractId), body)

export const getWarrantySchedule = (viewer: SigningViewer, contractId: string) =>
  get<ContractWarrantyScheduleView>(schedule[viewer](contractId))

// Ký
export const getSigningPackage = (viewer: SigningViewer, contractId: string) =>
  get<SigningPackageView>(signingOf(viewer).base(contractId))

export const signAsCompany = (contractId: string, body: SignContractRequest) =>
  post<SigningPackageView>(staffSigning.companySign(contractId), body)

export const requestReset = (contractId: string, reason: string) =>
  post<SigningPackageView>(staffSigning.resetRequest(contractId), { reason })

export const retryFinalDocument = (contractId: string) =>
  post<FinalDocumentView>(staffSigning.finalDocumentRetry(contractId))

export const withdrawSignature = (contractId: string, reason: string, signingSession: number) =>
  post<SigningPackageView>(customerSigning.withdraw(contractId), { reason, signingSession })

export const answerReset = (contractId: string, body: SigningResetAnswerRequest) =>
  post<SigningPackageView>(customerSigning.resetAnswer(contractId), body)

export const getFinalDocumentUrl = (viewer: SigningViewer, contractId: string, disposition: Disposition) =>
  get<FileLink>(signingOf(viewer).finalDocumentUrl(contractId), { params: { disposition } })

export const getSignatureUrl = (
  viewer: SigningViewer,
  contractId: string,
  signatureId: string,
  disposition: Disposition,
) => get<FileLink>(signingOf(viewer).signatureUrl(contractId, signatureId), { params: { disposition } })

// Điều kiện kỹ thuật trước khi thi công
export const getInstallationReadiness = (projectId: string) =>
  get<InstallationReadinessView>(installationReadiness.staff(projectId))

export const decideInstallationReadiness = (projectId: string, body: ReadinessDecisionRequest) =>
  post<InstallationReadinessView>(installationReadiness.decide(projectId), body)
