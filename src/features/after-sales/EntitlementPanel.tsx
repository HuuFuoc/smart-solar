import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { DiagnosisReview } from '@/features/after-sales/DiagnosisReview'
import { pendingItems } from '@/features/after-sales/serviceDisplay'
import { entitlementOutcomeMeta, isStructured, missingInformationText } from '@/features/after-sales/structuredRules'
import { useDiagnosisQuery, useReevaluateEntitlementMutation } from '@/hooks/useStructuredAfterSales'
import { errorMessage } from '@/services/api/errors'
import type { ServiceRequestView } from '@/types/res/customerAfterSalesRes'

// Xét quyền bảo hành tự động (backend c8fd08f): kỹ thuật viên gửi chẩn đoán, hệ thống tự quyết từng hạng mục, quản lý
// không duyệt bảo hành hay đổi mới. Khối này cho quản lý, quản trị thấy hạng mục nào còn chờ gì. Quản lý chạy lại việc xét (yêu
// cầu chờ từ trước 14/12, hoặc sau khi ghi ngày kích hoạt bảo hành), sửa một thông tin trước khi chốt (bắt buộc kèm ảnh, có ghi
// lịch sử) hoặc yêu cầu kỹ thuật viên sửa chẩn đoán. Không có nút nào cấp bảo hành

export function EntitlementPanel({ request, canAct }: { request: ServiceRequestView; canAct: boolean }) {
  const diagnosis = useDiagnosisQuery(request.requestId)
  const reevaluate = useReevaluateEntitlementMutation(request.requestId)
  const items = pendingItems(request)
  if (items.length === 0) return null

  async function run() {
    try {
      const outcomes = await reevaluate.mutateAsync(undefined)
      const decided = outcomes.filter((o) => o.outcome === 'DECIDED').length
      toast.success(
        decided > 0
          ? `Đã xét lại: ${decided}/${outcomes.length} hạng mục đã có kết quả.`
          : 'Đã xét lại: các hạng mục vẫn còn thiếu thông tin.',
      )
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <Panel id="entitlement" className="scroll-mt-6">
      <PanelHeader
        title="Đang đánh giá bảo hành"
        description={`${items.length} hạng mục chưa có kết quả`}
        action={
          canAct && (
            <Button icon="refresh" size="sm" variant="soft" disabled={reevaluate.isPending} onClick={() => void run()}>
              {reevaluate.isPending ? 'Đang xét lại…' : 'Xét lại'}
            </Button>
          )
        }
      />
      <PanelBody className="space-y-4">
        <p className="text-body text-fg-2">
          Hệ thống tự xét bảo hành từ chẩn đoán kỹ thuật viên gửi; quản lý không duyệt bảo hành. Chỉ chờ khi thiếu dữ
          liệu thật.
        </p>
        {diagnosis.isError && <Notice tone="danger">{errorMessage(diagnosis.error)}</Notice>}
        <ul className="divide-y divide-line">
          {items.map((item) => {
            const structured = diagnosis.data?.find((d) => d.itemId === item.itemId)
            const outcome = entitlementOutcomeMeta(structured?.entitlementOutcome ?? item.entitlementOutcome)
            const missing = structured?.missingInformation ?? []
            return (
              <li key={item.itemId} className="space-y-3 py-4 first:pt-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-title font-semibold text-fg">{item.description}</p>
                  {outcome && <Badge tone="info">{outcome.label}</Badge>}
                </div>
                {outcome?.who && <p className="text-body text-fg-2">{outcome.who}</p>}
                {missing.length > 0 && (
                  <div>
                    <p className="text-meta font-medium text-fg">Còn thiếu</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-body text-fg-2">
                      {missing.map((m) => (
                        <li key={m}>{missingInformationText(m)}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {structured && isStructured(structured) && (
                  <DiagnosisReview request={request} diagnosis={structured} canAct={canAct} />
                )}
              </li>
            )
          })}
        </ul>
      </PanelBody>
    </Panel>
  )
}
