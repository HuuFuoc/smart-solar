// Viết tay vì swagger của tag AdminKnowledgeDocuments chỉ khai "200 OK". Theo KnowledgeDocumentHandlers.cs của backend `main`
// (0ff75df)

/** Một phiên bản (một tệp) của tài liệu. `status`: VersionStatuses của backend */
export type KnowledgeVersionView = {
  versionId: string
  versionNumber: number
  fileId: string
  status: string
  pageCount: number | null
  chunkCount: number | null
  extractedCharacters: number | null
  embeddingModel: string | null
  failureReason: string | null
  createdAt: string
  ingestedAt: string | null
  publishedAt: string | null
  /** Cấu hình chatbot lúc nạp: phiên bản và kích thước đoạn cắt */
  indexedConfigVersion: number | null
  indexedChunkCharacters: number | null
  indexedChunkOverlap: number | null
  lastIngestStatus: string | null
  lastIngestError: string | null
  /** Lúc quản trị duyệt chia sẻ phiên bản này cho mọi vai trò; null là chưa duyệt */
  sharedScopeApprovedAt?: string | null
}

/** Một lượt nạp (INGEST) hoặc xoá vector (DELETE_VECTORS) chạy nền. `status`: PENDING | RUNNING | COMPLETED | FAILED | RETRY_WAITING */
export type IngestionJobView = {
  jobId: string
  versionId: string
  kind: string
  status: string
  attempts: number
  maxAttempts: number
  nextAttemptAt: string
  lastError: string | null
  createdAt: string
  completedAt: string | null
  configVersion: number | null
  chunkCharacters: number | null
  chunkOverlap: number | null
}

/**
 * Tài liệu của kho tri thức. Danh sách không kèm `versions`, `jobs` (null); chi tiết và mọi lệnh ghi trả đủ.
 * `status`: REGISTERED | PROCESSING | READY_FOR_REVIEW | PUBLISHED | UNPUBLISHED | FAILED | ARCHIVED
 */
export type KnowledgeDocumentView = {
  documentId: string
  title: string
  category: string
  tags: string[]
  status: string
  latestVersionId: string | null
  /** Phiên bản chatbot đang dùng; chỉ tài liệu PUBLISHED mới được đọc khi trả lời */
  publishedVersionId: string | null
  createdAt: string
  updatedAt: string
  revision: number
  versions: KnowledgeVersionView[] | null
  jobs: IngestionJobView[] | null
  /** Cách phân loại cũ, chỉ để tra lịch sử: không còn quyết định ai đọc được */
  audience: 'INTERNAL' | 'CUSTOMER' | (string & {})
  /** Cách phân loại cũ, chỉ để tra lịch sử */
  legacyAudienceTag: boolean
  /** Chatbot chỉ dùng tài liệu PUBLISHED có status APPROVED. Dữ liệu cũ có thể thiếu */
  sharedVisibility?: SharedVisibility | null
  /** Lịch sử duyệt chia sẻ, chỉ có ở chi tiết */
  publicationApprovals?: PublicationApproval[] | null
}

export type SharedVisibilityStatus = 'APPROVED' | 'PENDING_REVIEW' | 'NOT_PUBLISHED' | (string & {})

/** `scope` luôn là ALL_SIGNED_IN_ROLES: mọi tài khoản đã đăng nhập (5 vai trò) */
export type SharedVisibility = {
  scope: string
  status: SharedVisibilityStatus
  approvedAt: string | null
  approvedByUserId: string | null
}

/** `action`: APPROVED_ALL_SIGNED_IN_ROLES | MIGRATED_FROM_CUSTOMER_AUDIENCE */
export type PublicationApproval = {
  versionId: string
  action: string
  legacyAudience: string
  actorUserId: string | null
  note: string | null
  createdAt: string
}

/** GET /admin/knowledge-documents/shared-visibility-review: tài liệu công bố theo cách cũ, chatbot chưa dùng tới khi duyệt lại */
export type SharedVisibilityReviewItem = {
  documentId: string
  title: string
  category: string
  status: string
  legacyAudience: string
  publishedVersionId: string
  versionNumber: number
  chunkCount: number | null
  publishedAt: string | null
  revision: number
}

export type SharedVisibilityReview = {
  pendingCount: number
  pendingInternalCount: number
  pendingChunkCount: number
  /** Câu tiếng Anh cho người gọi API, không hiện trên giao diện */
  guidance: string
  items: SharedVisibilityReviewItem[]
}
