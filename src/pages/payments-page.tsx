import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  PAYMENT_DESK_METHODS,
  PAYMENT_DESK_STATUSES,
  PAYMENT_ITEM_STATUSES,
  PAYMENT_ITEM_TYPES,
} from '@/common/paymentDesk'
import { PAYMENT_METHODS } from '@/common/contract'
import { Badge } from '@/components/common/ui/badge'
import { Button, ButtonLink } from '@/components/common/ui/button'
import { FilterChips } from '@/components/common/ui/chips'
import { DateField, Field, Select } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { ListPager } from '@/components/common/ui/pagination'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { EmptyState } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { paymentStatusMeta } from '@/features/after-sales/afterSalesDisplay'
import { receiptDetailPath } from '@/features/cash-receipts/cashReceiptRoutes'
import { CashConfirmDialog } from '@/features/contracts/CashConfirmDialog'
import { adminCashConfirmable, cashConfirmerLabel, unappliedReasonText } from '@/features/payments/paymentDeskDisplay'
import { shortCode } from '@/features/pre-surveys/preSurveyDisplay'
import { formatMoment, vnTimestamp } from '@/features/scheduling/schedulingDisplay'
import { useCashReceiptQueueQuery } from '@/hooks/useCashReceipts'
import {
  useConfirmAttemptCashMutation,
  usePaymentDeskQuery,
  usePendingCashCount,
  useUnappliedMoneyQuery,
} from '@/hooks/usePaymentDesk'
import { ROUTES, withId } from '@/routes/paths'
import type { UnappliedMoneyView } from '@/types/res/managerAfterSalesRes'
import type { StaffPaymentAttemptView } from '@/types/res/staffPaymentsRes'
import { formatMoney } from '@/utils/format'

// Bàn thu tiền (kinh doanh, quản lý, quản trị dùng chung): mặc định là các lần khách chọn trả tiền mặt đang chờ thu. Từ Business V4
// (backend 0b95388) kỹ thuật viên được giao xác nhận tiền mặt khoản 30/70, báo giá hậu mãi, gói dịch vụ trên ứng dụng khi nhận tiền:
// bàn này chỉ đọc với kinh doanh, quản lý. Quản trị còn xác nhận được luồng trả 100% cũ (adminCashConfirmable), số tiền đúng bằng số
// cần thu. Tab "Tiền chưa áp" là sổ chỉ đọc các khoản tiền đã nhận mà không áp vào khoản nào, chỉ quản lý / quản trị (kinh doanh
// 403). Mọi danh sách phân trang ở backend. Phiếu thu gửi trước V4 còn mở thì có link xem, không xét duyệt

const PAGE_SIZE = 20

type Tab = '' | 'tien-chua-ap'
const TAB_VALUES: Tab[] = ['', 'tien-chua-ap']

type Viewer = 'sales' | 'manager' | 'admin'
const CONTRACT_PATTERN = { sales: ROUTES.ops.contract, manager: ROUTES.manage.contract, admin: ROUTES.admin.contract }
const CONTRACTS = { sales: ROUTES.ops.contracts, manager: ROUTES.manage.contracts, admin: ROUTES.admin.contracts }

/** Lần thanh toán một khoản của hợp đồng 30/70: số tiền là của khoản đó, không phải cả hợp đồng */
const isInstallment = (row: StaffPaymentAttemptView) => row.lines.some((l) => l.itemType === 'CONTRACT_INSTALLMENT')

const pageOf = (raw: string | null) => Math.max(1, Number.parseInt(raw ?? '1', 10) || 1)

/** Phiếu thu gửi trước V4 còn mở, theo lần thanh toán (tối đa 100 phiếu mới nhất; máy chủ chưa có phiếu thu thì rỗng) */
const RECEIPTS_UNDER_REVIEW = { status: 'SUBMITTED', page: 1, pageSize: 100 } as const

function Lines({ row }: { row: StaffPaymentAttemptView }) {
  if (row.lines.length === 0) return <span className="text-fg-2">Hợp đồng lắp đặt</span>
  return (
    <ul className="space-y-1">
      {row.lines.map((l, i) => {
        const status = PAYMENT_ITEM_STATUSES[l.status]
        return (
          <li key={i} className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-fg">{PAYMENT_ITEM_TYPES[l.itemType] ?? l.itemType}</span>
            <span className="tnum text-fg-2">{formatMoney(l.amount, row.attempt.currency)}</span>
            {status && <Badge tone={status.tone}>{status.label}</Badge>}
          </li>
        )
      })}
    </ul>
  )
}

function PaymentsTab({ viewer }: { viewer: Viewer }) {
  const [params, setParams] = useSearchParams()
  const method = params.get('cach') ?? 'CASH'
  const status = params.get('trang-thai') ?? 'PENDING'
  const fromDate = params.get('tu') ?? ''
  const toDate = params.get('den') ?? ''
  const page = pageOf(params.get('trang'))
  const query = usePaymentDeskQuery({
    method: method || null,
    status: status || null,
    from: fromDate ? vnTimestamp(fromDate, '00:00') : null,
    to: toDate ? vnTimestamp(toDate, '23:59') : null,
    page,
    pageSize: PAGE_SIZE,
  })
  const confirm = useConfirmAttemptCashMutation()
  const [confirming, setConfirming] = useState<StaffPaymentAttemptView | null>(null)
  const reviewQueue = useCashReceiptQueueQuery(RECEIPTS_UNDER_REVIEW)
  const underReview = new Map((reviewQueue.data?.items ?? []).map((r) => [r.receipt.paymentAttemptId, r.receipt]))

  // Đổi bộ lọc thì về trang 1
  const set = (key: string, value: string) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set(key, value)
        p.delete('trang')
        return p
      },
      { replace: true },
    )
  const goPage = (next: number) =>
    setParams((prev) => {
      const p = new URLSearchParams(prev)
      p.set('trang', String(next))
      return p
    })

  return (
    <>
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Cách trả" htmlFor="desk-method">
          <Select id="desk-method" value={method} active={method !== ''} onChange={(e) => set('cach', e.target.value)}>
            {PAYMENT_DESK_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Trạng thái" htmlFor="desk-status">
          <Select
            id="desk-status"
            value={status}
            active={status !== ''}
            onChange={(e) => set('trang-thai', e.target.value)}
          >
            {PAYMENT_DESK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tạo từ ngày" htmlFor="desk-from">
          <DateField id="desk-from" value={fromDate} max={toDate || undefined} onChange={(v) => set('tu', v)} />
        </Field>
        <Field label="Đến ngày" htmlFor="desk-to">
          <DateField id="desk-to" value={toDate} min={fromDate || undefined} onChange={(v) => set('den', v)} />
        </Field>
      </div>

      <QueryBoundary query={query}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState
              title={
                method === 'CASH' && status === 'PENDING'
                  ? 'Không có lần trả tiền mặt nào chờ thu'
                  : 'Không có lần thanh toán nào'
              }
            />
          ) : (
            <>
              <Table stack="xl">
                <thead>
                  <tr>
                    <Th>Lần thanh toán</Th>
                    <Th>Khoản</Th>
                    <Th>Trạng thái</Th>
                    <Th className="text-right">Số tiền</Th>
                    <Th>
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => {
                    const a = row.attempt
                    const meta = paymentStatusMeta(a.status, a.method)
                    const contractId = a.contractId ?? row.lines.find((l) => l.contractId)?.contractId ?? null
                    const installment = isInstallment(row)
                    const cashPending = a.method === 'CASH' && a.status === 'PENDING'
                    const receipt = cashPending ? underReview.get(a.paymentAttemptId) : undefined
                    const legacyConfirm = adminCashConfirmable(row, viewer)
                    const confirmer = cashConfirmerLabel(a)
                    return (
                      <Tr key={a.paymentAttemptId}>
                        <Td label="Lần thanh toán">
                          <p className="tnum text-fg">#{a.orderCode}</p>
                          <p className="tnum text-meta text-fg-2">
                            {PAYMENT_METHODS[a.method] ?? a.method}, tạo {formatMoment(a.createdAt)}
                          </p>
                        </Td>
                        <Td label="Khoản">
                          <Lines row={row} />
                        </Td>
                        <Td label="Trạng thái">
                          <Badge tone={cashPending ? 'danger' : meta.tone}>{meta.label}</Badge>
                          {a.paidAt && <p className="tnum text-meta text-fg-2">Trả lúc {formatMoment(a.paidAt)}</p>}
                          {a.providerReference && a.method === 'CASH' && (
                            <p className="text-meta text-fg-2">Phiếu thu {a.providerReference}</p>
                          )}
                          {confirmer && <p className="text-meta text-fg-2">{confirmer}</p>}
                          {receipt && (
                            <p className="text-meta text-fg-2">
                              Còn phiếu thu {receipt.receiptNumber} gửi trước, đóng khi kỹ thuật viên xác nhận
                            </p>
                          )}
                          {cashPending && !legacyConfirm && !receipt && (
                            <p className="text-meta text-fg-2">Chờ kỹ thuật viên xác nhận khi nhận tiền</p>
                          )}
                        </Td>
                        <Td label="Số tiền" className="tnum xl:text-right">
                          {formatMoney(a.amount, a.currency)}
                        </Td>
                        <Td>
                          <div className="flex flex-wrap gap-2 xl:justify-end">
                            {receipt && (
                              <ButtonLink
                                size="sm"
                                icon="visibility"
                                variant="soft"
                                to={receiptDetailPath(viewer, receipt.cashReceiptId)}
                              >
                                Xem phiếu thu
                              </ButtonLink>
                            )}
                            {legacyConfirm && !receipt && (
                              <Button size="sm" icon="task_alt" variant="soft" onClick={() => setConfirming(row)}>
                                Xác nhận đã thu
                              </Button>
                            )}
                            {contractId && (
                              <ButtonLink
                                size="sm"
                                icon="history_edu"
                                variant="info"
                                to={withId(CONTRACT_PATTERN[viewer], contractId)}
                              >
                                Mở hợp đồng
                              </ButtonLink>
                            )}
                            {/* Dòng của một khoản 30/70 không có mã hợp đồng: mở danh sách hợp đồng của khách đó */}
                            {!contractId && installment && (
                              <ButtonLink
                                size="sm"
                                icon="history_edu"
                                variant="info"
                                to={`${CONTRACTS[viewer]}?khach=${encodeURIComponent(row.customerUserId)}`}
                              >
                                Hợp đồng của khách
                              </ButtonLink>
                            )}
                          </div>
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
                noun="lần thanh toán"
                onChange={goPage}
              />
            </>
          )
        }
      </QueryBoundary>

      {confirming && adminCashConfirmable(confirming, viewer) && (
        <CashConfirmDialog
          target={{
            title: `Lần thanh toán #${confirming.attempt.orderCode} (${
              confirming.lines.map((l) => PAYMENT_ITEM_TYPES[l.itemType] ?? l.itemType).join(', ') || 'Hợp đồng lắp đặt'
            })`,
            amount: confirming.attempt.amount,
            currency: confirming.attempt.currency,
            successText: confirming.lines.some((l) => l.itemType === 'INSTALLATION_QUOTATION')
              ? 'Đã ghi nhận khách trả tiền mặt. Hợp đồng được lập từ báo giá đã thanh toán.'
              : 'Đã ghi nhận khách trả tiền mặt.',
            confirm: (body) => {
              if (!adminCashConfirmable(confirming, viewer))
                return Promise.reject(new Error('Không có quyền xác nhận tiền mặt'))
              return confirm.mutateAsync({ attemptId: confirming.attempt.paymentAttemptId, body })
            },
          }}
          onClose={() => setConfirming(null)}
        />
      )}
    </>
  )
}

/** Khoản liên quan của một dòng tiền chưa áp: hợp đồng (mở được), báo giá, gói dịch vụ; luôn có mã lần thanh toán */
function UnappliedLinks({ r, viewer }: { r: UnappliedMoneyView; viewer: Viewer }) {
  return (
    <div className="space-y-1">
      {r.contractId && (
        <Link className="tnum ui-link block w-fit" to={withId(CONTRACT_PATTERN[viewer], r.contractId)}>
          Hợp đồng {shortCode(r.contractId)}
        </Link>
      )}
      {r.quotationId && <p className="tnum text-meta text-fg-2">Báo giá {shortCode(r.quotationId)}</p>}
      {r.subscriptionId && <p className="tnum text-meta text-fg-2">Gói dịch vụ {shortCode(r.subscriptionId)}</p>}
      <p className="tnum text-meta text-fg-2">Lần thanh toán {shortCode(r.paymentAttemptId)}</p>
    </div>
  )
}

// Sổ chỉ đọc (backend 41c6517): không trạng thái, không duyệt, không hoàn tiền. Thoả thuận với khách làm ngoài hệ thống
function UnappliedTab({ viewer }: { viewer: Viewer }) {
  const [params, setParams] = useSearchParams()
  const page = pageOf(params.get('trang'))
  const query = useUnappliedMoneyQuery(page, PAGE_SIZE)

  return (
    <>
      <Notice className="mb-4">
        Tiền Smart Solar đã nhận nhưng chưa áp vào khoản nào (trả trùng, sai số tiền, trả sau hạn). Không tính vào doanh
        thu. Việc đối soát với khách làm ngoài hệ thống.
      </Notice>
      <QueryBoundary query={query}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState title="Không có khoản tiền chưa áp nào" />
          ) : (
            <>
              <Table stack>
                <thead>
                  <tr>
                    <Th>Ghi nhận lúc</Th>
                    <Th>Lý do</Th>
                    <Th>Khách hàng</Th>
                    <Th>Liên quan</Th>
                    <Th className="text-right">Số tiền</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => (
                    <Tr key={r.recordId}>
                      <Td label="Ghi nhận lúc" className="tnum">
                        {formatMoment(r.recordedAt)}
                      </Td>
                      <Td label="Lý do">{unappliedReasonText(r.reason)}</Td>
                      <Td label="Khách hàng" className="tnum">
                        Mã {shortCode(r.customerUserId)}
                      </Td>
                      <Td label="Liên quan">
                        <UnappliedLinks r={r} viewer={viewer} />
                      </Td>
                      <Td label="Số tiền" className="tnum lg:text-right">
                        {formatMoney(r.amount, 'VND')}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <ListPager
                page={data.page}
                pages={data.totalPages}
                from={(data.page - 1) * data.pageSize + 1}
                to={(data.page - 1) * data.pageSize + data.items.length}
                total={data.totalItems}
                noun="khoản"
                onChange={(next) =>
                  setParams((prev) => {
                    const p = new URLSearchParams(prev)
                    p.set('trang', String(next))
                    return p
                  })
                }
              />
            </>
          )
        }
      </QueryBoundary>
    </>
  )
}

function PaymentsPage({ viewer }: { viewer: Viewer }) {
  const [params, setParams] = useSearchParams()
  // Kinh doanh không có sổ tiền chưa áp (403): ?muc=tien-chua-ap trên đường dẫn cũng về tab lần thanh toán, không gọi API đó
  const unapplied = viewer !== 'sales'
  const tab = unapplied ? (TAB_VALUES.find((t) => t === params.get('muc')) ?? '') : ''
  const pending = usePendingCashCount().data
  const pendingText = pending ? `${pending} lần trả tiền mặt chờ xác nhận` : null

  return (
    <div>
      <PageHeader
        title="Thu tiền"
        description={
          pendingText
            ? `${pendingText}. Kỹ thuật viên được giao xác nhận trên ứng dụng khi nhận tiền${
                viewer === 'admin' ? '; quản trị chỉ xác nhận hợp đồng trả 100% theo cách cũ' : ''
              }.`
            : undefined
        }
      />
      {unapplied && (
        <FilterChips
          className="mb-4"
          label="Mục"
          chips={[
            { value: '', label: 'Lần thanh toán' },
            { value: 'tien-chua-ap', label: 'Tiền chưa áp' },
          ]}
          value={tab}
          onChange={(next) => setParams(next ? { muc: next } : {}, { replace: true })}
        />
      )}
      {tab === 'tien-chua-ap' ? <UnappliedTab viewer={viewer} /> : <PaymentsTab viewer={viewer} />}
    </div>
  )
}

export function OpsPaymentsPage() {
  return <PaymentsPage viewer="sales" />
}

export function ManagePaymentsPage() {
  return <PaymentsPage viewer="manager" />
}

export function AdminPaymentsPage() {
  return <PaymentsPage viewer="admin" />
}
