import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BarList } from '@/components/common/charts/BarList'
import { ColumnChart, TrendChart, type CategoryRow } from '@/components/common/charts/CartesianCharts'
import { ChartPanel } from '@/components/common/charts/ChartPanel'
import {
  ORDINAL,
  SERIES,
  STATUS_COLOR,
  formatCount,
  formatVndAxis,
  formatVndCompact,
  formatVndFull,
} from '@/components/common/charts/chartTheme'
import { DonutChart, type DonutSlice } from '@/components/common/charts/DonutChart'
import { Segmented } from '@/components/common/ui/segmented'
import { ErrorState, Skeleton, UnavailableState } from '@/components/common/ui/states'
import { PAYMENT_PLAN_STAGES } from '@/common/paymentPlan'
import {
  collectedComponents,
  collectedSplit,
  financeKpis,
  installmentsByStatus,
  STAGE_ORDER,
} from '@/features/admin-dashboard/financeMapping'
import { monthAxisLabel, monthTitle, trendPeriods } from '@/features/dashboard/dashboardStats'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useFinanceOverviewQuery, useFinanceTrendQueries } from '@/hooks/useAdminFinance'
import { errorMessage, isFeatureUnavailable, pendingMigrationsOf, rateLimitedMessage } from '@/services/api/errors'
import { ROUTES } from '@/routes/paths'
import { cx } from '@/utils/cx'

// Tài chính hợp đồng lắp đặt trên trang Tổng quan của quản trị (GET /api/admin/finance/overview). Ô "Hiện tại" là trạng thái lúc
// backend tạo báo cáo (không đổi theo khoảng ngày), ô "Trong kỳ" là tiền đã xác minh trong khoảng ngày đã chọn. Cả hai theo khu vực
// đã chọn. Xu hướng: mỗi tháng là một lần gọi báo cáo với đúng khoảng ngày của tháng đó

const PLAN = 'DEPOSIT_30_BALANCE_70'

const STAGE_COLORS: Record<string, string> = {
  DRAFT_CREATED: ORDINAL[0],
  SIGNED_AWAITING_DEPOSIT: ORDINAL[1],
  // Hợp đồng cũ trả 30% trước rồi ký giấy: còn rất ít, tô xám để không trùng màu chặng mới
  DEPOSIT_VERIFIED: STATUS_COLOR.neutral,
  READY_FOR_INSTALLATION: ORDINAL[2],
  BALANCE_DUE: ORDINAL[3],
  FULLY_PAID: ORDINAL[4],
  BALANCE_OVERDUE: STATUS_COLOR.danger,
}

// Tên bước trên Tổng quan: nói theo tiền đặt cọc / phần còn lại thay vì phần trăm
const STAGE_LABELS: Record<string, string> = {
  DRAFT_CREATED: 'Đang chuẩn bị, chờ ký',
  SIGNED_AWAITING_DEPOSIT: 'Đã ký, chờ đặt cọc',
  DEPOSIT_VERIFIED: 'Đã đặt cọc, chờ ký giấy',
  READY_FOR_INSTALLATION: 'Đã đặt cọc, sẵn sàng thi công',
  BALANCE_DUE: 'Đến hạn thanh toán còn lại',
  BALANCE_OVERDUE: 'Quá hạn thanh toán còn lại',
  FULLY_PAID: 'Đã thanh toán đủ',
}
const stageLabel = (key: string) => STAGE_LABELS[key] ?? PAYMENT_PLAN_STAGES[key]?.staff ?? 'Khác'

const INSTALLMENT_SERIES = [
  { key: 'paid', label: 'Đã trả', color: STATUS_COLOR.ok },
  { key: 'due', label: 'Đến hạn, chưa trả', color: STATUS_COLOR.info },
  { key: 'overdue', label: 'Quá hạn', color: STATUS_COLOR.danger },
  { key: 'pending', label: 'Chờ nghiệm thu', color: STATUS_COLOR.neutral },
] as const

const COLLECTED_SERIES = [
  { key: 'deposit', label: 'Tiền đặt cọc', color: SERIES[0] },
  { key: 'balance', label: 'Thanh toán còn lại', color: SERIES[1] },
  { key: 'legacy', label: 'Hợp đồng trả một lần', color: SERIES[2] },
]

/** "01/11/2026" */
const dayLabel = (d: string) => d.split('-').reverse().join('/')
/** "05/11" */
const shortDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

export function AdminFinanceSection({
  from,
  to,
  zoneId,
  today,
}: {
  from: string
  to: string
  zoneId: string | undefined
  today: string
}) {
  const query = useFinanceOverviewQuery({ from, to, zoneId })
  const { slices, extended, truncated } = useMemo(() => trendPeriods(from, to, today), [from, to, today])
  const trend = useFinanceTrendQueries(slices, zoneId, { enabled: query.isSuccess })
  const [trendMode, setTrendMode] = useState<'total' | 'split'>('total')
  // Danh sách hợp đồng / công nợ chưa lọc được theo khu vực: đang lọc khu vực thì không gắn link để số không lệch danh sách
  const linkable = !zoneId

  if (query.isPending)
    return (
      <div aria-busy="true" aria-label="Đang tải tài chính" className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-72" />
      </div>
    )
  if (query.isError && isFeatureUnavailable(query.error))
    return (
      <UnavailableState
        title="Báo cáo tài chính chưa sẵn sàng."
        message={errorMessage(query.error)}
        pendingMigrations={pendingMigrationsOf(query.error)}
      />
    )
  if (!query.data)
    return (
      <ErrorState
        title="Không tải được số liệu tài chính."
        message={rateLimitedMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    )

  const v = query.data
  const k = financeKpis(v)
  const period = `${dayLabel(v.from)} – ${dayLabel(v.to)}`

  // ---- xu hướng
  const trendRows: CategoryRow[] = slices.map((s, i) => {
    const data = trend.data[i]
    const split = data ? collectedSplit(data) : { deposit: 0, balance: 0, legacy: 0 }
    return {
      key: s.month,
      label: monthAxisLabel(s.month),
      title: `${monthTitle(s.month)}${s.partial ? ` (${shortDay(s.from)} – ${shortDay(s.to)})` : ''}`,
      values: { ...split, total: split.deposit + split.balance + split.legacy },
    }
  })
  const trendTotal = trendRows.reduce((s, r) => s + (r.values.total ?? 0), 0)
  const trendState = trend.isError ? 'error' : trend.isPending ? 'loading' : trendTotal === 0 ? 'empty' : 'ready'

  // ---- tiến độ hợp đồng (chặng của gói trả theo đợt)
  const stageSlices: DonutSlice[] = [...v.contractsByStage]
    .filter((b) => b.count > 0)
    .sort((a, b) => order(a.key) - order(b.key))
    .map((b) => ({
      key: b.key,
      label: stageLabel(b.key),
      value: b.count,
      color: STAGE_COLORS[b.key] ?? STATUS_COLOR.neutral,
      note: formatVndCompact(b.amount),
      href: linkable ? stageHref(b.key) : undefined,
    }))
  const stageTotal = stageSlices.reduce((s, x) => s + x.value, 0)

  // ---- trạng thái thanh toán của tiền đặt cọc và phần còn lại
  const installments = installmentsByStatus(v)
  const installmentRows: CategoryRow[] = installments.map((g) => ({
    key: g.key,
    label: g.label,
    values: g.amount,
  }))
  const installmentTotal = installments.reduce(
    (s, g) => s + g.amount.paid + g.amount.due + g.amount.overdue + g.amount.pending,
    0,
  )
  const unpaidOnChart = installments.reduce((s, g) => s + g.amount.due + g.amount.overdue + g.amount.pending, 0)

  // ---- tiền đã thu theo thành phần (backend 763cb0b; máy chủ cũ không có thì không vẽ). Lắp đặt + gói đi kèm là chính các khoản
  // 30% và 70% đã thu, không cộng thêm; gói mua riêng là tiền riêng
  const components = collectedComponents(v)
  const installmentsCollected = k.depositsCollected.amount + k.balancesCollected.amount

  // ---- ba khối "hiện tại / trong kỳ": số của backend, vẽ thành thanh và vòng thay cho ô số
  const contractBars = [
    {
      key: 'value',
      label: 'Giá trị hợp đồng',
      value: k.contractValue.amount,
      countText: `${formatCount(k.contractValue.count)} hợp đồng`,
      color: SERIES[0],
    },
    {
      key: 'paid',
      label: 'Đã thanh toán đủ',
      value: k.fullyPaid.amount,
      countText: `${formatCount(k.fullyPaid.count)} hợp đồng`,
      color: STATUS_COLOR.ok,
      href: linkable ? stageHref('FULLY_PAID') : undefined,
    },
    {
      key: 'outstanding',
      label: 'Còn phải thu',
      value: k.outstanding.amount,
      countText: `${formatCount(k.outstanding.count)} khoản`,
      color: STATUS_COLOR.neutral,
    },
    {
      key: 'due-now',
      label: 'Phải thu ngay',
      value: k.outstandingDueNow.amount,
      countText: `${formatCount(k.outstandingDueNow.count)} khoản`,
      color: STATUS_COLOR.info,
    },
  ].map((b) => ({ ...b, note: b.countText }))

  const overdueCount = k.overdueInstallments?.count ?? 0
  const notified = Math.min(k.overdueNotified ?? 0, overdueCount)
  const overdueSlices: DonutSlice[] = [
    { key: 'notified', label: 'Đã thông báo khách', value: notified, color: STATUS_COLOR.warn },
    { key: 'not-notified', label: 'Chưa thông báo', value: overdueCount - notified, color: STATUS_COLOR.danger },
  ]

  const collectedSlices = [
    { key: 'deposit', label: 'Tiền đặt cọc', bucket: k.depositsCollected, color: SERIES[0] },
    { key: 'balance', label: 'Thanh toán còn lại', bucket: k.balancesCollected, color: SERIES[1] },
    { key: 'legacy', label: 'Hợp đồng trả một lần', bucket: k.legacyCollected, color: SERIES[2] },
  ].map((c) => ({
    key: c.key,
    label: c.label,
    value: c.bucket.amount,
    count: c.bucket.count,
    color: c.color,
    note: `${formatCount(c.bucket.count)} lần thu`,
  }))

  return (
    <div className="space-y-6">
      <p className="tnum text-meta text-fg-3">
        Số liệu hiện tại tính lúc {formatMoment(v.generatedAt)}. Tiền đã thu là tiền đã xác minh (PayOS báo nhận hoặc
        quản lý xác nhận tiền mặt), không phải doanh thu kế toán.
      </p>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ChartPanel
          title="Giá trị hợp đồng"
          scope="Hiện tại"
          description={`${formatCount(k.contractValue.count)} hợp đồng, ${formatCount(k.planContracts.count)} trả theo tiến độ.`}
          state={k.contractValue.amount === 0 ? 'empty' : 'ready'}
          emptyText="Chưa có hợp đồng nào."
          table={{
            caption: 'Giá trị hợp đồng và công nợ',
            columns: [{ label: 'Chỉ số' }, { label: 'Số lượng', numeric: true }, { label: 'Số tiền', numeric: true }],
            rows: contractBars.map((b) => ({
              key: b.key,
              cells: [b.label, b.countText, formatVndFull(b.value)],
            })),
          }}
        >
          <BarList ariaLabel="Giá trị hợp đồng và công nợ" formatValue={formatVndCompact} items={contractBars} />
        </ChartPanel>

        <ChartPanel
          title="Quá hạn thanh toán"
          scope="Hiện tại"
          description={
            k.overdueInstallments
              ? `Tổng tiền quá hạn ${formatVndFull(k.overdueInstallments.amount)}.`
              : 'Máy chủ chưa trả số liệu quá hạn.'
          }
          state={(k.overdueInstallments?.count ?? 0) === 0 ? 'empty' : 'ready'}
          emptyText={k.overdueInstallments ? 'Không có khoản nào quá hạn.' : 'Chưa có số liệu.'}
          table={{
            caption: 'Quá hạn thanh toán',
            columns: [{ label: 'Chỉ số' }, { label: 'Giá trị', numeric: true }],
            rows: [
              {
                key: 'count',
                cells: ['Khoản thanh toán quá hạn', formatCount(k.overdueInstallments?.count ?? 0)],
              },
              {
                key: 'amount',
                cells: ['Tổng tiền quá hạn', formatVndFull(k.overdueInstallments?.amount ?? 0)],
              },
              {
                key: 'notified',
                cells: [
                  'Khoản quá hạn đã được thông báo',
                  k.overdueNotified === null ? 'Chưa có số liệu' : formatCount(k.overdueNotified),
                ],
              },
            ],
          }}
          footer={
            linkable && (k.overdueInstallments?.count ?? 0) > 0 ? (
              <Link className="ui-link" to={`${ROUTES.admin.contracts}?goi=${PLAN}&qua-han=1`}>
                Xem hợp đồng quá hạn
              </Link>
            ) : undefined
          }
        >
          <DonutChart
            slices={overdueSlices}
            centerValue={formatCount(k.overdueInstallments?.count ?? 0)}
            centerLabel="khoản quá hạn"
            ariaLabel={`Biểu đồ tròn ${k.overdueInstallments?.count ?? 0} khoản thanh toán quá hạn theo đã thông báo khách hay chưa`}
          />
        </ChartPanel>

        <ChartPanel
          title="Tiền đã thu"
          scope={`Trong kỳ ${period}`}
          description="Tiền đặt cọc, thanh toán còn lại và hợp đồng trả một lần đã xác minh trong kỳ."
          state={k.collected.amount === 0 ? 'empty' : 'ready'}
          emptyText="Chưa có khoản tiền nào được xác minh trong kỳ."
          className="md:col-span-2 xl:col-span-1"
          table={{
            caption: 'Tiền đã thu trong kỳ',
            columns: [{ label: 'Loại' }, { label: 'Lần thu', numeric: true }, { label: 'Số tiền', numeric: true }],
            rows: [
              ...collectedSlices.map((c) => ({
                key: c.key,
                cells: [c.label, formatCount(c.count), formatVndFull(c.value)],
              })),
              {
                key: 'unapplied',
                cells: [
                  'Tiền chưa áp (không tính là đã thu)',
                  formatCount(k.unapplied.count),
                  formatVndFull(k.unapplied.amount),
                ],
              },
            ],
          }}
          footer={
            k.unapplied.count > 0
              ? `${formatVndFull(k.unapplied.amount)} đã nhận nhưng chưa áp vào khoản nào (${formatCount(k.unapplied.count)} lần), không tính là đã thu.`
              : undefined
          }
        >
          <DonutChart
            slices={collectedSlices}
            formatValue={formatVndCompact}
            centerValue={formatVndCompact(k.collected.amount)}
            centerLabel="đã thu"
            ariaLabel={`Biểu đồ tròn ${formatVndFull(k.collected.amount)} đã thu trong kỳ theo loại thanh toán`}
          />
        </ChartPanel>
      </div>

      <ChartPanel
        title="Tiền đã thu theo tháng"
        scope="Theo tháng"
        description={
          extended
            ? `6 tháng gần nhất tính tới ${dayLabel(to)}; mỗi cột là tiền đã xác minh trong tháng đó.`
            : `Mỗi cột là tiền đã xác minh trong tháng, cắt theo kỳ ${period}.${truncated ? ' Chỉ hiện 12 tháng cuối của kỳ.' : ''}`
        }
        state={trendState}
        emptyText="Chưa có khoản tiền nào được xác minh trong các tháng này."
        errorText="Không tải được đủ các tháng (có thể do giới hạn số lần đọc mỗi phút)."
        onRetry={() => void trend.refetch()}
        action={
          <Segmented
            size="sm"
            label="Cách xem"
            value={trendMode}
            onChange={setTrendMode}
            options={[
              { value: 'total', label: 'Tổng' },
              { value: 'split', label: 'Theo loại' },
            ]}
          />
        }
        table={{
          caption: 'Tiền đã thu theo tháng',
          columns: [
            { label: 'Tháng' },
            { label: 'Tiền đặt cọc', numeric: true },
            { label: 'Thanh toán còn lại', numeric: true },
            { label: 'Hợp đồng trả một lần', numeric: true },
            { label: 'Tổng', numeric: true },
          ],
          rows: trendRows.map((r) => ({
            key: r.key,
            cells: [
              r.title,
              formatVndFull(r.values.deposit ?? 0),
              formatVndFull(r.values.balance ?? 0),
              formatVndFull(r.values.legacy ?? 0),
              formatVndFull(r.values.total ?? 0),
            ],
          })),
        }}
        footer={`Tổng ${slices.length} tháng: ${formatVndFull(trendTotal)}.`}
      >
        <div className={cx(trend.isFetching && 'opacity-70')}>
          {trendMode === 'total' ? (
            <TrendChart
              variant="area"
              rows={trendRows}
              series={[{ key: 'total', label: 'Tổng đã thu', color: SERIES[0] }]}
              formatValue={formatVndFull}
              formatAxis={formatVndAxis}
              ariaLabel="Biểu đồ vùng tiền đã thu theo tháng"
            />
          ) : (
            <ColumnChart
              rows={trendRows}
              series={COLLECTED_SERIES}
              formatValue={formatVndFull}
              formatAxis={formatVndAxis}
              ariaLabel="Biểu đồ cột chồng tiền đã thu theo tháng, chia tiền đặt cọc, thanh toán còn lại và hợp đồng trả một lần"
            />
          )}
        </div>
      </ChartPanel>

      {components && (
        <ChartPanel
          title="Tiền đã thu theo thành phần"
          scope={`Trong kỳ ${period}`}
          description="Lắp đặt và gói đi kèm nằm trong tiền đặt cọc và thanh toán còn lại đã thu; gói mua riêng trả trước, tính riêng."
          state={components.rows.every((r) => r.amount === 0) ? 'empty' : 'ready'}
          emptyText="Chưa có khoản tiền nào được xác minh trong kỳ."
          table={{
            caption: 'Tiền đã thu trong kỳ theo thành phần',
            columns: [
              { label: 'Thành phần' },
              { label: 'Lần thu', numeric: true },
              { label: 'Số tiền', numeric: true },
            ],
            rows: components.rows.map((r) => ({
              key: r.key,
              cells: [r.label, formatCount(r.count), formatVndFull(r.amount)],
            })),
          }}
          footer={
            components.installments === installmentsCollected
              ? `Lắp đặt và gói đi kèm ${formatVndFull(components.installments)}, bằng tiền đặt cọc và thanh toán còn lại đã thu. Gói mua riêng ${formatVndFull(components.retail)}.`
              : `Lắp đặt và gói đi kèm ${formatVndFull(components.installments)}; tiền đặt cọc và thanh toán còn lại đã thu ${formatVndFull(installmentsCollected)}. Gói mua riêng ${formatVndFull(components.retail)}.`
          }
        >
          <BarList
            ariaLabel="Tiền đã thu trong kỳ theo thành phần"
            formatValue={formatVndCompact}
            items={components.rows.map((r) => ({
              key: r.key,
              label: r.label,
              value: r.amount,
              note: `${formatCount(r.count)} lần thu`,
              color: r.retail ? SERIES[1] : SERIES[0],
            }))}
          />
        </ChartPanel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartPanel
          title="Tiến độ hợp đồng"
          scope="Hiện tại"
          description="Số hợp đồng ở mỗi bước thanh toán; số dưới tên là tổng giá trị."
          state={stageTotal === 0 ? 'empty' : 'ready'}
          emptyText="Chưa có hợp đồng trả theo tiến độ."
          table={{
            caption: 'Tiến độ hợp đồng',
            columns: [{ label: 'Bước' }, { label: 'Hợp đồng', numeric: true }, { label: 'Giá trị', numeric: true }],
            rows: v.contractsByStage.map((b) => ({
              key: b.key,
              cells: [stageLabel(b.key), formatCount(b.count), formatVndFull(b.amount)],
            })),
          }}
        >
          <DonutChart
            slices={stageSlices}
            centerValue={formatCount(stageTotal)}
            centerLabel="hợp đồng"
            ariaLabel={`Biểu đồ tròn ${stageTotal} hợp đồng theo tiến độ thanh toán`}
          />
        </ChartPanel>

        <ChartPanel
          title="Trạng thái thanh toán"
          scope="Hiện tại"
          description="Số tiền đặt cọc và thanh toán còn lại theo trạng thái; thanh toán còn lại mở sau khi khách nghiệm thu."
          state={installmentTotal === 0 ? 'empty' : 'ready'}
          emptyText="Chưa có khoản thanh toán nào."
          table={{
            caption: 'Trạng thái thanh toán',
            columns: [{ label: 'Khoản' }, ...INSTALLMENT_SERIES.map((s) => ({ label: s.label, numeric: true }))],
            rows: installments.map((g) => ({
              key: g.key,
              cells: [
                g.label,
                ...INSTALLMENT_SERIES.map((s) => `${formatVndFull(g.amount[s.key])} (${formatCount(g.count[s.key])})`),
              ],
            })),
          }}
          footer={
            unpaidOnChart === k.outstanding.amount
              ? `Chưa trả ${formatVndFull(unpaidOnChart)}, bằng mục "Còn phải thu".`
              : `Chưa trả trên biểu đồ ${formatVndFull(unpaidOnChart)}; mục "Còn phải thu" ${formatVndFull(k.outstanding.amount)}.`
          }
        >
          <ColumnChart
            rows={installmentRows}
            series={[...INSTALLMENT_SERIES]}
            formatValue={formatVndFull}
            formatAxis={formatVndAxis}
            ariaLabel="Biểu đồ cột chồng tiền đặt cọc và thanh toán còn lại theo trạng thái"
          />
        </ChartPanel>
      </div>
    </div>
  )
}

function order(stage: string) {
  if (stage === 'BALANCE_OVERDUE') return STAGE_ORDER.indexOf('BALANCE_DUE') + 0.5
  const i = (STAGE_ORDER as readonly string[]).indexOf(stage)
  return i === -1 ? 99 : i
}

/** Chỉ hai chặng có bộ lọc khớp đúng trên danh sách hợp đồng */
function stageHref(stage: string) {
  if (stage === 'BALANCE_OVERDUE') return `${ROUTES.admin.contracts}?goi=${PLAN}&qua-han=1`
  if (stage === 'FULLY_PAID') return `${ROUTES.admin.contracts}?goi=${PLAN}&trang-thai=PAID`
  return undefined
}
