import { useState } from 'react'
import { Link } from 'react-router'
import { SUBSCRIPTION_STATUSES } from '@/common/afterSales'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { FilterChips } from '@/components/common/ui/chips'
import { Select } from '@/components/common/ui/field'
import { PageHeader } from '@/components/common/ui/page-header'
import { Pagination } from '@/components/common/ui/pagination'
import { EmptyState, ErrorState, Skeleton } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { packageKindLabel, subscriptionStatusMeta } from '@/features/after-sales/afterSalesDisplay'
import { StaffSubscriptionDialog } from '@/features/after-sales/StaffSubscriptionDialog'
import { subscriptionPaymentSummary, subscriptionScopeText } from '@/features/after-sales/staffSubscriptionDisplay'
import { formatVnd } from '@/features/payment-plan/paymentPlanDisplay'
import { shortCode } from '@/features/pre-surveys/preSurveyDisplay'
import { formatDateVn } from '@/features/scheduling/schedulingDisplay'
import { useStaffSubscriptionsQuery } from '@/hooks/useManagerAfterSales'
import { ROUTES, withId } from '@/routes/paths'
import { errorMessage } from '@/services/api/errors'
import type { StaffSubscriptionView } from '@/types/res/managerAfterSalesRes'

// Gói khách đã mua (backend 26cf594, quản lý và quản trị), chỉ đọc: gói mua riêng và gói đi kèm hợp đồng đã được tạo. Lọc và phân
// trang ở server. Danh sách trống chỉ nghĩa là không có gói khớp bộ lọc

const PAGE_SIZE = 20

type Kind = 'ALL' | 'WARRANTY_EXTENSION' | 'DISASTER_PROTECTION' | 'MAINTENANCE'

const KIND_CHIPS: { value: Kind; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  ...(['WARRANTY_EXTENSION', 'DISASTER_PROTECTION', 'MAINTENANCE'] as const).map((value) => ({
    value,
    label: packageKindLabel(value),
  })),
]

function SubscriptionsPage({ contractPattern }: { contractPattern: string }) {
  const [kind, setKind] = useState<Kind>('ALL')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<StaffSubscriptionView | null>(null)
  const query = useStaffSubscriptionsQuery({ kind: kind === 'ALL' ? '' : kind, status, page, pageSize: PAGE_SIZE })
  const data = query.data
  const contractHref = (contractId: string) => withId(contractPattern, contractId)

  return (
    <>
      <PageHeader title="Gói khách đã mua" />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterChips
            label="Lọc theo loại gói"
            chips={KIND_CHIPS}
            value={kind}
            onChange={(next) => {
              setKind(next)
              setPage(1)
            }}
          />
          <label className="w-full sm:w-56">
            <span className="sr-only">Trạng thái gói</span>
            <Select
              active={status !== ''}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(1)
              }}
            >
              <option value="">Mọi trạng thái</option>
              {Object.entries(SUBSCRIPTION_STATUSES).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {query.isPending ? (
          <Skeleton className="h-64" />
        ) : !data ? (
          <ErrorState
            title="Không tải được gói khách đã mua."
            message={errorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : data.items.length === 0 ? (
          <EmptyState title="Không có gói nào khớp bộ lọc" />
        ) : (
          <>
            <Table stack aria-busy={query.isFetching || undefined}>
              <thead>
                <tr>
                  <Th>Khách hàng</Th>
                  <Th>Hợp đồng</Th>
                  <Th>Gói</Th>
                  <Th>Bảo vệ</Th>
                  <Th className="text-right">Tiền gói</Th>
                  <Th>Thanh toán</Th>
                  <Th>Trạng thái</Th>
                  <Th>
                    <span className="sr-only">Thao tác</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((s) => {
                  const st = subscriptionStatusMeta(s.status)
                  const pay = subscriptionPaymentSummary(s)
                  return (
                    <Tr key={s.subscriptionId}>
                      <Td label="Khách hàng">
                        <p className="text-fg">{s.customerName ?? shortCode(s.customerUserId)}</p>
                        {s.customerEmail && <p className="text-meta text-fg-2">{s.customerEmail}</p>}
                      </Td>
                      <Td label="Hợp đồng" className="tnum">
                        <Link to={contractHref(s.contractId)} className="ui-link">
                          {s.contractNumber ?? shortCode(s.contractId)}
                        </Link>
                      </Td>
                      <Td label="Gói">
                        <p className="font-medium text-fg">{s.packageName}</p>
                        <p className="text-meta text-fg-2">
                          {packageKindLabel(s.kind)}, {s.durationMonths} tháng
                        </p>
                      </Td>
                      <Td label="Bảo vệ" className="tnum">
                        {subscriptionScopeText(s)}
                      </Td>
                      <Td label="Tiền gói" className="tnum font-medium text-fg lg:text-right">
                        {formatVnd(s.price)}
                      </Td>
                      <Td label="Thanh toán">
                        <Badge tone={pay.tone}>{pay.label}</Badge>
                        {pay.method && <p className="text-meta text-fg-2">{pay.method}</p>}
                      </Td>
                      <Td label="Trạng thái">
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {s.startsAt && (
                          <p className="tnum text-meta text-fg-2">
                            {formatDateVn(s.startsAt)} đến {formatDateVn(s.endsAt)}
                          </p>
                        )}
                      </Td>
                      <Td>
                        <div className="flex lg:justify-end">
                          <Button icon="visibility" size="sm" variant="info" onClick={() => setOpen(s)}>
                            Xem<span className="sr-only"> {s.packageName}</span>
                          </Button>
                        </div>
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="tnum text-meta text-fg-2">{data.totalItems.toLocaleString('vi-VN')} gói</p>
              {data.totalPages > 1 && <Pagination page={data.page} pages={data.totalPages} onChange={setPage} />}
            </div>
          </>
        )}
      </div>
      <StaffSubscriptionDialog item={open} contractHref={contractHref} onClose={() => setOpen(null)} />
    </>
  )
}

export function ManageSubscriptionsPage() {
  return <SubscriptionsPage contractPattern={ROUTES.manage.contract} />
}

export function AdminSubscriptionsPage() {
  return <SubscriptionsPage contractPattern={ROUTES.admin.contract} />
}
