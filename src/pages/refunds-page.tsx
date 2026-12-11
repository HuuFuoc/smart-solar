import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { FilterChips } from '@/components/common/ui/chips'
import { PageHeader } from '@/components/common/ui/page-header'
import { ListPager } from '@/components/common/ui/pagination'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { EmptyState } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { formatVnd } from '@/features/payment-plan/paymentPlanDisplay'
import { shortCode } from '@/features/pre-surveys/preSurveyDisplay'
import { SettleRefundDialog } from '@/features/refunds/SettleRefundDialog'
import { REFUND_STATUSES, canSettle, refundStatusMeta } from '@/features/refunds/refundRules'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useRefundsQuery } from '@/hooks/useStructuredAfterSales'
import { ROUTES, withId } from '@/routes/paths'
import type { RefundView } from '@/types/res/structuredAfterSalesRes'

// Khoản hoàn tiền sau bán (kinh doanh và quản trị). Backend lập khoản hoàn khi sửa không thành công; ở đây ghi nhận đã chuyển tiền

const PAGE_SIZE = 20
const CHIPS = REFUND_STATUSES.map((value) => ({ value, label: refundStatusMeta(value).label }))
type Status = (typeof REFUND_STATUSES)[number]

function RefundRow({ r, requestPattern }: { r: RefundView; requestPattern: string }) {
  const [open, setOpen] = useState(false)
  const meta = refundStatusMeta(r.status)
  return (
    <Tr>
      <Td label="Khoản hoàn">
        <span className="tnum font-medium text-fg">{shortCode(r.refundId)}</span>
        <p className="tnum text-meta text-fg-2">Lập {formatMoment(r.createdAt)}</p>
      </Td>
      <Td label="Yêu cầu">
        {r.requestId ? (
          <Link className="tnum ui-link" to={withId(requestPattern, r.requestId)}>
            {shortCode(r.requestId)}
          </Link>
        ) : (
          '—'
        )}
      </Td>
      <Td label="Khách đã trả" className="tnum lg:text-right">
        {formatVnd(r.paidAmount)}
      </Td>
      <Td label="Số tiền hoàn" className="tnum font-medium text-fg lg:text-right">
        {r.refundAmount === null ? 'Chưa xác định' : formatVnd(r.refundAmount)}
      </Td>
      <Td label="Trạng thái">
        <Badge tone={meta.tone}>{meta.label}</Badge>
        {r.refundedAt && (
          <p className="tnum mt-1 text-meta text-fg-2">
            {formatMoment(r.refundedAt)}
            {r.refundReference && `, ${r.refundReference}`}
          </p>
        )}
      </Td>
      <Td className="lg:text-right">
        {canSettle(r) && (
          <Button size="sm" variant="soft" icon="task_alt" onClick={() => setOpen(true)}>
            Ghi nhận đã hoàn<span className="sr-only"> {shortCode(r.refundId)}</span>
          </Button>
        )}
        {open && <SettleRefundDialog refund={r} onClose={() => setOpen(false)} />}
      </Td>
    </Tr>
  )
}

function RefundsPage({ requestPattern }: { requestPattern: string }) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('trang-thai')
  const status: Status = REFUND_STATUSES.find((s) => s === requested) ?? 'APPROVED'
  const [page, setPage] = useState(1)
  const query = useRefundsQuery({ status, page, pageSize: PAGE_SIZE })
  return (
    <>
      <PageHeader title="Hoàn tiền sau bán" description="Ghi nhận sau khi đã chuyển tiền cho khách ngoài hệ thống." />
      <FilterChips
        label="Trạng thái hoàn tiền"
        className="mb-4"
        chips={CHIPS}
        value={status}
        onChange={(next) => {
          setPage(1)
          setParams(next === 'APPROVED' ? {} : { 'trang-thai': next }, { replace: true })
        }}
      />
      <QueryBoundary query={query}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState title="Không có khoản hoàn nào ở trạng thái này" />
          ) : (
            <>
              <Table stack aria-busy={query.isFetching || undefined}>
                <thead>
                  <tr>
                    <Th>Khoản hoàn</Th>
                    <Th>Yêu cầu</Th>
                    <Th className="text-right">Khách đã trả</Th>
                    <Th className="text-right">Số tiền hoàn</Th>
                    <Th>Trạng thái</Th>
                    <Th>
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => (
                    <RefundRow key={r.refundId} r={r} requestPattern={requestPattern} />
                  ))}
                </tbody>
              </Table>
              <ListPager
                page={data.page}
                pages={data.totalPages}
                from={(data.page - 1) * data.pageSize + 1}
                to={(data.page - 1) * data.pageSize + data.items.length}
                total={data.totalItems}
                noun="khoản hoàn"
                onChange={setPage}
              />
            </>
          )
        }
      </QueryBoundary>
    </>
  )
}

export const OpsRefundsPage = () => <RefundsPage requestPattern={ROUTES.ops.afterSalesRequest} />
export const AdminRefundsPage = () => <RefundsPage requestPattern={ROUTES.admin.afterSalesRequest} />
