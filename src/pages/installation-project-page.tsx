import { useState } from 'react'
import { useParams } from 'react-router'
import { Icon } from '@/components/common/stitch-ui/Icon'
import { Badge } from '@/components/common/ui/badge'
import { Button, buttonClass } from '@/components/common/ui/button'
import { PageHeader } from '@/components/common/ui/page-header'
import { ProgressTracker, type TrackerNext, type TrackerStep } from '@/components/common/ui/progress-tracker'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { useAuth } from '@/context/AuthProvider'
import { Facts } from '@/features/pre-surveys/Facts'
import { shortCode } from '@/features/pre-surveys/preSurveyDisplay'
import { AssignmentPanel } from '@/features/installation-projects/AssignmentPanel'
import { CancelProjectDialog } from '@/features/installation-projects/CancelProjectDialog'
import { ChecklistPanel } from '@/features/installation-projects/ChecklistPanel'
import { CompletionPanel } from '@/features/installation-projects/CompletionPanel'
import { EquipmentPanel } from '@/features/installation-projects/EquipmentPanel'
import { EventLog } from '@/features/installation-projects/EventLog'
import { EvidencePanel } from '@/features/installation-projects/EvidencePanel'
import { HandoverPanel } from '@/features/installation-projects/HandoverPanel'
import { StartConditionsPanel } from '@/features/installation-projects/StartConditionsPanel'
import { START_CONDITION_BLOCKERS } from '@/common/installation'
import {
  canCancel,
  equipmentComparable,
  formatInterval,
  formatSiteAddress,
  projectStatusMeta,
  scheduleExpired,
  siteMapUrl,
} from '@/features/installation-projects/projectDisplay'
import { customerAcceptanceBlockers } from '@/features/installation-projects/acceptanceRules'
import { EquipmentLookup } from '@/features/equipment-lookup/EquipmentLookup'
import { StaffContractedEquipment } from '@/features/installations/ContractedEquipment'
import { EnergyEstimatePanel } from '@/features/installations/EnergyEstimatePanel'
import { StaffIotPanel } from '@/features/iot/StaffIotPanel'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useEnergyMonitoringQuery, useInstallationProjectQuery } from '@/hooks/useManagerInstallations'
import type { InstallationStaffView } from '@/types/res/managerInstallationsRes'

const projectTitle = (p: InstallationStaffView) => p.site?.propertyName || `Dự án ${shortCode(p.projectId)}`

/** Vị trí trên dải các bước: 0 phân công, 1 kỹ thuật viên nhận, 2 thi công, 3 khách nghiệm thu, 4 bàn giao */
function stepIndex(p: InstallationStaffView) {
  // Đổi người khi đã thi công thì người mới phải nhận việc trước
  const waitingAcceptance = p.responsibleTechnician?.assignmentStatus === 'PENDING'
  switch (p.status) {
    case 'PENDING_ASSIGNMENT':
      return 0
    case 'PENDING_TECHNICIAN_ACCEPTANCE':
      return 1
    case 'SCHEDULED':
      return 2
    case 'IN_PROGRESS':
    case 'REWORK_REQUIRED':
      return waitingAcceptance ? 1 : 2
    case 'PENDING_CUSTOMER_ACCEPTANCE':
      return 3
    case 'COMPLETED':
      return 5
    case 'CANCELLED':
      return p.assignments.length > 0 ? 1 : 0
  }
}

function trackerSteps(p: InstallationStaffView): TrackerStep[] {
  const at = stepIndex(p)
  const cancelled = p.status === 'CANCELLED'
  const state = (i: number): TrackerStep['state'] => (i < at ? 'done' : i === at && !cancelled ? 'current' : 'todo')
  const name = p.responsibleTechnician?.fullName
  return [
    { label: 'Phân công kỹ thuật viên', detail: name, state: state(0) },
    {
      label: 'Kỹ thuật viên nhận việc',
      detail: p.responsibleTechnician?.acceptedAt ? formatMoment(p.responsibleTechnician.acceptedAt) : undefined,
      state: state(1),
    },
    {
      label: 'Thi công',
      detail: p.startedAt
        ? `Bắt đầu ${formatMoment(p.startedAt)}`
        : p.scheduledStartsAt
          ? formatMoment(p.scheduledStartsAt)
          : undefined,
      state: state(2),
    },
    {
      label: 'Khách nghiệm thu',
      detail: p.acceptanceRequestedAt ? `Báo cáo ${formatMoment(p.acceptanceRequestedAt)}` : undefined,
      state: state(3),
    },
    { label: 'Bàn giao', detail: p.handoverAt ? formatMoment(p.handoverAt) : undefined, state: state(4) },
  ]
}

/** Lý do chưa bắt đầu được, lấy nguyên từ `startConditions.blockedReason` của backend; bỏ qua lý do chờ kỹ thuật viên xác nhận an toàn */
function startBlocker(p: InstallationStaffView) {
  const code = p.startConditions?.blockedReason
  if (!code || code === 'INSTALLATION_SITE_SAFETY_NOT_CONFIRMED') return null
  return { code, ...(START_CONDITION_BLOCKERS[code] ?? { title: 'Chưa bắt đầu thi công được', owner: code }) }
}

// Việc tiếp theo và ai làm. Đỏ chỉ khi quản lý phải làm; quản trị không duyệt được thay thiết bị, không ghi nhận giấy tờ.
// Không còn bước quản lý duyệt sẵn sàng thi công (12/12/2026): kỹ thuật viên xác nhận an toàn khi bắt đầu
function nextStep(p: InstallationStaffView, isManager: boolean): TrackerNext {
  const name = p.responsibleTechnician?.fullName || 'Kỹ thuật viên'
  const when = formatInterval(p.scheduledStartsAt, p.scheduledEndsAt)
  const blocker = startBlocker(p)
  const ownDocuments = blocker?.code === 'INSTALLATION_CHECKLIST_INCOMPLETE' && isManager
  if (p.status === 'CANCELLED')
    return {
      tone: 'neutral',
      title: 'Dự án đã huỷ',
      body: [p.cancelledAt ? `Huỷ lúc ${formatMoment(p.cancelledAt)}.` : null, p.cancellationReason]
        .filter(Boolean)
        .join(' '),
    }
  if (p.status === 'COMPLETED')
    return { tone: 'neutral', title: 'Đã nghiệm thu, dự án đã bàn giao', body: formatMoment(p.handoverAt) }
  if (equipmentComparable(p.status) && p.equipment?.status === 'SUBSTITUTION_APPROVAL_REQUIRED')
    return isManager
      ? {
          tone: 'danger',
          title: 'Thiết bị đã lắp khác hợp đồng, cần bạn duyệt',
          body: 'Xem chênh lệch ở khối Thiết bị khác hợp đồng rồi duyệt kèm lý do.',
          action: { label: 'Xem thiết bị', icon: 'fact_check', target: 'equipment' },
        }
      : { tone: 'info', title: 'Thiết bị đã lắp khác hợp đồng, chờ quản lý duyệt' }
  if (p.status === 'PENDING_ASSIGNMENT')
    return {
      tone: 'danger',
      title: 'Cần bạn phân công kỹ thuật viên',
      body: 'Chọn thời gian thi công rồi chọn kỹ thuật viên ở khối Kỹ thuật viên và lịch thi công.',
      action: { label: 'Phân công', icon: 'assignment_ind', target: 'assignment' },
    }
  if (scheduleExpired(p.status, p.scheduledEndsAt))
    return {
      tone: 'danger',
      title: 'Đã hết khung thi công mà chưa bắt đầu',
      body: 'Kỹ thuật viên không bắt đầu được nữa. Đổi lịch ở khối Kỹ thuật viên và lịch thi công.',
      action: { label: 'Đổi lịch', icon: 'edit_calendar', target: 'assignment' },
    }
  if (p.status === 'SCHEDULED' && blocker)
    return {
      tone: ownDocuments ? 'danger' : blocker.code === 'INSTALLATION_SITE_ISSUE_REPORTED' ? 'warn' : 'info',
      title: blocker.title,
      body: blocker.owner,
      action: ownDocuments
        ? { label: 'Ghi nhận giấy tờ', icon: 'checklist', target: 'checklist' }
        : { label: 'Xem điều kiện', icon: 'fact_check', target: 'start-conditions' },
    }
  if (p.responsibleTechnician?.assignmentStatus === 'PENDING')
    return {
      tone: 'info',
      title: `Chờ ${name} nhận việc`,
      body: blocker
        ? `${when}. Trước khi thi công: ${blocker.title.toLocaleLowerCase('vi')}.`
        : `${when}. Kỹ thuật viên từ chối thì dự án quay về chờ phân công.`,
    }
  if (p.status === 'SCHEDULED')
    return {
      tone: 'ok',
      title: `${name} sẽ thi công`,
      body: `${when}. Kỹ thuật viên xác nhận công trình an toàn khi bắt đầu.`,
    }
  if (p.status === 'IN_PROGRESS')
    return { tone: 'info', title: `${name} đang thi công`, body: 'Kỹ thuật viên gửi báo cáo hoàn thành khi xong.' }
  if (p.status === 'REWORK_REQUIRED')
    return {
      tone: 'info',
      title: `${name} đang sửa lại`,
      body: 'Kỹ thuật viên thêm ảnh mới rồi gửi báo cáo lượt sau để nghiệm thu lại.',
    }
  const blockers = customerAcceptanceBlockers(p)
  return blockers.length > 0
    ? {
        tone: 'danger',
        title: 'Hoàn tất hồ sơ để khách nghiệm thu được',
        body: `${blockers.join(' ')} Báo cáo sai hoặc thiếu thì trả về làm lại.`,
        action: { label: 'Xem báo cáo', icon: 'visibility', target: 'completion' },
      }
    : {
        tone: 'info',
        title: 'Chờ khách nghiệm thu',
        body: 'Khách nghiệm thu hoặc yêu cầu làm lại trong ứng dụng. Báo cáo sai hoặc thiếu thì trả về làm lại.',
        action: { label: 'Xem báo cáo', icon: 'visibility', target: 'completion' },
      }
}

function SitePanel({ project }: { project: InstallationStaffView }) {
  const site = project.site
  const map = siteMapUrl(site)
  return (
    <section aria-label="Khách hàng và công trình" className="sv-card space-y-4">
      <h2 className="text-title font-semibold text-fg">Khách hàng và công trình</h2>
      <div className="border-t border-line pt-4">
        {site ? (
          <Facts
            column
            className="gap-x-8 sm:grid-cols-2"
            items={[
              { k: 'Khách hàng', v: site.customerName || '—' },
              {
                k: 'Điện thoại',
                v: site.customerPhone ? (
                  <a className="tnum ui-link" href={`tel:${site.customerPhone}`}>
                    {site.customerPhone}
                  </a>
                ) : (
                  '—'
                ),
              },
              { k: 'Công trình', v: site.propertyName || '—' },
              { k: 'Địa chỉ', v: formatSiteAddress(site) },
              {
                k: 'Toạ độ',
                v:
                  site.latitude != null && site.longitude != null && map ? (
                    <a className="tnum ui-link" href={map} target="_blank" rel="noreferrer">
                      {site.latitude}, {site.longitude}
                      <span className="sr-only"> (mở bản đồ ở tab mới)</span>
                    </a>
                  ) : (
                    'Chưa có'
                  ),
              },
              { k: 'Khu vực', v: project.zone?.name ?? 'Chưa thuộc khu vực nào' },
            ]}
          />
        ) : (
          <p className="text-body text-fg-2">Không đọc được thông tin công trình.</p>
        )}
      </div>
    </section>
  )
}

function RecordPanel({ project }: { project: InstallationStaffView }) {
  return (
    <section aria-label="Hồ sơ" className="sv-card space-y-4">
      <h2 className="text-title font-semibold text-fg">Hồ sơ</h2>
      <div className="border-t border-line pt-4">
        <Facts
          column
          items={[
            { k: 'Mã dự án', v: shortCode(project.projectId) },
            { k: 'Hợp đồng', v: shortCode(project.contractId) },
            { k: 'Yêu cầu khảo sát', v: shortCode(project.surveyRequestId) },
          ]}
        />
      </div>
    </section>
  )
}

// Chi tiết dự án thi công (quản lý và quản trị dùng chung): tình hình, phân công, checklist, nghiệm thu, ảnh, bàn giao
function InstallationProjectPage() {
  const { id } = useParams()
  const query = useInstallationProjectQuery(id)
  const energy = useEnergyMonitoringQuery(id ?? '')
  const isManager = useAuth().user?.role === 'manager'
  const [cancelling, setCancelling] = useState(false)
  usePageCrumb(query.data ? projectTitle(query.data) : null)

  return (
    <QueryBoundary query={query}>
      {(p) => {
        const status = projectStatusMeta(p.status)
        const map = siteMapUrl(p.site)
        const completed = p.status === 'COMPLETED'
        return (
          <div className="sv-detail">
            <div className="sv-card mb-6">
              <PageHeader
                meta={
                  <>
                    <span className="sv-pill" data-tone={status.tone === 'danger' ? undefined : status.tone}>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </span>
                    <span className="sv-chip tnum">Mã dự án: {shortCode(p.projectId)}</span>
                  </>
                }
                title={projectTitle(p)}
                description={
                  <span className="inline-flex items-start gap-1.5">
                    <Icon name="location_on" className="mt-0.5 shrink-0 text-[20px] text-ok" />
                    {formatSiteAddress(p.site)}
                  </span>
                }
                actions={
                  <>
                    {p.site?.customerPhone && (
                      <a className={buttonClass('soft')} href={`tel:${p.site.customerPhone}`}>
                        <Icon name="call" className="-ml-0.5 text-[20px]" />
                        Gọi {p.site.customerPhone}
                      </a>
                    )}
                    {map && (
                      <a className={buttonClass('secondary')} href={map} target="_blank" rel="noreferrer">
                        <Icon name="map" className="-ml-0.5 text-[20px]" />
                        Xem bản đồ
                        <span className="sr-only"> (mở tab mới)</span>
                      </a>
                    )}
                    {canCancel(p.status) && (
                      <Button icon="cancel" variant="danger" onClick={() => setCancelling(true)}>
                        Huỷ dự án
                      </Button>
                    )}
                  </>
                }
              />
              {p.handoverAt && (
                <div className="mt-4 flex flex-wrap gap-3 border-t border-line pt-4">
                  <div className="sv-field flex-col items-start gap-0.5 px-4 py-2">
                    <p className="text-meta text-fg-3">Thời điểm bàn giao</p>
                    <p className="tnum text-title font-semibold text-fg">{formatMoment(p.handoverAt)}</p>
                  </div>
                  <div className="sv-field flex-col items-start gap-0.5 px-4 py-2">
                    <p className="text-meta text-fg-3">Trạng thái công trình</p>
                    <p className="text-title font-semibold text-ok">{status.label}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="sv-card">
              <ProgressTracker steps={trackerSteps(p)} next={nextStep(p, isManager)} title="Tình hình thực hiện" />
            </div>

            <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
              <div className="min-w-0 space-y-6 lg:col-span-2">
                <SitePanel project={p} />
                <div id="equipment" className="sv-card scroll-mt-6">
                  <EquipmentPanel project={p} canApprove={isManager} />
                </div>
                <div className="sv-card">
                  <StaffContractedEquipment projectId={p.projectId} assets={p.assets} />
                </div>
                <div id="completion" className="sv-card scroll-mt-6">
                  <CompletionPanel project={p} />
                </div>
                {completed && (
                  <div className="sv-card">
                    <HandoverPanel projectId={p.projectId} />
                  </div>
                )}
                <div id="installed-equipment" className="sv-card scroll-mt-6">
                  <EquipmentLookup scope={{ projectId: p.projectId }} />
                </div>
                <div className="sv-card">
                  <EnergyEstimatePanel query={energy} />
                </div>
                <div className="sv-card">
                  <StaffIotPanel projectId={p.projectId} projectStatus={p.status} />
                </div>
                <div className="sv-card">
                  <EvidencePanel projectId={p.projectId} currentRound={p.currentRound} />
                </div>
              </div>
              <div className="min-w-0 space-y-6">
                <div id="assignment" className="sv-card scroll-mt-6">
                  <AssignmentPanel project={p} />
                </div>
                {p.startConditions && !p.startedAt && !completed && p.status !== 'CANCELLED' && (
                  <div id="start-conditions" className="sv-card scroll-mt-6">
                    <StartConditionsPanel conditions={p.startConditions} events={p.events} isManager={isManager} />
                  </div>
                )}
                <div id="checklist" className="sv-card scroll-mt-6">
                  <ChecklistPanel project={p} canEdit={isManager} />
                </div>
                <RecordPanel project={p} />
              </div>
            </div>

            <div className="sv-card mt-6">
              <EventLog events={p.events} />
            </div>

            {cancelling && <CancelProjectDialog project={p} onClose={() => setCancelling(false)} />}
          </div>
        )
      }}
    </QueryBoundary>
  )
}

export function ManageInstallationProjectPage() {
  return <InstallationProjectPage />
}

export function AdminInstallationProjectPage() {
  return <InstallationProjectPage />
}
