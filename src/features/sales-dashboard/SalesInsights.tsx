import { useMemo } from 'react'
import { ColumnChart, type CategoryRow } from '@/components/common/charts/CartesianCharts'
import { ChartPanel } from '@/components/common/charts/ChartPanel'
import {
  ORDINAL,
  SERIES,
  STATUS_COLOR,
  formatCount,
  formatVndCompact,
  formatVndFull,
} from '@/components/common/charts/chartTheme'
import { DonutChart, type DonutSlice } from '@/components/common/charts/DonutChart'
import { FunnelChart } from '@/components/common/charts/FunnelChart'
import { KpiLabel } from '@/components/common/charts/KpiLabel'
import { Stat, StatRow } from '@/components/common/ui/stat'
import { Skeleton } from '@/components/common/ui/states'
import { CONTRACT_STATUSES } from '@/common/contract'
import { PAYMENT_PLAN_STAGES } from '@/common/paymentPlan'
import { foldTail, monthAxisLabel, monthTitle, monthsEndingAt } from '@/features/dashboard/dashboardStats'
import { contractsByGroup, contractsByMonth, myLiveContracts, salesFunnel } from '@/features/sales-dashboard/salesStats'
import { useContractDirectorySummaryQuery } from '@/hooks/usePaymentPlan'
import { rateLimitedMessage } from '@/services/api/errors'
import type { MySurveyRequestItem } from '@/types/res/surveyRequestsRes'

// Phân tích kinh doanh trên /ops/dashboard. Hợp đồng chỉ đọc (kinh doanh không duyệt báo giá, không thu tiền: kỹ thuật viên chốt báo
// giá tại công trình, tiền do khách trả online hoặc kỹ thuật viên phụ trách xác nhận tiền mặt), nên ở đây chỉ có số. Hồ sơ thu hồi
// công nợ đã bỏ (backend a82c8bb): việc nhắc khoản quá hạn làm ngoài ứng dụng

const MONTHS = 6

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

const groupLabel = (key: string) =>
  key.startsWith('LEGACY_')
    ? `Cách cũ: ${CONTRACT_STATUSES[key.slice(7)]?.staff ?? key.slice(7)}`
    : (PAYMENT_PLAN_STAGES[key]?.staff ?? key)

export function SalesInsights({
  mySurveys,
  surveysLoading,
  today,
}: {
  mySurveys: MySurveyRequestItem[]
  surveysLoading: boolean
  today: string
}) {
  const directory = useContractDirectorySummaryQuery({})
  const months = useMemo(() => monthsEndingAt(today.slice(0, 7), MONTHS), [today])

  const contracts = useMemo(() => myLiveContracts(directory.data?.items ?? [], mySurveys), [directory.data, mySurveys])
  const funnel = salesFunnel(mySurveys, contracts)
  const contractValue = contracts.reduce((s, c) => s + c.totalAmount, 0)

  const contractsLoading = directory.isPending || surveysLoading
  const contractState = contractsLoading
    ? 'loading'
    : directory.isError
      ? 'error'
      : contracts.length === 0
        ? 'empty'
        : 'ready'

  // ---- hợp đồng theo tháng
  const byMonth = contractsByMonth(contracts, months)
  const monthRows: CategoryRow[] = byMonth.map((m) => ({
    key: m.month,
    label: monthAxisLabel(m.month),
    title: monthTitle(m.month),
    values: { plan: m.plan, legacy: m.legacy },
  }))
  const inWindow = byMonth.reduce((s, m) => s + m.plan + m.legacy, 0)

  // ---- trạng thái hợp đồng
  const groups = contractsByGroup(contracts)
  const slices: DonutSlice[] = foldTail(
    [...groups.entries()].map(([key, b]): DonutSlice => ({
      key,
      label: groupLabel(key),
      value: b.count,
      color: STAGE_COLORS[key] ?? (key === 'LEGACY_PAID' ? SERIES[1] : STATUS_COLOR.neutral),
      note: formatVndCompact(b.amount),
    })),
    6,
    (value, folded): DonutSlice => ({
      key: 'other',
      label: `Khác (${folded.map((f) => f.label).join(', ')})`,
      value,
      color: STATUS_COLOR.neutral,
    }),
  )

  return (
    <div className="space-y-4">
      {contractsLoading ? (
        <Skeleton className="h-24" />
      ) : (
        <StatRow framed className="md:grid-cols-2 xl:grid-cols-4">
          <Stat
            label={<KpiLabel label="Yêu cầu đang theo dõi" hint="Yêu cầu bạn đã nhận, chưa đóng / huỷ" />}
            value={formatCount(mySurveys.length - funnel.closed)}
            note={`${formatCount(mySurveys.length)} đã nhận`}
          />
          <Stat
            label={<KpiLabel label="Hợp đồng" hint="Từ yêu cầu của bạn; bỏ bản đã thay và đã huỷ" />}
            value={directory.isError ? '—' : formatCount(contracts.length)}
            note="Khách của bạn"
          />
          <Stat
            label="Giá trị hợp đồng"
            value={directory.isError ? '—' : formatVndCompact(contractValue)}
            note={directory.data?.partial ? 'Chỉ đọc 2.000 hợp đồng đầu' : 'Khách của bạn'}
          />
          <Stat
            label="Đã nhận tiền"
            value={formatCount(funnel.stages[4]!.value)}
            unit="hợp đồng"
            note="30% hoặc 100%"
          />
        </StatRow>
      )}

      <ChartPanel
        title="Phễu khách của bạn"
        scope="Hiện tại"
        description={`Mỗi yêu cầu đếm một lần ở mỗi bước; % là tỉ lệ so với bước trước.${funnel.closed > 0 ? ` ${formatCount(funnel.closed)} yêu cầu đã đóng / huỷ vẫn tính ở bước đầu.` : ''}`}
        state={contractsLoading ? 'loading' : mySurveys.length === 0 ? 'empty' : 'ready'}
        emptyText="Bạn chưa nhận yêu cầu khảo sát nào."
        table={{
          caption: 'Phễu khách của bạn',
          columns: [{ label: 'Bước' }, { label: 'Yêu cầu', numeric: true }],
          rows: funnel.stages.map((s) => ({ key: s.key, cells: [s.label, formatCount(s.value)] })),
        }}
      >
        <FunnelChart
          ariaLabel="Phễu chuyển đổi từ yêu cầu đã nhận tới khách đã trả tiền"
          steps={funnel.stages.map((s, i) => ({ ...s, color: ORDINAL[i]! }))}
        />
      </ChartPanel>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ChartPanel
          title="Hợp đồng mới theo tháng"
          scope={`${MONTHS} tháng gần nhất`}
          description="Hợp đồng của khách bạn theo ngày tạo (giờ Việt Nam)."
          state={contractState === 'ready' && inWindow === 0 ? 'empty' : contractState}
          emptyText="Chưa có hợp đồng nào trong 6 tháng gần nhất."
          errorText={rateLimitedMessage(directory.error)}
          onRetry={() => void directory.refetch()}
          table={{
            caption: 'Hợp đồng mới theo tháng',
            columns: [{ label: 'Tháng' }, { label: 'Trả 30/70', numeric: true }, { label: 'Cách cũ', numeric: true }],
            rows: monthRows.map((r) => ({
              key: r.key,
              cells: [r.title, formatCount(r.values.plan ?? 0), formatCount(r.values.legacy ?? 0)],
            })),
          }}
        >
          <ColumnChart
            rows={monthRows}
            series={[
              { key: 'plan', label: 'Trả 30/70', color: SERIES[0] },
              { key: 'legacy', label: 'Trả 100% (cách cũ)', color: SERIES[2] },
            ]}
            height={220}
            ariaLabel="Biểu đồ cột số hợp đồng mới mỗi tháng"
          />
        </ChartPanel>

        <ChartPanel
          title="Hợp đồng theo trạng thái"
          scope="Hiện tại"
          description="Gói 30/70 theo chặng thanh toán, hợp đồng cũ theo trạng thái; số dưới tên là giá trị."
          state={contractState}
          emptyText="Chưa có hợp đồng nào từ yêu cầu của bạn."
          errorText={rateLimitedMessage(directory.error)}
          onRetry={() => void directory.refetch()}
          table={{
            caption: 'Hợp đồng theo trạng thái',
            columns: [
              { label: 'Trạng thái' },
              { label: 'Hợp đồng', numeric: true },
              { label: 'Giá trị', numeric: true },
            ],
            rows: [...groups.entries()].map(([key, b]) => ({
              key,
              cells: [groupLabel(key), formatCount(b.count), formatVndFull(b.amount)],
            })),
          }}
        >
          <DonutChart
            slices={slices}
            centerValue={formatCount(contracts.length)}
            centerLabel="hợp đồng"
            ariaLabel={`Biểu đồ tròn ${contracts.length} hợp đồng theo trạng thái`}
          />
        </ChartPanel>
      </div>
    </div>
  )
}
