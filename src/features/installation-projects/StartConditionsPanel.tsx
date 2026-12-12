import { CHECKLIST_ITEMS, SAFETY_CHECK_STATUSES, START_CONDITION_BLOCKERS } from '@/common/installation'
import { Badge } from '@/components/common/ui/badge'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { Facts } from '@/features/pre-surveys/Facts'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import type { InstallationEventView, StartConditionsView } from '@/types/res/managerInstallationsRes'

// Điều kiện bắt đầu thi công, chỉ đọc (không còn bước quản lý duyệt sẵn sàng từ 12/12/2026). Mọi giá trị lấy nguyên từ
// `startConditions` của backend; web không tự tính lại. Quản lý chỉ tự gỡ được phần giấy tờ pháp lý

const documentLabel = (code: string) => CHECKLIST_ITEMS[code]?.title ?? code

/** Số ảnh kèm lần báo sự cố gần nhất: backend chỉ ghi id ảnh trong nhật ký ("...; photos id1,id2"), không có link cho nhân viên */
function latestIssuePhotoCount(events: InstallationEventView[]) {
  const latest = [...events]
    .filter((e) => e.eventType === 'SITE_SAFETY_ISSUE_REPORTED')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]
  const ids = /photos ([0-9a-f,-]+)/i.exec(latest?.detail ?? '')?.[1]
  return ids ? ids.split(',').filter(Boolean).length : 0
}

export function StartConditionsPanel({
  conditions: c,
  events,
  isManager,
}: {
  conditions: StartConditionsView
  events: InstallationEventView[]
  isManager: boolean
}) {
  const blocker = c.blockedReason ? START_CONDITION_BLOCKERS[c.blockedReason] : null
  const safety = c.safetyCheckStatus ? SAFETY_CHECK_STATUSES[c.safetyCheckStatus] : null
  const photos = c.safetyCheckStatus === 'ISSUE_REPORTED' ? latestIssuePhotoCount(events) : 0
  // Đỏ chỉ khi chính quản lý phải làm (ghi nhận giấy tờ); việc của người khác là thông tin
  const tone = !c.blockedReason
    ? 'ok'
    : c.blockedReason === 'INSTALLATION_CHECKLIST_INCOMPLETE' && isManager
      ? 'danger'
      : c.blockedReason === 'INSTALLATION_SITE_ISSUE_REPORTED'
        ? 'warn'
        : 'info'

  return (
    <Panel>
      <PanelHeader title="Điều kiện bắt đầu thi công" />
      <PanelBody className="space-y-4">
        <Notice
          tone={tone}
          title={
            c.blockedReason
              ? (blocker?.title ?? 'Chưa bắt đầu thi công được')
              : 'Đủ điều kiện, kỹ thuật viên bắt đầu được'
          }
        >
          {c.blockedReason ? (blocker?.owner ?? c.blockedReason) : 'Không cần quản lý duyệt thêm.'}
        </Notice>
        <Facts
          column
          className="gap-x-8 sm:grid-cols-2"
          items={[
            {
              k: 'Hợp đồng',
              v: c.contractReady ? 'Hai bên đã ký, đã nhận 30%' : 'Chưa đủ hai chữ ký hoặc chưa nhận 30%',
            },
            { k: 'Biên bản khảo sát', v: c.surveyValid ? 'Còn cho phép lắp đặt' : 'Không còn cho phép lắp đặt' },
            {
              k: 'Điều kiện của khảo sát',
              v: c.surveyConditionsConfirmed ? 'Đã xác nhận hoặc không có điều kiện' : 'Chưa xác nhận',
            },
            {
              k: 'Giấy tờ pháp lý',
              v:
                c.missingDocuments.length === 0
                  ? 'Đủ theo khảo sát'
                  : `Còn thiếu: ${c.missingDocuments.map(documentLabel).join(', ')}`,
            },
          ]}
        />
        <div className="border-t border-line pt-4">
          <p className="text-meta text-fg-2">An toàn tại công trình</p>
          {safety ? (
            <div className="mt-1 space-y-1">
              <Badge tone={safety.tone}>{safety.label}</Badge>
              {c.safetyCheckedAt && (
                <p className="tnum text-meta text-fg-2">Kỹ thuật viên ghi lúc {formatMoment(c.safetyCheckedAt)}</p>
              )}
              {c.safetyCheckNote && <p className="text-body whitespace-pre-line text-fg">{c.safetyCheckNote}</p>}
              {photos > 0 && <p className="tnum text-meta text-fg-2">{photos} ảnh hiện trường lưu trong hồ sơ dự án</p>}
            </div>
          ) : (
            <p className="mt-1 text-body text-fg">Kỹ thuật viên chưa xác nhận cho phân công hiện tại</p>
          )}
        </div>
      </PanelBody>
    </Panel>
  )
}
