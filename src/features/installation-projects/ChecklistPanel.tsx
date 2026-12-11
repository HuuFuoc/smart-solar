import { useState } from 'react'
import { toast } from 'sonner'
import { CHECKLIST_STATUSES } from '@/common/installation'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Radio, Textarea } from '@/components/common/ui/field'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { ErrorLine } from '@/features/installation-projects/formParts'
import { SurveyDetailDialog } from '@/features/installation-projects/SurveyDetailDialog'
import { SurveyFeasibility } from '@/features/installation-projects/SurveyFeasibility'
import {
  checklistItemLabel,
  checklistItemText,
  checklistStatusLabel,
  installationErrorMessage,
  isFinal,
} from '@/features/installation-projects/projectDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useChecklistItemMutation } from '@/hooks/useManagerInstallations'
import { isApiError } from '@/services/api/errors'
import type { ChecklistItemView, ChecklistStatus, InstallationStaffView } from '@/types/res/managerInstallationsRes'

// Checklist trước khi thi công (chỉ quản lý / quản trị). Mỗi lần lưu gửi đủ isRequired, status, note vì backend ghi đè cả mục;
// `revision` là revision của dự án. "Đã đạt" là xác nhận của nhân viên, không tải tài liệu (backend 26cf594 bỏ điều kiện tài liệu).
// Tài liệu đã gắn từ trước thì giữ nguyên khi mục vẫn Đã đạt / Không áp dụng, về Chưa xong thì backend tự bỏ

const NOTE_MAX = 1000

/** Máy chủ chưa có 26cf594 vẫn đòi tài liệu; mã này dùng chung với báo cáo hoàn thành nên câu mặc định nói về ảnh thi công */
function saveErrorMessage(error: unknown) {
  if (isApiError(error) && error.code === 'INSTALLATION_EVIDENCE_REQUIRED')
    return 'Máy chủ vẫn đòi tài liệu cho mục Đã đạt: bản backend bỏ điều kiện này chưa được triển khai.'
  return installationErrorMessage(error)
}

function ChecklistDialog({
  project,
  item,
  onClose,
}: {
  project: InstallationStaffView
  item: ChecklistItemView
  onClose: () => void
}) {
  const [isRequired, setIsRequired] = useState(item.isRequired)
  const [status, setStatus] = useState<ChecklistStatus>(item.status)
  const [note, setNote] = useState(item.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const save = useChecklistItemMutation(project.projectId)
  const busy = save.isPending
  const unchanged = isRequired === item.isRequired && status === item.status && note.trim() === (item.note ?? '')

  async function submit() {
    setError(null)
    try {
      await save.mutateAsync({
        itemId: item.itemId,
        body: {
          revision: project.revision,
          isRequired,
          status,
          evidenceFileId: status === CHECKLIST_STATUSES.pending ? null : item.evidenceFileId,
          note: note.trim() || null,
        },
      })
      toast.success(`Đã lưu hạng mục ${checklistItemLabel(item)}.`)
      onClose()
    } catch (e) {
      setError(saveErrorMessage(e))
    }
  }

  const options: { value: ChecklistStatus; label: string; description: string }[] = [
    { value: 'PENDING', label: checklistStatusLabel('PENDING'), description: 'Chưa có kết luận.' },
    {
      value: 'NOT_APPLICABLE',
      label: checklistStatusLabel('NOT_APPLICABLE'),
      description: 'Công trình này không cần hạng mục này.',
    },
    {
      value: 'SATISFIED',
      label: checklistStatusLabel('SATISFIED'),
      description: 'Đã kiểm tra và xác nhận hạng mục đạt yêu cầu.',
    },
  ]

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && onClose()}
      dismissible={!busy}
      className="max-w-lg"
      aria-label={`Sửa hạng mục ${checklistItemLabel(item)}`}
    >
      <DialogTitle>{checklistItemLabel(item)}</DialogTitle>
      <div className="mt-4 space-y-5">
        <Checkbox
          checked={isRequired}
          onChange={(e) => setIsRequired(e.target.checked)}
          label="Bắt buộc trước khi thi công"
          description="Mục bắt buộc còn Chưa xong thì kỹ thuật viên không bắt đầu thi công được."
        />
        <fieldset className="space-y-3">
          <legend className="mb-2 text-body font-medium text-fg">Tình trạng</legend>
          {options.map((option) => (
            <Radio
              key={option.value}
              name="checklist-status"
              value={option.value}
              checked={status === option.value}
              disabled={busy}
              onChange={() => setStatus(option.value)}
              label={option.label}
              description={option.description}
            />
          ))}
        </fieldset>
        <Field label="Ghi chú" htmlFor="checklist-note" optional hint="Tối đa 1.000 ký tự.">
          <Textarea
            id="checklist-note"
            rows={2}
            maxLength={NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </div>
      <DialogFooter className="items-center">
        <ErrorLine message={error} />
        <Button icon="close" variant="secondary" disabled={busy} onClick={onClose}>
          Huỷ
        </Button>
        <Button icon="save" variant="primary" disabled={unchanged || busy} onClick={() => void submit()}>
          {save.isPending ? 'Đang lưu…' : 'Lưu'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

export function ChecklistPanel({ project }: { project: InstallationStaffView }) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewingSurvey, setViewingSurvey] = useState(false)
  const editing = project.checklist.find((item) => item.itemId === editingId) ?? null
  // Backend giữ nguyên checklist từ lúc bắt đầu thi công (căn cứ của việc bắt đầu), dự án đã khép lại cũng vậy
  const locked = isFinal(project.status) || project.startedAt !== null
  return (
    <Panel>
      <PanelHeader title="Checklist trước khi thi công" />
      <PanelBody>
        <SurveyFeasibility surveyRequestId={project.surveyRequestId} onView={() => setViewingSurvey(true)} />
        {project.checklist.length === 0 ? (
          <p className="text-body text-fg-2">Dự án không có hạng mục nào.</p>
        ) : (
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
                  {!locked && (
                    <Button
                      variant="soft"
                      size="sm"
                      icon="edit"
                      className="mt-3"
                      onClick={() => setEditingId(item.itemId)}
                    >
                      Sửa
                      <span className="sr-only"> {checklistItemLabel(item)}</span>
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </PanelBody>
      {editing && !locked && (
        <ChecklistDialog key={editing.itemId} project={project} item={editing} onClose={() => setEditingId(null)} />
      )}
      {viewingSurvey && (
        <SurveyDetailDialog surveyRequestId={project.surveyRequestId} onClose={() => setViewingSurvey(false)} />
      )}
    </Panel>
  )
}
