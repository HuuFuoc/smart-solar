import { useState } from 'react'
import { START_BLOCKED_REASONS } from '@/common/installation'
import { Badge } from '@/components/common/ui/badge'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { SurveyDetailDialog } from '@/features/installation-projects/SurveyDetailDialog'
import { SurveyFeasibility } from '@/features/installation-projects/SurveyFeasibility'
import {
  checklistItemLabel,
  checklistItemText,
  checklistStatusLabel,
} from '@/features/installation-projects/projectDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import type { InstallationStaffView } from '@/types/res/managerInstallationsRes'

// Điều kiện bắt đầu thi công (quản lý / quản trị xem): hợp đồng đủ hai chữ ký + đã nhận cọc, khảo sát kết luận lắp được.
// Backend tự xét, không còn bước duyệt điều kiện hay sửa checklist. Checklist của dự án cũ chỉ còn để xem lại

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
        {project.checklist.length > 0 && (
          <>
            <h3 className="mb-2 text-body font-semibold text-fg">Checklist cũ (chỉ xem)</h3>
            <ul className="divide-y divide-line">
              {project.checklist.map((item) => {
                const text = checklistItemText(item)
                const meta = [
                  item.isRequired ? null : 'Không bắt buộc',
                  item.verifiedAt ? `Xác nhận lúc ${formatMoment(item.verifiedAt)}` : null,
                ].filter(Boolean)
                return (
                  <li key={item.itemId} className="py-4 first:pt-0 last:pb-0">
                    <p className="font-medium text-fg">{checklistItemLabel(item)}</p>
                    <p className="mt-1">
                      <Badge tone={item.status === 'SATISFIED' ? 'ok' : 'neutral'}>
                        {checklistStatusLabel(item.status)}
                      </Badge>
                    </p>
                    {text && <p className="mt-1 text-body text-fg-2">{text}</p>}
                    {item.note && <p className="mt-1 text-body text-fg-2">{item.note}</p>}
                    {meta.length > 0 && <p className="tnum mt-1 text-meta text-fg-3">{meta.join('. ')}</p>}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </PanelBody>
      {viewingSurvey && (
        <SurveyDetailDialog surveyRequestId={project.surveyRequestId} onClose={() => setViewingSurvey(false)} />
      )}
    </Panel>
  )
}
