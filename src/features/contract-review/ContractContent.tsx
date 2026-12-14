import { Badge } from '@/components/common/ui/badge'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { formatDurationMonths } from '@/features/after-sales/afterSalesDisplay'
import { PreSurveyEstimateFacts } from '@/features/contract-review/PreSurveyEstimate'
import { SurveyConclusion } from '@/features/contract-review/SurveyConclusion'
import { WarrantySchedule } from '@/features/contract-review/WarrantySchedule'
import {
  IDENTITY_NUMBER_LABEL,
  contractIdentityNumber,
  paymentDueText,
  paymentObligationLabel,
} from '@/features/contract-review/reviewDisplay'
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
import type { ContractServicePackageView } from '@/types/res/paymentPlanRes'
import type { ContractWarrantyItemView } from '@/types/res/warrantyRes'
import { formatMoney } from '@/utils/format'
import { TermsText } from '@/features/contracts/TermsText'

// Nội dung hợp đồng để duyệt và để ký: vẽ đúng dữ liệu backend trả, không tự dựng lại hay tự tính. Khi có nội dung đã khoá để ký thì
// dùng nội dung đó. Tách riêng khách hàng, thiết bị, bảo hành, điều khoản thanh toán; hạn trả từng đợt là câu backend soạn (`dueText`,
// backend eaea35b), nội dung cũ không có thì dẫn về điều khoản. Không in mã băm, phiên bản duyệt hay mã kỹ thuật

export type ContractContentData = {
  customer: unknown
  pricing: unknown
  currency: string
  totalAmount: number
  installationTotal: number | null
  servicePackagesTotal: number | null
  installationWarrantyMonths: number | null
  payments: { sequence: number; kind: string; amount: number; dueText?: string | null }[]
  /** Nội dung đã khoá để ký (hai bên ký đúng bản này) */
  frozen: boolean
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
  frozen: false,
  survey: c.technicalSurvey,
  estimate: c.estimatedProduction,
  configuration: c.approvedConfiguration,
  warranty: c.warrantySchedule.items,
})

export const contentOfSigning = (c: SigningContentView): ContractContentData => ({
  ...c,
  payments: c.paymentObligations,
  frozen: true,
  survey: c.technicalSurvey,
  estimate: c.estimatedProduction,
  warranty: c.warrantySchedule,
})

export function ContractContent({
  content: c,
  packages,
  viewer,
}: {
  content: ContractContentData
  /** Gói dịch vụ đi kèm hợp đồng, để bảng bảo hành ghi tấm pin đã mua gói hay chưa */
  packages?: ContractServicePackageView[] | null
  viewer?: 'staff' | 'customer'
}) {
  const s = readContractSnapshot(c.pricing, c.customer)
  const money = (amount: number | null) => (amount === null ? '—' : formatMoney(amount, c.currency))
  const identity = contractIdentityNumber(c.supplement)
  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader title="Khách hàng và công trình" />
        <Facts
          items={[
            { k: 'Khách hàng', v: s.customer.name ?? '—' },
            ...(identity ? [{ k: IDENTITY_NUMBER_LABEL, v: <span className="tnum">{identity}</span> }] : []),
            { k: 'Điện thoại', v: s.customer.phone ?? '—' },
            { k: 'Công trình', v: s.customer.propertyName ?? '—' },
            { k: 'Địa chỉ', v: s.customer.address ?? '—' },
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
          ]}
        />
      </Panel>

      {c.payments.length > 0 && (
        <Panel>
          <PanelHeader title="Điều khoản thanh toán" />
          <Table stack>
            <thead>
              <tr>
                <Th>Đợt</Th>
                <Th className="text-right">Số tiền</Th>
                <Th>Thời hạn thanh toán</Th>
              </tr>
            </thead>
            <tbody>
              {c.payments.map((p) => (
                <Tr key={p.sequence}>
                  <Td label="Đợt">
                    <span className="text-fg">{paymentObligationLabel(p)}</span>
                  </Td>
                  <Td label="Số tiền" className="tnum text-fg lg:text-right">
                    {money(p.amount)}
                  </Td>
                  <Td label="Thời hạn thanh toán">{paymentDueText(p, c.frozen)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}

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
        <WarrantySchedule items={c.warranty} packages={packages} viewer={viewer} />
      </Panel>

      <Panel>
        <PanelHeader title="Điều khoản" />
        {c.terms ? (
          // Toàn văn hợp đồng do máy chủ soạn (ĐIỀU 1–10), không giới hạn độ dài; hiện đúng chữ, không tự soạn lại
          <TermsText text={c.terms} />
        ) : (
          <Notice>Hợp đồng không ghi điều khoản riêng.</Notice>
        )}
      </Panel>
    </div>
  )
}
