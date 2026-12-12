import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge } from '@/components/common/ui/badge'
import { ButtonLink } from '@/components/common/ui/button'
import { FilterChips } from '@/components/common/ui/chips'
import { PageHeader } from '@/components/common/ui/page-header'
import { ListPager } from '@/components/common/ui/pagination'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { EmptyState } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import {
  DEFAULT_REVIEW_FILTER,
  REVIEW_STATUSES,
  reviewFilterLabel,
  reviewStatusMeta,
} from '@/features/contract-review/reviewDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useTechnicalReviewQueue } from '@/hooks/useContractSigning'
import { ROUTES, withId } from '@/routes/paths'
import { formatMoney } from '@/utils/format'

// Hàng chờ ký xác nhận của quản lý (Business V4). Mặc định là hợp đồng khách đã ký, chờ quản lý ký xác nhận hoặc từ chối; ký ở trang
// chi tiết sau khi đọc nội dung khách đã ký, khảo sát, cấu hình và bảng bảo hành

const PAGE_SIZE = 20
const CHIPS = REVIEW_STATUSES.map((value) => ({ value, label: reviewFilterLabel(value) }))
type Status = (typeof REVIEW_STATUSES)[number]

export function ManageContractReviewsPage() {
  const [params, setParams] = useSearchParams()
  const requested = params.get('trang-thai')
  const status: Status = REVIEW_STATUSES.find((s) => s === requested) ?? DEFAULT_REVIEW_FILTER
  const [page, setPage] = useState(1)
  const query = useTechnicalReviewQueue({ status, page, pageSize: PAGE_SIZE })

  return (
    <>
      <PageHeader
        title="Ký xác nhận hợp đồng"
        description="Khách ký trước trên ứng dụng, bạn ký xác nhận sau. Khách chỉ trả 30% khi đủ hai chữ ký."
      />
      <FilterChips
        label="Bước ký"
        className="mb-4"
        chips={CHIPS}
        value={status}
        onChange={(next) => {
          setPage(1)
          setParams(next === DEFAULT_REVIEW_FILTER ? {} : { 'trang-thai': next }, { replace: true })
        }}
      />
      <QueryBoundary query={query}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState title="Không có hợp đồng nào ở bước này" />
          ) : (
            <>
              <Table stack aria-busy={query.isFetching || undefined}>
                <thead>
                  <tr>
                    <Th>Hợp đồng</Th>
                    <Th>Lần hoàn tất</Th>
                    <Th className="text-right">Giá trị</Th>
                    <Th>Trạng thái</Th>
                    <Th>
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => {
                    // Nhóm "chờ bạn ký" vẫn ghi PENDING_REVIEW: hiện đúng việc của quản lý thay vì "chờ ký" chung chung
                    const meta =
                      status === 'AWAITING_COUNTERSIGNATURE'
                        ? { tone: 'warn' as const, label: 'Khách đã ký, chờ bạn' }
                        : reviewStatusMeta(r.technicalReviewStatus)
                    const to = withId(ROUTES.manage.contractReview, r.contractId)
                    return (
                      <Tr key={r.contractId}>
                        <Td label="Hợp đồng">
                          <Link className="ui-link font-medium" to={to}>
                            {r.contractNumber}
                          </Link>
                        </Td>
                        <Td label="Lần hoàn tất" className="tnum">
                          {r.submittedAt ? `Lần ${r.round}, ${formatMoment(r.submittedAt)}` : 'Chưa hoàn tất'}
                        </Td>
                        <Td label="Giá trị" className="tnum text-fg lg:text-right">
                          {formatMoney(r.totalAmount, r.currency)}
                        </Td>
                        <Td label="Trạng thái">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </Td>
                        <Td className="lg:text-right">
                          <ButtonLink to={to} size="sm" variant="info" icon="visibility">
                            Xem<span className="sr-only"> {r.contractNumber}</span>
                          </ButtonLink>
                        </Td>
                      </Tr>
                    )
                  })}
                </tbody>
              </Table>
              <ListPager
                page={data.page}
                pages={data.totalPages}
                from={(data.page - 1) * data.pageSize + 1}
                to={(data.page - 1) * data.pageSize + data.items.length}
                total={data.totalItems}
                noun="hợp đồng"
                onChange={setPage}
              />
            </>
          )
        }
      </QueryBoundary>
    </>
  )
}
