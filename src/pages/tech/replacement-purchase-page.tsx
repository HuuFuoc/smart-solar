import { useParams, useSearchParams } from 'react-router'
import { Badge } from '@/components/common/ui/badge'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { ReplacementPurchaseFacts } from '@/features/after-sales/ReplacementPurchaseFacts'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import { TechnicianQuotationPanel } from '@/features/quotations/TechnicianQuotationPanel'
import { useDamagedDevicesQuery, usePickupReceiptsQuery } from '@/hooks/useTechnicianAfterSales'
import { ROUTES, withId } from '@/routes/paths'

// Mua thiết bị thay thế (backend dc7dc5a): lần mua mới không có lịch khảo sát và không khảo sát lại. Biên bản khảo sát của công trình hiện
// hữu được dùng lại ngay khi mở, yêu cầu khảo sát của lần mua đã hoàn thành, nên kỹ thuật viên vào thẳng giỏ báo giá bằng mã yêu cầu khảo
// sát. Giỏ báo giá là khối có sẵn của luồng lắp đặt (chỉ thiết bị thay thế, công lắp và chi phí liên quan, không bán gói kèm); sau đó đi
// đúng luồng 2: khách đồng ý, khách ký, quản lý ký, cọc 30%, lắp đặt, nghiệm thu, thanh toán 70%. Kết luận lắp được của biên bản gốc do
// backend giữ (không dùng lại được thì lần mua không mở), nên web không tự chặn giỏ theo kết luận

export function TechReplacementPurchasePage() {
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  // Buổi hẹn đã mở lần mua: để quay lại và đọc thông tin lần mua của thiết bị; mở thẳng đường dẫn thì chỉ có báo giá
  const visitId = search.get('buoi')
  const devices = useDamagedDevicesQuery(visitId ?? '', Boolean(visitId))
  // Lần mua mở từ buổi trả thiết bị nằm trên phiếu nhận, không nằm trong danh sách thiết bị hư
  const pickups = usePickupReceiptsQuery(visitId ?? undefined)
  const device = devices.data?.find((d) => d.replacementPurchase?.surveyRequestId === id)
  const pickupItem = pickups.data?.flatMap((r) => r.items).find((i) => i.replacementPurchase?.surveyRequestId === id)
  const purchase = device?.replacementPurchase ?? pickupItem?.replacementPurchase ?? null
  const serial = device?.serialNumber ?? pickupItem?.originalSerialNumber ?? null
  const name = device ? `${assetTypeLabel(device.assetType)} ${device.manufacturer} ${device.model}` : null
  usePageCrumb(name ?? 'Mua thiết bị thay thế')

  return (
    <div className="space-y-6">
      <PageHeader
        back={
          visitId
            ? { to: withId(ROUTES.tech.afterSalesVisit, visitId), label: 'Về buổi hẹn' }
            : { to: ROUTES.tech.afterSales, label: 'Về danh sách buổi hẹn' }
        }
        meta={<Badge tone="info">Mua thiết bị thay thế</Badge>}
        title={name ?? 'Mua thiết bị thay thế'}
        description={serial ? <span className="tnum">Thiết bị cũ serial {serial}</span> : undefined}
      />

      <Notice tone="info" title="Không khảo sát lại">
        Báo giá dùng biên bản khảo sát của hệ thống hiện hữu. Giỏ chỉ gồm thiết bị thay thế, công lắp và chi phí liên
        quan; khách trả đủ giá, bảo hành và gói thiên tai không hỗ trợ thiết bị mới. Thiết bị cũ chỉ thành Đã thay khi
        khách nghiệm thu thiết bị mới.
      </Notice>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Panel raised>
            <TechnicianQuotationPanel surveyRequestId={id} feasibility={undefined} replacementPurchase />
          </Panel>
        </div>
        {purchase && (
          <div className="min-w-0">
            <Panel>
              <PanelHeader title="Lần mua" />
              <PanelBody>
                <ReplacementPurchaseFacts
                  purchase={purchase}
                  viewer="staff"
                  contractHref={(contractId) => withId(ROUTES.tech.contract, contractId)}
                />
              </PanelBody>
            </Panel>
          </div>
        )}
      </div>
    </div>
  )
}
