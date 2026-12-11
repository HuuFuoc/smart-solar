import { Badge } from '@/components/common/ui/badge'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { formatDurationMonths } from '@/features/after-sales/afterSalesDisplay'
import { PreSurveyEstimateFacts } from '@/features/contract-review/PreSurveyEstimate'
import { SurveyConclusion } from '@/features/contract-review/SurveyConclusion'
import { WarrantySchedule } from '@/features/contract-review/WarrantySchedule'
import { supplementRows } from '@/features/contract-review/reviewDisplay'
import { readContractSnapshot } from '@/features/payment-plan/contractSnapshot'
import { Facts } from '@/features/pre-surveys/Facts'
import { formatQuantity, lineIdentity } from '@/features/quotations/quotationDisplay'
import type {
  ApprovedConfigurationView,
  ContractTechnicalReviewView,
  PreSurveyEstimateView,
  SigningContentView,
  SurveyConclusionView,
} from '@/types/res/contractSigningRes'
import type { ContractWarrantyItemView } from '@/types/res/warrantyRes'
import { formatMoney } from '@/utils/format'

// Nội dung hợp đồng để duyệt và để ký: vẽ đúng dữ liệu backend trả, không tự dựng lại hay tự tính. Khi có nội dung đã khoá để ký thì
// dùng nội dung đó

export type ContractContentData = {
  customer: unknown
  pricing: unknown
  currency: string
  totalAmount: number
  installationTotal: number | null
  servicePackagesTotal: number | null
  installationWarrantyMonths: number | null
  payments: { sequence: number; kind: string; amount: number }[]
  survey: SurveyConclusionView | null
  estimate: PreSurveyEstimateView | null
  configuration: ApprovedConfigurationView | null
  warranty: ContractWarrantyItemView[]
  terms: string | null
  supplement: unknown
}

export const contentOfReview = (c: ContractTechnicalReviewView): ContractContentData => ({
  ...c,
  payments: c.paymentTerms,
  survey: c.technicalSurvey,
  estimate: c.estimatedProduction,
  configuration: c.approvedConfiguration,
  warranty: c.warrantySchedule.items,
})

export const contentOfSigning = (c: SigningContentView): ContractContentData => ({
  ...c,
  payments: c.paymentObligations,
  survey: c.technicalSurvey,
  estimate: c.estimatedProduction,
  warranty: c.warrantySchedule,
})

export function ContractContent({ content: c }: { content: ContractContentData }) {
  const s = readContractSnapshot(c.pricing, c.customer)
  const money = (amount: number | null) => (amount === null ? '—' : formatMoney(amount, c.currency))
  const supplement = supplementRows(c.supplement)
  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader title="Khách hàng và công trình" />
        <Facts
          items={[
            { k: 'Khách hàng', v: s.customer.name ?? '—' },
            { k: 'Điện thoại', v: s.customer.phone ?? '—' },
            { k: 'Công trình', v: s.customer.propertyName ?? '—' },
            { k: 'Địa chỉ', v: s.customer.address ?? '—' },
            ...supplement.map((r) => ({ k: r.label, v: r.value })),
          ]}
        />
      </Panel>

      <Panel>
        <PanelHeader title="Cấu hình và giá trị" />
        {c.configuration && (
          <Facts
            className="mb-4"
            items={[
              { k: 'Số tấm pin', v: `${c.configuration.panelQuantity.toLocaleString('vi-VN')} tấm` },
              {
                k: 'Công suất hệ thống',
                v:
                  c.configuration.systemCapacityKwp === null
                    ? '—'
                    : `${c.configuration.systemCapacityKwp.toLocaleString('vi-VN')} kWp`,
              },
            ]}
          />
        )}
        {s.lines.length > 0 && (
          <Table stack>
            <thead>
              <tr>
                <Th>Hạng mục</Th>
                <Th className="text-right">Số lượng</Th>
                <Th className="text-right">Đơn giá</Th>
                <Th className="text-right">Thành tiền</Th>
              </tr>
            </thead>
            <tbody>
              {s.lines.map((l, i) => (
                <Tr key={`${l.lineNumber ?? i}-${l.sku ?? l.name}`}>
                  <Td label="Hạng mục">
                    <span className="text-fg">{l.name}</span>
                    {lineIdentity(l) && <p className="text-meta text-fg-2">{lineIdentity(l)}</p>}
                  </Td>
                  <Td label="Số lượng" className="tnum lg:text-right">
                    {l.quantity === null ? '—' : formatQuantity(l.quantity)}
                    {l.unit && ` ${l.unit}`}
                  </Td>
                  <Td label="Đơn giá" className="tnum lg:text-right">
                    {money(l.unitPrice)}
                  </Td>
                  <Td label="Thành tiền" className="tnum text-fg lg:text-right">
                    {money(l.lineTotal)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        <Facts
          className="mt-4"
          items={[
            ...(c.installationTotal !== null ? [{ k: 'Lắp đặt', v: money(c.installationTotal) }] : []),
            ...(c.servicePackagesTotal ? [{ k: 'Gói dịch vụ đi kèm', v: money(c.servicePackagesTotal) }] : []),
            { k: 'Tổng giá trị hợp đồng', v: money(c.totalAmount) },
            ...c.payments.map((p) => ({ k: `Đợt ${p.sequence}`, v: money(p.amount) })),
          ]}
        />
      </Panel>

      <Panel>
        <PanelHeader title="Kết luận khảo sát" />
        <SurveyConclusion survey={c.survey} />
      </Panel>

      {c.estimate && (
        <Panel>
          <PanelHeader title="Sản lượng ước tính lúc đánh giá sơ bộ" />
          <PreSurveyEstimateFacts estimate={c.estimate} />
        </Panel>
      )}

      <Panel>
        <PanelHeader
          title="Bảo hành"
          action={
            c.installationWarrantyMonths ? (
              <Badge>Thi công: {formatDurationMonths(c.installationWarrantyMonths)}</Badge>
            ) : undefined
          }
        />
        <WarrantySchedule items={c.warranty} />
      </Panel>

      <Panel>
        <PanelHeader title="Điều khoản" />
        {c.terms ? (
          <div className="max-h-96 overflow-y-auto text-body whitespace-pre-line text-fg-2">{c.terms}</div>
        ) : (
          <Notice>Hợp đồng không ghi điều khoản riêng.</Notice>
        )}
      </Panel>
    </div>
  )
}
