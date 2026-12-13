import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import type { TrackerNext, TrackerStep } from '@/components/common/ui/progress-tracker'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { FaultReportFlow } from '@/features/after-sales/FaultReportFlow'
import { ProjectAfterSalesPanel } from '@/features/after-sales/ProjectAfterSalesPanel'
import { CalloutCard, CardHeading, ContractCard, StepsCard } from '@/features/contracts/CustomerContractCards'
import { goToBlock } from '@/features/contracts/goToBlock'
import { CustomerAcceptancePanel } from '@/features/installations/CustomerAcceptancePanel'
import { EnergyEstimatePanel } from '@/features/installations/EnergyEstimatePanel'
import { CustomerIotPanel } from '@/features/iot/CustomerIotPanel'
import { EquipmentDifferences } from '@/features/installations/EquipmentDifferences'
import { EvidenceGallery } from '@/features/installations/EvidenceGallery'
import {
  acceptanceDecisionMeta,
  assetTypeLabel,
  assetUnits,
  deciderLabel,
  formatDateOnly,
  formatInstallationWindow,
  formatWarrantyMonths,
  installationStatusMeta,
  pendingAcceptance,
} from '@/features/installations/installationDisplay'
import { ProjectBalanceNotice } from '@/features/payment-plan/ProjectBalanceNotice'
import { shortCode } from '@/features/pre-surveys/preSurveyDisplay'
import { formatMoment, vnDate } from '@/features/scheduling/schedulingDisplay'
import {
  useEnergyMonitoringQuery,
  useEvidenceUrlFetcher,
  useHandoverQuery,
  useInstallationEvidenceQuery,
  useMyInstallationQuery,
} from '@/hooks/useCustomerInstallations'
import { useWarrantyQuery } from '@/hooks/useCustomerServiceRequests'
import { ROUTES, withId } from '@/routes/paths'
import type {
  AcceptanceView,
  AssetView,
  HandoverAssetView,
  InstallationCustomerView,
} from '@/types/res/customerInstallationsRes'

// Bước khách thấy: xếp kỹ thuật viên → lắp đặt (kể cả sửa lại) → nghiệm thu → bàn giao
const STAGE: Record<string, number> = {
  PENDING_ASSIGNMENT: 0,
  PENDING_TECHNICIAN_ACCEPTANCE: 0,
  SCHEDULED: 1,
  IN_PROGRESS: 1,
  REWORK_REQUIRED: 1,
  PENDING_CUSTOMER_ACCEPTANCE: 2,
  COMPLETED: 3,
}

function stepState(stage: number, step: number): TrackerStep['state'] {
  if (stage > step) return 'done'
  return stage === step ? 'current' : 'todo'
}

function trackerSteps(p: InstallationCustomerView): TrackerStep[] {
  // Đã huỷ: không bước nào đang chạy
  const stage = STAGE[p.status] ?? -1
  const range = formatInstallationWindow(p.scheduledStartsAt, p.scheduledEndsAt)
  return [
    { label: 'Xếp kỹ thuật viên', detail: p.technicianName ?? undefined, state: stepState(stage, 0) },
    {
      label: p.status === 'REWORK_REQUIRED' ? 'Sửa lại' : 'Lắp đặt',
      detail: p.startedAt ? `Bắt đầu ${formatMoment(p.startedAt)}` : (range ?? undefined),
      state: stepState(stage, 1),
    },
    {
      label: 'Nghiệm thu',
      detail: p.acceptanceRequestedAt ? `Báo cáo ${formatMoment(p.acceptanceRequestedAt)}` : undefined,
      state: stepState(stage, 2),
    },
    {
      label: 'Bàn giao',
      detail: p.handoverAt ? formatMoment(p.handoverAt) : undefined,
      state: p.status === 'COMPLETED' ? 'done' : 'todo',
    },
  ]
}

/** Lần sửa lại gần nhất, để nói cho khách biết kỹ thuật viên đang sửa gì */
function lastRework(p: InstallationCustomerView) {
  return [...p.acceptances].reverse().find((a) => a.decision === 'REWORK_REQUESTED') ?? null
}

// Việc của khách là nghiệm thu (đỏ); còn lại xanh dương khi chờ người khác, xanh lá khi đã ổn
function nextStep(p: InstallationCustomerView): TrackerNext {
  const range = formatInstallationWindow(p.scheduledStartsAt, p.scheduledEndsAt)
  switch (p.status) {
    case 'PENDING_ASSIGNMENT':
      return {
        tone: 'info',
        title: 'Smart Solar đang xếp kỹ thuật viên',
        body: 'Lịch lắp đặt và tên kỹ thuật viên hiện ở đây khi có người nhận việc.',
      }
    case 'PENDING_TECHNICIAN_ACCEPTANCE':
      return {
        tone: 'info',
        title: 'Chờ kỹ thuật viên nhận việc',
        body: range ? `Lịch dự kiến: ${range}.` : undefined,
      }
    case 'SCHEDULED':
      return {
        tone: 'ok',
        title: `${p.technicianName ?? 'Kỹ thuật viên'} sẽ lắp đặt tại công trình`,
        body: range ?? undefined,
      }
    case 'IN_PROGRESS':
      return {
        tone: 'info',
        title: 'Đang lắp đặt',
        body: 'Xong việc, kỹ thuật viên gửi báo cáo hoàn thành để bạn nghiệm thu.',
      }
    case 'PENDING_CUSTOMER_ACCEPTANCE':
      return {
        tone: 'danger',
        title: 'Nghiệm thu công trình',
        body: 'Kỹ thuật viên đã báo cáo hoàn thành. Kiểm tra rồi nghiệm thu, hoặc yêu cầu làm lại kèm lý do.',
        action: { label: 'Xem báo cáo', icon: 'visibility', target: 'completion' },
      }
    case 'REWORK_REQUIRED': {
      const rework = lastRework(p)
      return {
        tone: 'info',
        title: 'Kỹ thuật viên đang sửa lại',
        body:
          rework?.decidedBy === 'STAFF'
            ? 'Quản lý đã trả báo cáo về để kỹ thuật viên bổ sung. Sửa xong bạn nghiệm thu lại.'
            : 'Bạn đã yêu cầu làm lại. Sửa xong, kỹ thuật viên gửi báo cáo mới để bạn nghiệm thu lại.',
      }
    }
    case 'COMPLETED':
      return {
        tone: 'ok',
        title: 'Công trình đã bàn giao',
        body: (
          <>
            Thiết bị có vấn đề hoặc cần bảo trì thì gửi yêu cầu ở mục{' '}
            <Link to={ROUTES.customer.afterSales} className="font-medium text-accent-fg underline underline-offset-4">
              Bảo hành, sửa chữa
            </Link>
            .
          </>
        ),
      }
    case 'CANCELLED':
      return {
        tone: 'neutral',
        title: 'Công trình đã huỷ',
        body: 'Liên hệ bộ phận kinh doanh nếu bạn cần biết thêm.',
      }
    default:
      return { tone: 'neutral', title: installationStatusMeta(p.status, 'customer').label }
  }
}

/** Thiết bị lắp khác hợp đồng (9b9a1c5): không ai duyệt thay được, Smart Solar lắp lại đúng thiết bị đã ký. Lần duyệt cũ chỉ để xem */
function SubstitutionNotice({ project: p }: { project: InstallationCustomerView }) {
  const equipment = p.equipment
  if (equipment?.status === 'CONTRACT_MISMATCH')
    return (
      <Notice tone="info" title="Thiết bị đã lắp khác hợp đồng">
        Smart Solar sẽ lắp đúng thiết bị đã ký trong hợp đồng; bạn nghiệm thu được sau khi thiết bị khớp hợp đồng.
      </Notice>
    )
  if (equipment?.status !== 'SUBSTITUTION_APPROVED' || equipment.differences.length === 0) return null
  return (
    <div className="space-y-3">
      <Notice tone="warn" title="Thiết bị đã lắp khác hợp đồng, Smart Solar đã duyệt">
        {equipment.managerApproval?.reason && (
          <span className="whitespace-pre-line">Lý do: {equipment.managerApproval.reason}</span>
        )}
      </Notice>
      <EquipmentDifferences items={equipment.differences} />
    </div>
  )
}

function EvidencePanel({ projectId }: { projectId: string }) {
  const evidence = useInstallationEvidenceQuery(projectId)
  const getUrl = useEvidenceUrlFetcher(projectId)
  return (
    <Panel>
      <PanelHeader
        title="Ảnh thi công"
        description={evidence.data && evidence.data.length > 0 ? `${evidence.data.length} ảnh` : undefined}
      />
      <PanelBody>
        {evidence.isPending ? (
          <Skeleton className="h-40" />
        ) : evidence.data === undefined ? (
          <ErrorState
            title="Không tải được ảnh thi công."
            message={evidence.error?.message}
            onRetry={() => void evidence.refetch()}
          />
        ) : (
          <EvidenceGallery items={evidence.data} getUrl={getUrl} emptyText="Kỹ thuật viên chưa gửi ảnh thi công." />
        )}
      </PanelBody>
    </Panel>
  )
}

/**
 * Bảng thiết bị trong khung. Đã bàn giao thì thêm cột hạn bảo hành của hãng đã xác nhận (`warrantyOf`), không dùng ngày backend
 * tự tính từ ngày bàn giao vì khác với hạn ở khối bảo hành
 */
function AssetTable({
  assets,
  warrantyOf,
}: {
  assets: (AssetView | HandoverAssetView)[]
  warrantyOf?: (asset: AssetView | HandoverAssetView) => string
}) {
  return (
    <div className="ct-table ct-table-plain">
      <Table stack="xl">
        <thead>
          <tr>
            <Th>Thiết bị</Th>
            <Th>Hãng, model</Th>
            <Th>Serial</Th>
            <Th className="text-right">Số lượng</Th>
            <Th>Bảo hành</Th>
            {warrantyOf && <Th>Bảo hành hãng đến</Th>}
          </tr>
        </thead>
        <tbody>
          {assets.map((a, i) => (
            // Dòng của biên bản bàn giao không có mã nên dùng thứ tự
            <Tr key={'assetId' in a ? a.assetId : i}>
              <Td label="Thiết bị" className="font-semibold text-fg">
                {assetTypeLabel(a.assetType)}
              </Td>
              <Td label="Hãng, model">
                {a.manufacturer} {a.model}
              </Td>
              <Td label="Serial" className="tnum">
                {a.serialNumber ?? <span className="text-fg-3">Chưa có</span>}
              </Td>
              <Td label="Số lượng" className="tnum xl:text-right">
                {a.quantity.toLocaleString('vi-VN')}
              </Td>
              <Td label="Bảo hành">{formatWarrantyMonths(a.warrantyMonths)}</Td>
              {warrantyOf && (
                <Td label="Bảo hành hãng đến" className="tnum">
                  {warrantyOf(a)}
                </Td>
              )}
            </Tr>
          ))}
        </tbody>
      </Table>
    </div>
  )
}

function HandoverPanel({ projectId }: { projectId: string }) {
  const handover = useHandoverQuery(projectId, true)
  // Cùng dữ liệu với khối bảo hành, sửa chữa nên không gọi thêm
  const warranty = useWarrantyQuery(projectId)
  const h = handover.data
  const warrantyOf = (a: AssetView | HandoverAssetView) => {
    const asset = warranty.data?.assets.find(
      (w) =>
        w.serialNumber === a.serialNumber &&
        w.manufacturer === a.manufacturer &&
        w.model === a.model &&
        w.positionCode === a.positionCode,
    )
    if (!asset || asset.warrantyMonths == null || asset.warrantyMonths === 0) return '—'
    return asset.warrantyEndsAt ? formatDateOnly(vnDate(asset.warrantyEndsAt)) : 'Chưa xác nhận'
  }
  return (
    <Panel>
      <PanelHeader
        title="Bàn giao thiết bị"
        description={
          h ? (
            <>
              <span className="tnum">Bàn giao {formatMoment(h.handoverAt)}</span>
              {h.technicianName && (
                <>
                  , kỹ thuật viên: <span className="font-semibold text-fg">{h.technicianName}</span>
                </>
              )}
            </>
          ) : undefined
        }
      />
      <PanelBody>
        {handover.isPending ? (
          <Skeleton className="h-32" />
        ) : !h ? (
          <ErrorState
            title="Không tải được thông tin bàn giao."
            message={handover.error?.message}
            onRetry={() => void handover.refetch()}
          />
        ) : h.assets.length === 0 ? (
          <p className="text-body text-fg-2">Biên bản bàn giao chưa ghi thiết bị nào.</p>
        ) : (
          <AssetTable assets={h.assets} warrantyOf={warrantyOf} />
        )}
      </PanelBody>
    </Panel>
  )
}

/** Dòng nhãn trái / giá trị phải của cột phụ */
function AsideRows({ items }: { items: { k: string; v: ReactNode }[] }) {
  return (
    <dl className="divide-y divide-line text-meta">
      {items.map((item) => (
        <div key={item.k} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
          <dt className="shrink-0 text-fg-2">{item.k}</dt>
          <dd className="min-w-0 text-right font-semibold wrap-break-word text-fg">{item.v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** "Thứ Sáu, 20/11/2026" và "13:00–13:30" trên hai dòng khi lịch trong một ngày */
function scheduleValue(p: InstallationCustomerView) {
  const text = formatInstallationWindow(p.scheduledStartsAt, p.scheduledEndsAt)
  if (!text) return 'Chưa có lịch'
  const sameDay = p.scheduledStartsAt && p.scheduledEndsAt && vnDate(p.scheduledStartsAt) === vnDate(p.scheduledEndsAt)
  const cut = text.lastIndexOf(', ')
  if (!sameDay || cut < 0) return <span className="tnum">{text}</span>
  return (
    <>
      <span className="block">{text.slice(0, cut)}</span>
      <span className="tnum block text-accent-fg">{text.slice(cut + 2)}</span>
    </>
  )
}

function SchedulePanel({ p }: { p: InstallationCustomerView }) {
  const items: { k: string; v: ReactNode }[] = [
    { k: 'Lịch lắp đặt', v: scheduleValue(p) },
    { k: 'Kỹ thuật viên', v: p.technicianName ?? 'Chưa có người nhận việc' },
  ]
  if (p.startedAt) items.push({ k: 'Bắt đầu thi công', v: <span className="tnum">{formatMoment(p.startedAt)}</span> })
  if (p.completedAt)
    items.push({ k: 'Nghiệm thu xong', v: <span className="tnum">{formatMoment(p.completedAt)}</span> })
  if (p.cancelledAt) items.push({ k: 'Huỷ lúc', v: <span className="tnum">{formatMoment(p.cancelledAt)}</span> })
  return (
    <section aria-labelledby="project-schedule">
      <CardHeading id="project-schedule" icon="schedule" rule>
        Lịch lắp đặt
      </CardHeading>
      <AsideRows items={items} />
    </section>
  )
}

function AcceptanceHistory({ acceptances }: { acceptances: AcceptanceView[] }) {
  return (
    <ul className="space-y-2">
      {[...acceptances]
        .sort((a, b) => b.round - a.round)
        .map((a) => {
          const meta = acceptanceDecisionMeta(a)
          const by = deciderLabel(a.decidedBy)
          return (
            <li key={a.round} className="ct-box space-y-1 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-body font-semibold text-fg">Lần {a.round}</p>
                <Badge tone={meta.tone}>{meta.label}</Badge>
              </div>
              <p className="tnum text-meta text-fg-2">
                Báo cáo {formatMoment(a.requestedAt)}
                {a.decidedAt && `, quyết định ${formatMoment(a.decidedAt)}${by ? ` (${by})` : ''}`}
              </p>
              {a.reason && <p className="text-meta whitespace-pre-line text-fg-2">{a.reason}</p>}
              {a.decision !== 'PENDING' && (
                <details className="text-meta">
                  <summary className="tap cursor-pointer font-medium text-fg-2 hover:text-fg">
                    Báo cáo hoàn thành
                  </summary>
                  <p className="mt-1 whitespace-pre-line text-fg">{a.completionReport}</p>
                </details>
              )}
            </li>
          )
        })}
    </ul>
  )
}

// Chi tiết công trình lắp đặt của khách: tiến độ, báo cáo hoàn thành, ảnh thi công, thiết bị, bàn giao. Kỹ thuật viên báo hoàn
// thành thì khách nghiệm thu hoặc yêu cầu làm lại tại đây (backend 7d27054, mỗi lượt giữ lịch sử); hợp đồng 30/70 nghiệm thu xong
// thì báo khoản 70% đến hạn và dẫn sang trang hợp đồng. Thiết bị lắp khác hợp đồng không duyệt thay được (9b9a1c5).
// Bố cục kiểu thẻ như trang hợp đồng của khách (`.ct-page`, contract-detail.css)
export function CustomerProjectPage() {
  const { id } = useParams()
  const query = useMyInstallationQuery(id)
  const energy = useEnergyMonitoringQuery(id ?? '')
  const [reporting, setReporting] = useState(false)
  usePageCrumb(query.data ? `Công trình ${shortCode(query.data.projectId)}` : null)

  return (
    <QueryBoundary query={query}>
      {(p) => {
        const status = installationStatusMeta(p.status, 'customer')
        const next = nextStep(p)
        const pending = p.status === 'PENDING_CUSTOMER_ACCEPTANCE' ? pendingAcceptance(p) : null
        const completed = p.status === 'COMPLETED'
        return (
          <div className="ct-page">
            <PageHeader
              meta={
                <>
                  {/* Việc cần làm đã báo đỏ ở thẻ việc tiếp theo, nhãn trạng thái không đỏ lần nữa */}
                  <Badge tone={next.tone === 'danger' ? 'neutral' : status.tone}>{status.label}</Badge>
                  <Link
                    to={withId(ROUTES.customer.contract, p.contractId)}
                    className="text-fg-3 underline-offset-4 hover:underline"
                  >
                    Hợp đồng <span className="tnum font-semibold text-fg-2">{shortCode(p.contractId)}</span>
                  </Link>
                </>
              }
              title={
                <>
                  Công trình <span className="tnum">{shortCode(p.projectId)}</span>
                </>
              }
              actions={
                completed && (
                  <Button variant="danger" icon="report" onClick={() => setReporting(true)}>
                    Báo lỗi
                  </Button>
                )
              }
            />
            {reporting && <FaultReportFlow projects={[p]} onClose={() => setReporting(false)} />}

            <div className="mt-6 space-y-4">
              <ContractCard>
                <StepsCard steps={trackerSteps(p)} />
              </ContractCard>
              <CalloutCard
                tone={next.tone}
                title={next.title}
                action={
                  next.action && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={next.action.icon}
                      onClick={() => goToBlock(next.action!.target)}
                    >
                      {next.action.label}
                    </Button>
                  )
                }
              >
                {next.body}
              </CalloutCard>
              {completed && <ProjectBalanceNotice contractId={p.contractId} />}
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <div className="min-w-0 space-y-6 lg:col-span-2">
                {pending && (
                  <ContractCard>
                    <div id="completion" className="scroll-mt-6">
                      <CustomerAcceptancePanel project={p} pending={pending}>
                        <SubstitutionNotice project={p} />
                      </CustomerAcceptancePanel>
                    </div>
                  </ContractCard>
                )}
                {completed && (
                  <ContractCard>
                    <ProjectAfterSalesPanel projectId={p.projectId} />
                  </ContractCard>
                )}
                {completed && (
                  <ContractCard>
                    <HandoverPanel projectId={p.projectId} />
                  </ContractCard>
                )}
                <ContractCard>
                  <EvidencePanel projectId={p.projectId} />
                </ContractCard>
                {!completed && p.assets.length > 0 && (
                  <ContractCard>
                    <Panel>
                      <PanelHeader
                        title="Thiết bị đã lắp"
                        description={`${assetUnits(p.assets).toLocaleString('vi-VN')} thiết bị`}
                      />
                      <PanelBody>
                        <AssetTable assets={p.assets} />
                      </PanelBody>
                    </Panel>
                  </ContractCard>
                )}
                {p.status !== 'CANCELLED' && (
                  <ContractCard>
                    <CustomerIotPanel projectId={p.projectId} energy={energy} />
                  </ContractCard>
                )}
              </div>

              <aside aria-label="Lịch lắp đặt và các lần nghiệm thu" className="min-w-0 space-y-6 self-start">
                <ContractCard>
                  <SchedulePanel p={p} />
                </ContractCard>
                {p.status !== 'CANCELLED' && (
                  <ContractCard>
                    <EnergyEstimatePanel query={energy} variant="card" />
                  </ContractCard>
                )}
                {p.acceptances.length > 0 && (
                  <ContractCard>
                    <section aria-labelledby="project-acceptances">
                      <CardHeading id="project-acceptances" icon="verified_user" rule>
                        Các lần nghiệm thu
                      </CardHeading>
                      <AcceptanceHistory acceptances={p.acceptances} />
                    </section>
                  </ContractCard>
                )}
              </aside>
            </div>
          </div>
        )
      }}
    </QueryBoundary>
  )
}
