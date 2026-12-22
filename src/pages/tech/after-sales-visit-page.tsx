import { useCallback, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Icon } from '@/components/common/stitch-ui/Icon'
import { Button, buttonClass } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { ProgressTracker, type TrackerNext, type TrackerStep } from '@/components/common/ui/progress-tracker'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { AssetIdentity } from '@/features/after-sales/AssetIdentity'
import { PhotoUpload } from '@/features/after-sales/PhotoUpload'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { ServiceItemList } from '@/features/after-sales/ServiceRequestParts'
import { ServicePhotos } from '@/features/after-sales/ServicePhotos'
import { requestKindLabel, visitPurposeLabel } from '@/features/after-sales/serviceDisplay'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import {
  awaitsAnswer,
  isAccepted,
  isOpen,
  startBlocker,
  technicianVisitMeta,
} from '@/features/after-sales/technicianVisitDisplay'
import {
  canAddSupplementary,
  canQuoteRepair,
  canReportInspection,
  canReportWork,
  quotableItems,
  REPLACEMENT_SALE_START_BLOCKED,
  onlyReplacementSaleLeft,
  repairMethodsOf,
  replacementSaleItems,
} from '@/features/after-sales/technicianVisitRules'
import { RepairQuotationDialog } from '@/features/after-sales/RepairQuotationDialog'
import { DamagedDevicesPanel } from '@/features/after-sales/DamagedDevicesPanel'
import { boughtReplacement, isOwnVisit } from '@/features/after-sales/damagedDeviceRules'
import { ServiceQuotationsOnSite } from '@/features/after-sales/ServiceOnSitePanel'
import { InspectionReportForm, WorkReportForm } from '@/features/after-sales/VisitReportForms'
import { OnSiteWaitPanel } from '@/features/after-sales/OnSiteWaitPanel'
import { SupplementaryItemDialog } from '@/features/after-sales/SupplementaryItemDialog'
import { VisitWarrantyPanel } from '@/features/after-sales/VisitWarrantyPanel'
import { DeviceCheckPanel } from '@/features/after-sales/DeviceCheckPanel'
import { TechPickupPanel } from '@/features/after-sales/TechPickupPanel'
import {
  offSiteItemIds,
  onSite,
  pickupAwaitingCustomer,
  repairedOffSiteItemIds,
  returnableItems,
} from '@/features/after-sales/pickupRules'
import { addressMapUrl } from '@/features/pre-surveys/preSurveyDisplay'
import { formatAppointmentStart } from '@/features/scheduling/schedulingDisplay'
import {
  useAbsenceMutation,
  useMyVisitQuery,
  usePickupReceiptsQuery,
  useRespondVisitMutation,
  useStartVisitMutation,
} from '@/hooks/useTechnicianAfterSales'
import { useWarrantyContextQuery } from '@/hooks/useStructuredAfterSales'
import { errorMessage, isApiError } from '@/services/api/errors'
import { getEvidenceUrl } from '@/services/technicianAfterSalesService'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'
import type { PickupReceiptView } from '@/types/res/equipmentPickupRes'

/** Tiêu đề khối có icon thương hiệu đứng trước */
function BlockTitle({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <span className="sv-title">
      <Icon name={icon} className="text-[20px]" />
      {children}
    </span>
  )
}

function trackerSteps(v: TechnicianVisitView): TrackerStep[] {
  const stage = awaitsAnswer(v) ? 0 : v.status === 'SCHEDULED' ? 1 : v.status === 'IN_PROGRESS' ? 2 : 3
  const state = (step: number): TrackerStep['state'] => (stage > step ? 'done' : stage === step ? 'current' : 'todo')
  return [
    { label: 'Nhận việc', state: state(0) },
    { label: 'Tới công trình', detail: formatAppointmentStart(v.startsAt), state: state(1) },
    { label: 'Làm và báo cáo', state: state(2) },
  ]
}

// Đỏ khi kỹ thuật viên phải làm ngay, xanh lá khi đã ổn
function nextStep(
  v: TechnicianVisitView,
  receipts: PickupReceiptView[],
  methods: Record<string, string | null>,
): TrackerNext | null {
  // Chưa nhận buổi hẹn: không nhắc ở đây, khối nhận / từ chối bên dưới đã đủ
  if (awaitsAnswer(v)) return null
  if (v.status === 'SCHEDULED') {
    const blocker = startBlocker(v)
    // Tới giờ hẹn thì không nhắc thêm: khối Bắt đầu bên dưới đã đủ
    return blocker ? { tone: 'ok', title: 'Đã nhận việc', body: blocker } : null
  }
  if (v.waitingOnSite)
    return {
      tone: 'info',
      title: 'Đang chờ tại công trình để bắt đầu làm',
      body: 'Hệ thống xét xong bảo hành từng hạng mục và khách trả phần phải trả thì bấm Bắt đầu làm. Không chờ được nữa thì kết thúc buổi bảo hành, bảo trì.',
      action: { label: 'Xem điều kiện', icon: 'visibility', target: 'visit-onsite' },
    }
  if (returnableItems(v, receipts).length > 0)
    return {
      tone: 'danger',
      title: 'Lắp lại thiết bị đã sửa xong',
      body: 'Gõ đúng serial trên tem và chụp ảnh khi lắp.',
      action: { label: 'Xem thiết bị', icon: 'build', target: 'visit-pickups' },
    }
  if (pickupAwaitingCustomer(receipts, v.visitId))
    return {
      tone: 'info',
      title: 'Chờ khách xác nhận phiếu nhận thiết bị',
      body: 'Khách xác nhận trên điện thoại hoặc web của họ, rồi bạn gửi báo cáo.',
      action: { label: 'Xem phiếu', icon: 'local_shipping', target: 'visit-pickups' },
    }
  // Buổi đã có ảnh (kể cả ảnh chụp lúc kiểm tra rồi bắt đầu làm) thì chỉ còn gửi báo cáo
  if (v.status === 'IN_PROGRESS' && v.evidence.length > 0)
    return { tone: 'danger', title: v.purpose === 'INSPECTION' ? 'Gửi kết quả kiểm tra' : 'Gửi báo cáo công việc' }
  // Chưa có ảnh thì không nhắc ở đây: khối Ảnh hiện trường bên dưới đã đủ
  if (v.status === 'IN_PROGRESS') return null
  // Có thiết bị khách mua thay thế: việc chưa xong, làm tiếp báo giá của lần mua (dùng biên bản khảo sát gốc, hợp đồng mới)
  if (v.status === 'REPORTED' && v.items.some((i) => boughtReplacement(i.workResult)))
    return {
      tone: 'danger',
      title: 'Đã gửi báo cáo. Làm tiếp mua thiết bị thay thế',
      body: 'Lập báo giá thiết bị thay thế (dùng biên bản khảo sát gốc, không khảo sát lại) rồi ghi khách đồng ý để có hợp đồng mới.',
      action: { label: 'Tới thiết bị hư hỏng', icon: 'shopping_cart', target: 'visit-damaged-devices' },
    }
  // Hệ thống chưa xét được bảo hành (thiếu mã lỗi, cách sửa hoặc bằng chứng): kỹ thuật viên của buổi sửa chẩn đoán rồi xét lại, cả
  // sau khi đã gửi báo cáo (backend chỉ cần yêu cầu chưa đóng). Chưa có kết quả thì chưa báo giá, chưa sửa, chưa mua thay thế được
  if (v.status === 'REPORTED' && v.items.some((i) => i.status === 'OPEN' && i.coverage === 'PENDING'))
    return {
      tone: 'danger',
      title: 'Đã gửi báo cáo. Bảo hành của hạng mục chưa xét xong',
      body: 'Hệ thống chưa xác định được ai trả chi phí vì còn thiếu thông tin. Xem lý do ở khối Bảo hành theo hợp đồng, sửa chẩn đoán (mã lỗi, cách sửa) rồi bấm Xét lại.',
      action: { label: 'Tới bảo hành', icon: 'verified_user', target: 'visit-warranty' },
    }
  // Buổi kiểm tra đã gửi kết quả mà không ở lại: thay thiết bị mới khách tự trả chưa được quyết định. Ghi hư hỏng rồi mời khách mua
  // ngay ở buổi này (backend dc7dc5a), không hẹn buổi sửa riêng
  if (v.status === 'REPORTED' && v.purpose === 'INSPECTION' && replacementSaleItems(v.items, methods).length > 0)
    return {
      tone: 'danger',
      title: 'Đã gửi báo cáo. Mời khách mua thiết bị thay thế',
      body: 'Thiết bị phải thay mới và khách tự trả. Ghi hư hỏng của thiết bị rồi hỏi khách: đồng ý thì mở mua theo hợp đồng mới, không đồng ý thì ghi lý do.',
      action: { label: 'Tới thiết bị hư hỏng', icon: 'report', target: 'visit-damaged-devices' },
    }
  if (v.status === 'REPORTED') return { tone: 'ok', title: 'Đã gửi báo cáo' }
  if (v.status === 'CUSTOMER_ABSENT')
    return { tone: 'neutral', title: 'Đã báo khách vắng', body: 'Quản lý sẽ hẹn lại.' }
  if (v.status === 'DECLINED') return { tone: 'neutral', title: 'Bạn đã từ chối buổi hẹn này' }
  return { tone: 'neutral', title: technicianVisitMeta(v).label }
}

function ActionPanel({
  visit,
  methods,
  onDecline,
  onAbsent,
}: {
  visit: TechnicianVisitView
  /** Cách sửa theo mã hạng mục */
  methods: Record<string, string | null>
  onDecline: () => void
  onAbsent: () => void
}) {
  const respond = useRespondVisitMutation()
  const start = useStartVisitMutation()
  const [error, setError] = useState<string | null>(null)
  const busy = respond.isPending || start.isPending

  async function run(action: () => Promise<unknown>, done: string) {
    setError(null)
    try {
      await action()
      toast.success(done)
    } catch (e) {
      const saleOnly =
        isApiError(e) && e.code === 'AFTER_SALES_PAYMENT_REQUIRED' && onlyReplacementSaleLeft(visit, methods)
      setError(saleOnly ? REPLACEMENT_SALE_START_BLOCKED : errorMessage(e))
    }
  }

  if (awaitsAnswer(visit))
    return (
      <Panel id="visit-action" className="scroll-mt-6">
        <PanelHeader title="Nhận việc" description={formatAppointmentStart(visit.startsAt)} />
        <PanelBody className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Button
              icon="assignment_turned_in"
              variant="primary"
              disabled={busy}
              onClick={() =>
                void run(
                  () => respond.mutateAsync({ visitId: visit.visitId, body: { accept: true } }),
                  'Đã nhận buổi hẹn.',
                )
              }
            >
              {respond.isPending ? 'Đang gửi…' : 'Nhận việc'}
            </Button>
            <Button icon="block" variant="danger" disabled={busy} onClick={onDecline}>
              Từ chối
            </Button>
          </div>
          {error && <Notice tone="danger">{error}</Notice>}
        </PanelBody>
      </Panel>
    )

  if (visit.status === 'SCHEDULED' && isAccepted(visit)) {
    const blocker = startBlocker(visit)
    return (
      <Panel id="visit-action" className="scroll-mt-6">
        <PanelHeader title="Bắt đầu" description={formatAppointmentStart(visit.startsAt)} />
        <PanelBody className="space-y-4">
          {blocker && <p className="text-body text-fg-2">{blocker}</p>}
          <div className="flex flex-wrap gap-3">
            <Button
              icon="play_arrow"
              variant="primary"
              disabled={busy || blocker !== null}
              onClick={() =>
                void run(() => start.mutateAsync({ visitId: visit.visitId, body: undefined }), 'Đã bắt đầu.')
              }
            >
              {start.isPending ? 'Đang gửi…' : 'Bắt đầu'}
            </Button>
            <Button icon="person_off" variant="warn" disabled={busy || blocker !== null} onClick={onAbsent}>
              Khách vắng
            </Button>
          </div>
          {error && <Notice tone="danger">{error}</Notice>}
        </PanelBody>
      </Panel>
    )
  }
  return null
}

// Một buổi hẹn bảo hành, sửa chữa, bảo trì của kỹ thuật viên: nhận / từ chối, bắt đầu, chụp ảnh, báo cáo
export function TechAfterSalesVisitPage() {
  const { id } = useParams()
  const query = useMyVisitQuery(id)
  const pickups = usePickupReceiptsQuery(id)
  // Cách sửa của hạng mục (view buổi hẹn không có): hạng mục thay thiết bị mới khách tự trả không báo giá ở đây
  const context = useWarrantyContextQuery(id)
  const methods = repairMethodsOf(context.data?.items)
  const receipts = pickups.data ?? []
  const respond = useRespondVisitMutation()
  const absence = useAbsenceMutation()
  const [dialog, setDialog] = useState<'decline' | 'absent' | 'supplementary' | 'quote' | null>(null)
  const getUrl = useCallback((evidenceId: string) => getEvidenceUrl(id ?? '', evidenceId), [id])
  usePageCrumb(query.data ? query.data.requestNumber : null)

  return (
    <QueryBoundary query={query}>
      {(v) => {
        const status = technicianVisitMeta(v)
        const next = nextStep(v, receipts, methods)
        const map = v.siteAddress ? addressMapUrl(v.siteAddress) : null
        return (
          <>
            <div className="sv-detail">
              <PageHeader
                meta={
                  <>
                    <span className="sv-pill" data-tone={next?.tone === 'danger' ? undefined : status.tone}>
                      <Badge tone={next?.tone === 'danger' ? 'neutral' : status.tone}>{status.label}</Badge>
                    </span>
                    <span className="sv-chip tnum">Mã {v.requestNumber}</span>
                  </>
                }
                title={
                  <>
                    {visitPurposeLabel(v.purpose)} <span className="tnum">{v.requestNumber}</span>
                  </>
                }
                description={requestKindLabel(v.requestKind)}
                actions={
                  map && (
                    <a className={buttonClass('secondary')} href={map} target="_blank" rel="noreferrer">
                      <Icon name="map" className="-ml-0.5 text-[20px]" />
                      Xem bản đồ
                      <span className="sr-only"> (mở tab mới)</span>
                    </a>
                  )
                }
              />

              <div className="sv-card">
                <ProgressTracker steps={trackerSteps(v)} next={next} title="Tình hình tiến độ công việc" />
              </div>

              <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
                <div className="min-w-0 space-y-6 lg:col-span-2">
                  <div className="sv-card">
                    <ActionPanel
                      visit={v}
                      methods={methods}
                      onDecline={() => setDialog('decline')}
                      onAbsent={() => setDialog('absent')}
                    />
                  </div>

                  {v.items.length > 0 && (
                    <div className="sv-card">
                      <Panel>
                        <PanelHeader title="Hạng mục" description={`${v.items.length} hạng mục`} />
                        <PanelBody className="space-y-4">
                          <ServiceItemList items={v.items} assets={v.assets} />
                          {canQuoteRepair(v, methods) && (
                            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                              <Button icon="request_quote" variant="soft" onClick={() => setDialog('quote')}>
                                Lập báo giá cho khách
                              </Button>
                              <span className="text-body text-fg-2">
                                {quotableItems(v.items, methods).length} hạng mục khách phải trả
                              </span>
                            </div>
                          )}
                        </PanelBody>
                      </Panel>
                    </div>
                  )}

                  {/* Thiết bị hư và mời khách mua thiết bị thay thế (9bff5a9); khối tự ẩn khi không có gì */}
                  <DamagedDevicesPanel visit={v} wrapperClassName="sv-card" />

                  {v.items.some((i) => i.quotationId) && (
                    <div className="sv-card">
                      <ServiceQuotationsOnSite visit={v} />
                    </div>
                  )}

                  {isOpen(v) && isAccepted(v) && (
                    <div className="sv-card">
                      <Panel id="visit-photos" className="scroll-mt-6">
                        <PanelHeader
                          title={<BlockTitle icon="photo_camera">Ảnh hiện trường</BlockTitle>}
                          description={
                            v.evidence.length > 0 ? `${v.evidence.length} ảnh` : 'Cần ít nhất 1 ảnh trước khi báo cáo'
                          }
                        />
                        <PanelBody className="space-y-4 border-t border-line pt-4">
                          <PhotoUpload visitId={v.visitId} />
                          <ServicePhotos photos={v.evidence} getUrl={getUrl} emptyText="Chưa có ảnh nào." />
                        </PanelBody>
                      </Panel>
                    </div>
                  )}

                  {v.waitingOnSite && (
                    <div className="sv-card">
                      <OnSiteWaitPanel visit={v} />
                    </div>
                  )}

                  <div className="sv-card empty:hidden">
                    <TechPickupPanel visit={v} receipts={receipts} />
                  </div>

                  {onSite(v) && (
                    <div className="sv-card">
                      <DeviceCheckPanel visit={v} />
                    </div>
                  )}

                  {/* Cả sau khi gửi báo cáo: hạng mục chưa xét xong bảo hành vẫn sửa chẩn đoán, xét lại được */}
                  {isOwnVisit(v) && (
                    <div className="sv-card empty:hidden">
                      <VisitWarrantyPanel visit={v} />
                    </div>
                  )}

                  {canReportInspection(v) && (
                    <div className="sv-card">
                      <Panel>
                        <PanelHeader title={<BlockTitle icon="fact_check">Kết quả kiểm tra</BlockTitle>} />
                        <PanelBody>
                          <InspectionReportForm visit={v} />
                        </PanelBody>
                      </Panel>
                    </div>
                  )}

                  {canReportWork(v) && (
                    <div className="sv-card">
                      <Panel>
                        <PanelHeader title={<BlockTitle icon="description">Báo cáo công việc</BlockTitle>} />
                        <PanelBody>
                          <WorkReportForm
                            visit={v}
                            offSite={offSiteItemIds(receipts)}
                            repairedOffSite={repairedOffSiteItemIds(receipts)}
                            blocked={pickupAwaitingCustomer(receipts, v.visitId)}
                          />
                        </PanelBody>
                      </Panel>
                    </div>
                  )}

                  {canAddSupplementary(v) && (
                    <div className="sv-card">
                      <Panel>
                        <PanelHeader
                          title="Hạng mục phát sinh"
                          description="Lỗi khác thấy khi đang sửa: hệ thống xét bảo hành trước khi bạn làm"
                        />
                        <PanelBody>
                          <Button icon="add" variant="soft" onClick={() => setDialog('supplementary')}>
                            Báo hạng mục phát sinh
                          </Button>
                        </PanelBody>
                      </Panel>
                    </div>
                  )}

                  <section aria-label="Thông tin buổi hẹn" className="sv-card space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="sv-title text-title font-semibold">
                        <Icon name="event_note" className="text-[20px]" />
                        Thông tin buổi hẹn
                      </h2>
                      <span className="sv-chip tnum">Mã: {v.requestNumber}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 rounded-container border border-line bg-surface-2 p-4">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ok-soft text-ok">
                        <Icon name="schedule" className="text-[20px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-meta text-fg-3">Thời gian bắt đầu</p>
                        <p className="tnum text-body font-bold text-fg">{formatAppointmentStart(v.startsAt)}</p>
                      </div>
                    </div>

                    {v.siteAddress && (
                      <div className="flex items-start gap-3 rounded-container border border-line bg-surface-2 p-4">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-info-soft text-info">
                          <Icon name="location_on" className="text-[20px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-meta text-fg-3">Địa chỉ chi tiết</p>
                          {map ? (
                            <a href={map} target="_blank" rel="noreferrer" className="ui-link font-bold">
                              {v.siteAddress}
                              <span className="sr-only"> (mở tab mới)</span>
                            </a>
                          ) : (
                            <p className="text-body font-bold text-fg">{v.siteAddress}</p>
                          )}
                        </div>
                      </div>
                    )}

                    {v.description && (
                      <div className="rounded-container border border-line bg-surface-2 p-4">
                        <p className="sv-label text-meta font-semibold">Mô tả từ khách hàng</p>
                        <p className="mt-1 text-body whitespace-pre-line text-fg">{v.description}</p>
                      </div>
                    )}
                  </section>

                  {!isOpen(v) && v.evidence.length > 0 && (
                    <div className="sv-card">
                      <Panel>
                        <PanelHeader
                          title={<BlockTitle icon="photo_camera">Ảnh hiện trường</BlockTitle>}
                          description={`${v.evidence.length} ảnh`}
                        />
                        <PanelBody>
                          <ServicePhotos photos={v.evidence} getUrl={getUrl} emptyText="Chưa có ảnh nào." />
                        </PanelBody>
                      </Panel>
                    </div>
                  )}
                </div>

                {v.assets.length > 0 && (
                  <aside aria-label="Thiết bị của công trình" className="sv-card min-w-0 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="sv-title text-title font-semibold">
                        <Icon name="memory" className="text-[20px]" />
                        Thiết bị của công trình
                      </h2>
                      <span className="sv-chip tnum">{v.assets.length}</span>
                    </div>
                    <ul className="space-y-3 border-t border-line pt-4">
                      {v.assets.map((asset) => (
                        <li key={asset.assetId} className="rounded-container border border-line p-3">
                          <p className="text-body font-bold text-fg">
                            {assetTypeLabel(asset.assetType)} {asset.manufacturer} {asset.model}
                          </p>
                          <p className="mt-0.5 text-meta text-fg-2">
                            <AssetIdentity asset={asset} />
                          </p>
                          {asset.positionCode && (
                            <span className="sv-tag mt-2" data-tone="neutral">
                              Vị trí: {asset.positionCode}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </aside>
                )}
              </div>
            </div>

            <ReasonDialog
              open={dialog === 'decline'}
              title="Từ chối buổi hẹn?"
              description="Quản lý sẽ xếp người khác."
              submitLabel="Từ chối"
              icon="block"
              variant="danger"
              onSubmit={async (reason) => {
                await respond.mutateAsync({ visitId: v.visitId, body: { accept: false, reason } })
                toast.success('Đã từ chối buổi hẹn.')
              }}
              onClose={() => setDialog(null)}
            />
            <SupplementaryItemDialog visit={v} open={dialog === 'supplementary'} onClose={() => setDialog(null)} />
            {dialog === 'quote' && <RepairQuotationDialog visit={v} onClose={() => setDialog(null)} />}
            <ReasonDialog
              open={dialog === 'absent'}
              title="Báo khách vắng?"
              description="Không tính tiền buổi này. Quản lý sẽ hẹn lại với khách."
              label="Chuyện gì đã xảy ra"
              submitLabel="Gửi"
              icon="person_off"
              variant="warn"
              onSubmit={async (note) => {
                await absence.mutateAsync({ visitId: v.visitId, body: { note } })
                toast.success('Đã báo khách vắng.')
              }}
              onClose={() => setDialog(null)}
            />
          </>
        )
      }}
    </QueryBoundary>
  )
}
