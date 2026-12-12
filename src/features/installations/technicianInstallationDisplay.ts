import { START_BLOCKED_REASONS, START_CONFIRMABLE_REASONS, TECHNICIAN_ASSIGNMENT_STATUSES } from '@/common/installation'
import type { Tone } from '@/components/common/ui/badge'
import type { TrackerNext, TrackerStep } from '@/components/common/ui/progress-tracker'
import { missingAssetTypes } from '@/features/installations/assetForm'
import {
  assetUnits,
  formatInstallationWindow,
  installationStatusMeta,
} from '@/features/installations/installationDisplay'
import { formatDateTime } from '@/features/pre-surveys/preSurveyDisplay'
import { formatDay, vnDate } from '@/features/scheduling/schedulingDisplay'
import type { InstallationTechnicianView } from '@/types/res/technicianInstallationsRes'

// Công trình lắp đặt theo góc nhìn kỹ thuật viên phụ trách. Điều kiện thao tác bám đúng kiểm tra của backend:
// nhận / từ chối cần phân công PENDING; bắt đầu, ảnh, thiết bị, báo cáo cần phân công ACCEPTED

type View = InstallationTechnicianView

export type InstallationTab = 'pending' | 'active' | 'done'

/** Chờ mình trả lời. Công trình đang làm mà quản lý đổi sang mình thì trạng thái công trình vẫn là IN_PROGRESS */
export const awaitsMyAnswer = (v: Pick<View, 'myAssignmentStatus'>) => v.myAssignmentStatus === 'PENDING'

export function installationTab(v: Pick<View, 'myAssignmentStatus' | 'status'>): InstallationTab {
  if (awaitsMyAnswer(v)) return 'pending'
  if (v.myAssignmentStatus === 'COMPLETED' || v.status === 'COMPLETED') return 'done'
  return 'active'
}

/** Nhãn + màu, ưu tiên phân công của mình */
export function technicianStatusMeta(v: Pick<View, 'myAssignmentStatus' | 'status'>): { label: string; tone: Tone } {
  return installationStatusMeta(awaitsMyAnswer(v) ? 'PENDING_TECHNICIAN_ACCEPTANCE' : v.status, 'technician')
}

export function assignmentStatusLabel(status: string) {
  return TECHNICIAN_ASSIGNMENT_STATUSES[status] ?? status
}

/** Backend từ chối nhận việc khi khung giờ được giao đã qua */
export const assignmentEnded = (v: Pick<View, 'endsAt'>, now: number) => new Date(v.endsAt).getTime() <= now

export const canAnswer = (v: View) => awaitsMyAnswer(v)

/** Đã nhận và công trình đang chờ bắt đầu */
export const awaitsStart = (v: View) => v.myAssignmentStatus === 'ACCEPTED' && v.status === 'SCHEDULED'

/** Đang làm: thêm ảnh, ghi thiết bị, gửi báo cáo */
export const canWork = (v: View) =>
  v.myAssignmentStatus === 'ACCEPTED' && (v.status === 'IN_PROGRESS' || v.status === 'REWORK_REQUIRED')

/** Số ảnh của lượt hiện tại; báo cáo cần ít nhất một */
export const roundEvidenceCount = (v: View) => v.evidence.filter((e) => e.round === v.currentRound).length

/** Thiết bị lắp khác hợp đồng chưa được quản lý duyệt: backend chưa nhận báo cáo hoàn thành */
export const awaitsSubstitutionApproval = (v: Pick<View, 'equipment'>) =>
  v.equipment?.status === 'SUBSTITUTION_APPROVAL_REQUIRED'

export function startBlockedText(code: string | null | undefined) {
  if (!code) return null
  return code in START_BLOCKED_REASONS ? START_BLOCKED_REASONS[code] : `Chưa bắt đầu lắp đặt được (${code}).`
}

/** Lần sửa lại gần nhất: lý do và ai yêu cầu */
export function latestRework(v: View) {
  return [...v.acceptances].reverse().find((a) => a.decision === 'REWORK_REQUESTED') ?? null
}

/** Hiện khối ảnh và thiết bị khi đã bắt đầu hoặc đã có dữ liệu */
export const showsWork = (v: View) => Boolean(v.startedAt) || v.evidence.length > 0 || v.assets.length > 0

export function windowText(v: Pick<View, 'startsAt' | 'endsAt'>) {
  return formatInstallationWindow(v.startsAt, v.endsAt) ?? '—'
}

// Các bước và việc tiếp theo. Đỏ khi kỹ thuật viên phải làm, xanh dương khi chờ người khác
export function installationTracker(v: View, now: number): { steps: TrackerStep[]; next: TrackerNext } {
  const pending = awaitsMyAnswer(v)
  const started = Boolean(v.startedAt)
  const reported = v.status === 'PENDING_CUSTOMER_ACCEPTANCE' || v.status === 'COMPLETED'
  const completed = v.status === 'COMPLETED'
  const working = !pending && (v.status === 'IN_PROGRESS' || v.status === 'REWORK_REQUIRED')
  const steps: TrackerStep[] = [
    { label: 'Nhận việc', detail: pending ? 'Chờ bạn trả lời' : undefined, state: pending ? 'current' : 'done' },
    {
      label: 'Bắt đầu lắp đặt',
      detail: started ? formatDateTime(v.startedAt) : `Từ ${formatDay(vnDate(v.startsAt))}`,
      state: started ? 'done' : !pending && v.status === 'SCHEDULED' ? 'current' : 'todo',
    },
    {
      label: 'Ảnh và thiết bị',
      detail: started ? `${v.evidence.length} ảnh, ${assetUnits(v.assets)} thiết bị` : undefined,
      state: reported ? 'done' : working ? 'current' : 'todo',
    },
    {
      label: 'Gửi báo cáo hoàn thành',
      detail: reported ? formatDateTime(v.acceptanceRequestedAt) : undefined,
      state: reported ? 'done' : 'todo',
    },
    {
      label: 'Nghiệm thu',
      detail: completed ? formatDateTime(v.completedAt) : undefined,
      state: completed ? 'done' : v.status === 'PENDING_CUSTOMER_ACCEPTANCE' ? 'current' : 'todo',
    },
  ]

  if (pending) {
    if (assignmentEnded(v, now))
      return {
        steps,
        next: {
          tone: 'warn',
          title: 'Đã qua khung giờ được giao',
          body: 'Không nhận việc này được nữa. Báo quản lý xếp lại lịch, hoặc từ chối để quản lý giao người khác.',
        },
      }
    return {
      steps,
      next: {
        tone: 'danger',
        title: 'Nhận hoặc từ chối việc',
        body: `Quản lý giao cho bạn lắp đặt ${windowText(v)}. Xem địa chỉ và khách hàng rồi trả lời.`,
        action: { label: 'Trả lời', icon: 'assignment_turned_in', target: 'installation-answer' },
      },
    }
  }
  if (v.status === 'SCHEDULED') {
    // Từ 41c6517 backend chặn bắt đầu tới khi kỹ thuật viên xác nhận an toàn: lý do đó là việc của chính kỹ thuật viên
    if (v.canStart || START_CONFIRMABLE_REASONS.includes(v.startBlockedReason ?? ''))
      return {
        steps,
        next:
          v.startBlockedReason === 'INSTALLATION_SITE_ISSUE_REPORTED'
            ? {
                tone: 'warn',
                title: 'Đánh giá lại công trình',
                body: 'Bạn đã báo công trình chưa an toàn hoặc khác khảo sát. Xử lý xong thì ghi cách đã xử lý và bắt đầu.',
                action: { label: 'Đánh giá lại', icon: 'play_arrow', target: 'installation-start' },
              }
            : {
                tone: 'danger',
                title: 'Xác nhận an toàn và bắt đầu lắp đặt',
                body: 'Tới công trình, kiểm tra an toàn và đối chiếu khảo sát rồi bắt đầu.',
                action: { label: 'Bắt đầu', icon: 'play_arrow', target: 'installation-start' },
              },
      }
    const reason = startBlockedText(v.startBlockedReason)
    if (v.startBlockedReason === 'INSTALLATION_SCHEDULE_EXPIRED')
      return { steps, next: { tone: 'warn', title: 'Đã hết khung giờ lắp đặt', body: reason } }
    if (v.startBlockedReason === 'INSTALLATION_TOO_EARLY_TO_START')
      return {
        steps,
        next: {
          tone: 'info',
          title: `Lắp đặt từ ${formatDay(vnDate(v.startsAt), { year: true })}`,
          body: windowText(v),
        },
      }
    return { steps, next: { tone: 'info', title: 'Chưa bắt đầu được', body: reason } }
  }
  const ready = roundEvidenceCount(v) > 0 && missingAssetTypes(v).length === 0
  if (working && ready && awaitsSubstitutionApproval(v))
    return {
      steps,
      next: {
        tone: 'info',
        title: 'Thiết bị đã ghi chưa khớp hợp đồng',
        body: 'Ghi đủ theo hợp đồng. Nếu thực tế lắp khác hợp đồng thì chờ quản lý duyệt rồi mới gửi được báo cáo hoàn thành.',
      },
    }
  if (v.status === 'IN_PROGRESS')
    return {
      steps,
      next: ready
        ? {
            tone: 'danger',
            title: 'Gửi báo cáo hoàn thành',
            body: 'Đã có ảnh, tấm pin và inverter. Viết báo cáo rồi gửi để khách nghiệm thu.',
            action: { label: 'Viết báo cáo', icon: 'edit_note', target: 'installation-report' },
          }
        : {
            tone: 'danger',
            title: 'Thêm ảnh, ghi thiết bị rồi gửi báo cáo hoàn thành',
            body: 'Báo cáo cần ít nhất một ảnh lắp đặt, tấm pin và inverter đã lắp.',
            action: { label: 'Thêm ảnh', icon: 'add_a_photo', target: 'installation-photos' },
          },
    }
  if (v.status === 'REWORK_REQUIRED') {
    const rework = latestRework(v)
    return {
      steps,
      next: {
        tone: 'danger',
        title: rework?.decidedBy === 'STAFF' ? 'Quản lý trả báo cáo về để sửa' : 'Khách yêu cầu sửa lại',
        body: `${rework?.reason ? `Lý do: ${rework.reason} ` : ''}Sửa xong thì thêm ảnh mới của lượt ${v.currentRound} và gửi lại báo cáo.`,
        action: { label: 'Thêm ảnh', icon: 'add_a_photo', target: 'installation-photos' },
      },
    }
  }
  if (v.status === 'PENDING_CUSTOMER_ACCEPTANCE')
    return {
      steps,
      next: {
        tone: 'info',
        title: 'Chờ khách nghiệm thu',
        body: `Bạn đã gửi báo cáo lúc ${formatDateTime(v.acceptanceRequestedAt)}. Khách nghiệm thu trong ứng dụng thì công trình hoàn tất; khách yêu cầu làm lại hoặc quản lý trả về thì sửa theo lý do. Bạn không nghiệm thu thay khách.`,
      },
    }
  if (completed)
    return {
      steps,
      next: { tone: 'neutral', title: 'Đã nghiệm thu, đã bàn giao', body: formatDateTime(v.completedAt) },
    }
  return { steps, next: { tone: 'neutral', title: technicianStatusMeta(v).label } }
}
