import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { KNOWLEDGE_CATEGORIES, KNOWLEDGE_DOCUMENT_STATUSES } from '@/common/knowledge'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { Select } from '@/components/common/ui/field'
import { FilterBar } from '@/components/common/ui/filter-bar'
import { PageHeader } from '@/components/common/ui/page-header'
import { PagedList } from '@/components/common/ui/pagination'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { EmptyState, ErrorState, Skeleton, UnavailableState } from '@/components/common/ui/states'
import { KnowledgeUploadDialog } from '@/features/knowledge/KnowledgeUploadDialog'
import {
  KNOWLEDGE_UNAVAILABLE,
  categoryLabel,
  documentStatusMeta,
  legacyAudienceLabel,
  shareStatusMeta,
} from '@/features/knowledge/knowledgeDisplay'
import { isPendingShareReview } from '@/features/knowledge/knowledgeRules'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useKnowledgeDocumentsQuery, useSharedVisibilityReviewQuery } from '@/hooks/useKnowledgeDocuments'
import { ROUTES, withId } from '@/routes/paths'
import { isFeatureUnavailable, pendingMigrationsOf, rateLimitedMessage } from '@/services/api/errors'

// Kho tri thức của chatbot: tài liệu (pdf, docx, txt, md) có nhiều phiên bản, chỉ phiên bản đã công bố được dùng để trả lời.
// Bộ lọc gửi thẳng lên backend và nằm trên địa chỉ. Tài liệu công bố theo cách phân loại cũ nằm riêng ở bảng chờ duyệt chia sẻ

export function AdminKnowledgeDocumentsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const filter = { status: params.get('trang-thai') ?? '', category: params.get('danh-muc') ?? '' }
  const query = useKnowledgeDocumentsQuery(filter)
  const [adding, setAdding] = useState(false)
  const unavailable = query.isError && isFeatureUnavailable(query.error)
  const filtering = Boolean(filter.status || filter.category)

  const set = (key: 'trang-thai' | 'danh-muc', value: string) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        if (value) p.set(key, value)
        else p.delete(key)
        return p
      },
      { replace: true },
    )

  return (
    <>
      <PageHeader
        title="Kho tri thức AI"
        actions={
          !unavailable && (
            <Button variant="primary" icon="add" onClick={() => setAdding(true)}>
              Thêm tài liệu
            </Button>
          )
        }
      />

      {!unavailable && <PendingShareReview />}

      {!unavailable && (
        <FilterBar>
          <label className="w-full sm:w-56">
            <span className="sr-only">Trạng thái</span>
            <Select
              active={filter.status !== ''}
              value={filter.status}
              onChange={(e) => set('trang-thai', e.target.value)}
            >
              <option value="">Mọi trạng thái</option>
              {Object.entries(KNOWLEDGE_DOCUMENT_STATUSES).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="w-full sm:w-56">
            <span className="sr-only">Danh mục</span>
            <Select
              active={filter.category !== ''}
              value={filter.category}
              onChange={(e) => set('danh-muc', e.target.value)}
            >
              <option value="">Mọi danh mục</option>
              {Object.entries(KNOWLEDGE_CATEGORIES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          {filtering && (
            <Button
              variant="ghost"
              bleed={false}
              icon="filter_alt_off"
              onClick={() => setParams({}, { replace: true })}
            >
              Xoá bộ lọc
            </Button>
          )}
        </FilterBar>
      )}

      <section aria-label="Danh sách tài liệu" aria-busy={query.isFetching}>
        {query.isPending ? (
          <div aria-label="Đang tải" className="space-y-4">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : unavailable ? (
          <UnavailableState
            title="Kho tri thức chưa sẵn sàng."
            message={KNOWLEDGE_UNAVAILABLE}
            pendingMigrations={pendingMigrationsOf(query.error)}
          />
        ) : query.isError ? (
          <ErrorState message={rateLimitedMessage(query.error)} onRetry={() => void query.refetch()} />
        ) : query.data.length === 0 ? (
          <EmptyState
            title={filtering ? 'Không có tài liệu nào khớp bộ lọc' : 'Chưa có tài liệu nào'}
            description={filtering ? undefined : 'Bấm "Thêm tài liệu" để tải tài liệu đầu tiên lên.'}
          />
        ) : (
          <PagedList key={`${filter.status}-${filter.category}`} items={query.data} noun="tài liệu">
            {(pageRows) => (
              <Table stack>
                <thead>
                  <tr>
                    <Th>Tài liệu</Th>
                    <Th>Danh mục</Th>
                    <Th>Trạng thái</Th>
                    <Th>Cập nhật</Th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((d) => {
                    const status = documentStatusMeta(d.status)
                    const pending = isPendingShareReview(d)
                    return (
                      <Tr key={d.documentId} className="relative cursor-pointer">
                        <Td label="Tài liệu">
                          <Link
                            to={withId(ROUTES.admin.knowledgeDocument, d.documentId)}
                            className="font-medium text-fg after:absolute after:inset-0 hover:text-accent-fg hover:underline"
                          >
                            {d.title}
                          </Link>
                          {d.tags.length > 0 && <p className="text-meta text-fg-3">{d.tags.join(', ')}</p>}
                        </Td>
                        <Td label="Danh mục">{categoryLabel(d.category)}</Td>
                        <Td label="Trạng thái">
                          <span className="inline-flex flex-wrap gap-2">
                            <Badge tone={status.tone}>{status.label}</Badge>
                            {pending && <Badge tone="danger">{shareStatusMeta('PENDING_REVIEW').label}</Badge>}
                          </span>
                        </Td>
                        <Td label="Cập nhật" className="tnum whitespace-nowrap text-fg-2">
                          {formatMoment(d.updatedAt)}
                        </Td>
                      </Tr>
                    )
                  })}
                </tbody>
              </Table>
            )}
          </PagedList>
        )}
      </section>

      <KnowledgeUploadDialog
        open={adding}
        document={null}
        onOpenChange={setAdding}
        onRegistered={(view) => navigate(withId(ROUTES.admin.knowledgeDocument, view.documentId))}
      />
    </>
  )
}

/** Tài liệu công bố theo cách phân loại cũ: trợ lý chưa dùng tới khi quản trị mở từng tài liệu để duyệt chia sẻ hoặc gỡ */
function PendingShareReview() {
  const review = useSharedVisibilityReviewQuery()
  if (review.isPending) return <Skeleton className="mb-4 h-14" />
  if (review.isError)
    return (
      <div className="mb-4">
        <ErrorState
          title="Không tải được danh sách chờ duyệt chia sẻ."
          message={rateLimitedMessage(review.error)}
          onRetry={() => void review.refetch()}
        />
      </div>
    )
  const r = review.data
  if (r.pendingCount === 0) return null
  return (
    <Panel className="mb-4">
      <PanelHeader title={`Chờ duyệt chia sẻ (${r.pendingCount})`} />
      <p className="mb-3 text-body text-danger">
        Trợ lý chưa dùng các tài liệu này. Mở từng tài liệu, đọc lại nội dung rồi Duyệt chia sẻ hoặc Gỡ công bố.
      </p>
      <Table stack>
        <thead>
          <tr>
            <Th>Tài liệu</Th>
            <Th>Phân loại cũ</Th>
            <Th className="text-right">Bản / đoạn</Th>
            <Th>Công bố</Th>
          </tr>
        </thead>
        <tbody>
          {r.items.map((i) => (
            <Tr key={i.documentId} className="relative cursor-pointer">
              <Td label="Tài liệu">
                <Link
                  to={withId(ROUTES.admin.knowledgeDocument, i.documentId)}
                  className="font-medium text-fg after:absolute after:inset-0 hover:text-accent-fg hover:underline"
                >
                  {i.title}
                </Link>
                <p className="text-meta text-fg-3">{categoryLabel(i.category)}</p>
              </Td>
              <Td label="Phân loại cũ" className="text-fg-2">
                {legacyAudienceLabel(i.legacyAudience)}
              </Td>
              <Td label="Bản / đoạn" className="tnum text-right">
                Bản {i.versionNumber} / {i.chunkCount ?? '—'}
              </Td>
              <Td label="Công bố" className="tnum whitespace-nowrap text-fg-2">
                {i.publishedAt ? formatMoment(i.publishedAt) : '—'}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}
