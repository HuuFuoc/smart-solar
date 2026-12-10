import { Link } from 'react-router'
import { ENTITLEMENT_STATUSES } from '@/common/afterSales'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { KeyValueList } from '@/components/common/ui/lists'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { disasterTypesLabel, packageKindLabel, subscriptionStatusMeta } from '@/features/after-sales/afterSalesDisplay'
import { panelMissing, subscriptionPaymentSummary } from '@/features/after-sales/staffSubscriptionDisplay'
import { formatVnd } from '@/features/payment-plan/paymentPlanDisplay'
import { shortCode } from '@/features/pre-surveys/preSurveyDisplay'
import { formatDateVn, formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useStaffSubscriptionQuery } from '@/hooks/useManagerAfterSales'
import { errorMessage } from '@/services/api/errors'
import type { StaffSubscriptionView } from '@/types/res/managerAfterSalesRes'

// Chi tiết một gói khách đã mua (quản lý, quản trị), chỉ đọc: không cấp gói, không xác nhận tiền, không sửa ngày. Đọc lại bản
// mới nhất từ server; gói bảo trì có thêm các lượt bảo trì

const period = (from: string | null, to: string | null) =>
  from ? `${formatDateVn(from)} đến ${formatDateVn(to)}` : '—'

export function StaffSubscriptionDialog({
  item,
  contractHref,
  onClose,
}: {
  /** null: hộp thoại đóng */
  item: StaffSubscriptionView | null
  contractHref: (contractId: string) => string
  onClose: () => void
}) {
  const query = useStaffSubscriptionQuery(item?.subscriptionId)
  const s = query.data && item && query.data.subscriptionId === item.subscriptionId ? query.data : item
  const status = s ? subscriptionStatusMeta(s.status) : null
  const pay = s ? subscriptionPaymentSummary(s) : null
  const extension = s?.kind === 'WARRANTY_EXTENSION'
  const disaster = s?.kind === 'DISASTER_PROTECTION'

  return (
    <ModalDialog
      open={item !== null}
      onOpenChange={(open) => !open && onClose()}
      aria-label={s ? `Gói ${s.packageName}` : undefined}
      className="max-w-3xl"
    >
      {s && status && pay && (
        <>
          <DialogTitle>{s.packageName}</DialogTitle>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-body text-fg-2">
            {packageKindLabel(s.kind)}, hợp đồng{' '}
            <Link to={contractHref(s.contractId)} className="ui-link tnum">
              {s.contractNumber ?? shortCode(s.contractId)}
            </Link>
            <Badge tone={status.tone}>{status.label}</Badge>
          </p>
          {query.isError && (
            <div className="mt-4">
              <ErrorState
                title="Không tải được bản mới nhất của gói."
                message={errorMessage(query.error)}
                onRetry={() => void query.refetch()}
              />
            </div>
          )}
          <KeyValueList
            columns={2}
            className="mt-4"
            items={[
              {
                k: 'Khách hàng',
                v: (
                  <>
                    {s.customerName ?? 'Chưa có dữ liệu'}
                    {s.customerEmail && (
                      <span className="block text-meta font-normal text-fg-2">{s.customerEmail}</span>
                    )}
                  </>
                ),
              },
              {
                k: 'Tiền gói',
                v: (
                  <span className="tnum">
                    {formatVnd(s.price)}
                    {s.unitPrice != null && s.coveredUnits != null && (
                      <span className="block text-meta font-normal text-fg-2">
                        {formatVnd(s.unitPrice)}/tấm pin, {s.coveredUnits} tấm
                      </span>
                    )}
                  </span>
                ),
              },
              {
                k: 'Thanh toán',
                v: (
                  <>
                    <Badge tone={pay.tone}>{pay.label}</Badge>
                    {pay.method && <span className="block text-meta font-normal text-fg-2">{pay.method}</span>}
                  </>
                ),
              },
              ...(s.payment
                ? [
                    {
                      k: 'Đã thu cho gói',
                      v: (
                        <span className="tnum">
                          {s.payment.amountPaid != null ? formatVnd(s.payment.amountPaid) : '—'}
                        </span>
                      ),
                    },
                    { k: 'Trả lúc', v: s.payment.paidAt ? formatMoment(s.payment.paidAt) : '—' },
                  ]
                : []),
              { k: extension ? 'Thời gian gia hạn' : 'Thời hạn', v: period(s.startsAt, s.endsAt) },
              ...(disaster ? [{ k: 'Bảo vệ từ', v: s.coverageStartsAt ? formatDateVn(s.coverageStartsAt) : '—' }] : []),
              { k: 'Thời hạn gói', v: `${s.durationMonths} tháng` },
              ...(s.cancelledAt ? [{ k: 'Huỷ lúc', v: formatMoment(s.cancelledAt) }] : []),
              ...(disaster
                ? [
                    { k: 'Loại thiên tai', v: disasterTypesLabel(s.coveredDisasterTypes) },
                    { k: 'Phần trăm hỗ trợ', v: s.coveragePercent != null ? `${s.coveragePercent}%` : '—' },
                    {
                      k: 'Hạn mức mỗi lần',
                      v: (
                        <span className="tnum">{s.perIncidentLimit != null ? formatVnd(s.perIncidentLimit) : '—'}</span>
                      ),
                    },
                    {
                      k: 'Đã dùng / còn lại',
                      v: (
                        <span className="tnum">
                          {formatVnd(s.supportConsumed)} /{' '}
                          {s.supportAvailable != null ? formatVnd(s.supportAvailable) : '—'}
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
          />

          {s.coveredPanels.length > 0 && (
            <section className="mt-4" aria-label="Tấm pin được bảo vệ">
              <h3 className="mb-2 text-body font-semibold text-fg">Tấm pin được bảo vệ</h3>
              <Table>
                <thead>
                  <tr>
                    <Th>Serial</Th>
                    <Th>Thiết bị</Th>
                    <Th className="text-right">Số tấm</Th>
                    <Th>Bảo hành của hãng</Th>
                  </tr>
                </thead>
                <tbody>
                  {s.coveredPanels.map((p) => (
                    <Tr key={p.allocationId}>
                      <Td className="tnum">{p.serialNumber ?? (p.isLot ? 'Lô không serial' : '—')}</Td>
                      <Td>
                        {panelMissing(p.assetStatus) ? (
                          <span className="text-fg-2">Không còn trong sổ thiết bị</span>
                        ) : (
                          [p.manufacturer, p.model].filter(Boolean).join(' ') || '—'
                        )}
                      </Td>
                      <Td className="tnum text-right">{p.unitCount}</Td>
                      <Td className="tnum">{period(p.originalWarrantyStartsAt, p.originalWarrantyEndsAt)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </section>
          )}

          {s.entitlements && s.entitlements.length > 0 && (
            <section className="mt-4" aria-label="Lượt bảo trì">
              <h3 className="mb-2 text-body font-semibold text-fg">Lượt bảo trì</h3>
              <Table>
                <thead>
                  <tr>
                    <Th>Tháng</Th>
                    <Th>Khoảng thời gian</Th>
                    <Th>Trạng thái</Th>
                  </tr>
                </thead>
                <tbody>
                  {s.entitlements.map((e) => (
                    <Tr key={e.entitlementId}>
                      <Td className="tnum">Tháng {e.planMonth}</Td>
                      <Td className="tnum">{period(e.periodStartsAt, e.periodEndsAt)}</Td>
                      <Td>{(ENTITLEMENT_STATUSES[e.status] ?? { label: e.status }).label}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </section>
          )}

          {query.isPending && <Skeleton className="mt-4 h-8" />}

          <DialogFooter>
            <Button icon="close" variant="secondary" onClick={onClose}>
              Đóng
            </Button>
          </DialogFooter>
        </>
      )}
    </ModalDialog>
  )
}
