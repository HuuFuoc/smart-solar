import { useState } from 'react'
import { START_BLOCKED_REASONS } from '@/common/installation'
import { Badge } from '@/components/common/ui/badge'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { SurveyDetailDialog } from '@/features/installation-projects/SurveyDetailDialog'
import { SurveyFeasibility } from '@/features/installation-projects/SurveyFeasibility'
import type { InstallationStaffView } from '@/types/res/managerInstallationsRes'

// Điều kiện bắt đầu thi công (quản lý / quản trị xem): hợp đồng đủ hai chữ ký + đã nhận cọc, khảo sát kết luận lắp được.
// Backend tự xét, không còn bước duyệt điều kiện hay checklist (backend a82c8bb đã bỏ hẳn trường checklist khỏi dữ liệu dự án)

function StartConditions({ project }: { project: InstallationStaffView }) {
  const c = project.startConditions
  if (!c) return null
  const rows = [
    { k: 'Hợp đồng', ok: c.contractReady, yes: 'Đủ chữ ký và đã nhận cọc', no: 'Chưa đủ chữ ký hoặc chưa nhận cọc' },
    { k: 'Khảo sát', ok: c.surveyFeasible, yes: 'Kết luận lắp được', no: 'Chưa kết luận lắp được' },
  ]
  return (
    <dl className="mb-4 grid gap-x-6 gap-y-2 border-b border-line pb-4 sm:grid-cols-2">
      {rows.map((r) => (
        <div key={r.k}>
          <dt className="text-meta text-fg-2">{r.k}</dt>
          <dd className="mt-1">
            <Badge tone={r.ok ? 'ok' : 'warn'}>{r.ok ? r.yes : r.no}</Badge>
          </dd>
        </div>
      ))}
      {c.blockedReason && project.startedAt === null && (
        <dd className="text-body text-fg-2 sm:col-span-2">
          {START_BLOCKED_REASONS[c.blockedReason] ?? 'Chưa bắt đầu thi công được.'}
        </dd>
      )}
    </dl>
  )
}

export function ChecklistPanel({ project }: { project: InstallationStaffView }) {
  const [viewingSurvey, setViewingSurvey] = useState(false)
  return (
    <Panel>
      <PanelHeader title="Điều kiện thi công" />
      <PanelBody>
        <StartConditions project={project} />
        <SurveyFeasibility surveyRequestId={project.surveyRequestId} onView={() => setViewingSurvey(true)} />
      </PanelBody>
      {viewingSurvey && (
        <SurveyDetailDialog surveyRequestId={project.surveyRequestId} onClose={() => setViewingSurvey(false)} />
      )}
    </Panel>
  )
}
