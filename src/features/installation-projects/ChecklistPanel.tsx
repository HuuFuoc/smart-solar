import { useState } from 'react'
import { toast } from 'sonner'
import { CHECKLIST_ITEMS, CHECKLIST_STATUSES, RETIRED_READINESS_ITEMS } from '@/common/installation'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Radio, Textarea } from '@/components/common/ui/field'
import { FileButton } from '@/components/common/ui/file-button'
import { Progress } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { acceptFor, fileProblem, fileTypesText, maxSizeText } from '@/features/files/fileDisplay'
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
import { useFileUpload } from '@/hooks/useFiles'
import { useChecklistItemMutation } from '@/hooks/useManagerInstallations'
import { useStaffOnSiteSurveyQuery } from '@/hooks/useOnSiteSurvey'
import type { ChecklistItemView, ChecklistStatus, InstallationStaffView } from '@/types/res/managerInstallationsRes'

// Giấy tờ pháp lý trước khi thi công (backend 41c6517): checklist chỉ còn giấy tờ, giấy tờ nào bắt buộc do biên bản khảo sát quyết định
// (`requiredPermits`; biên bản chưa đánh giá thì mọi giấy tờ bắt buộc). Chỉ quản lý ghi nhận, quản trị xem. Mỗi lần lưu gửi đủ
// isRequired, status, evidenceFileId, note vì backend ghi đè cả mục; `revision` là revision của dự án. Mục của bước duyệt sẵn sàng cũ
// còn trên dự án cũ thì chỉ hiện làm lịch sử, không chặn bắt đầu

const NOTE_MAX = 1000
const DOCUMENT = 'PROJECT_DOCUMENT'

const isDocument = (code: string) => code in CHECKLIST_ITEMS
const isRetired = (code: string) => code in RETIRED_READINESS_ITEMS

/** Giấy tờ khảo sát yêu cầu cho công trình; null khi chưa đọc được biên bản */
function useRequiredDocuments(surveyRequestId: string) {
  const survey = useStaffOnSiteSurveyQuery(surveyRequestId).data
  if (survey === undefined) return null
  const permits = survey?.status === 'COMPLETED' ? survey.data.requiredPermits : null
  return new Set(permits ?? Object.keys(CHECKLIST_ITEMS))
}

function ChecklistDialog({
  project,
  item,
  mandatory,
  onClose,
}: {
  project: InstallationStaffView
  item: ChecklistItemView
  mandatory: boolean
  onClose: () => void
}) {
  const [isRequired, setIsRequired] = useState(item.isRequired || mandatory)
  const [status, setStatus] = useState<ChecklistStatus>(item.status)
  const [note, setNote] = useState(item.note ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [fileId, setFileId] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const save = useChecklistItemMutation(project.projectId)
  const upload = useFileUpload(DOCUMENT)
  const busy = save.isPending || upload.uploading
  const waived = (item.isRequired && !isRequired) || (status === 'NOT_APPLICABLE' && item.status !== 'NOT_APPLICABLE')
  const unchanged =
    isRequired === item.isRequired && status === item.status && note.trim() === (item.note ?? '') && file === null

  function pick(files: File[]) {
    const picked = files[0]!
    setFile(picked)
    setFileId(null)
    setFileError(fileProblem(picked, DOCUMENT))
  }

  async function submit() {
    setError(null)
    if (busy || fileError) return
    if (waived && !note.trim()) return setError('Ghi lý do không cần hoặc không áp dụng giấy tờ này.')
    if (mandatory && status === 'NOT_APPLICABLE' && !file && !item.evidenceFileId)
      return setError('Miễn giấy tờ khảo sát yêu cầu cần kèm tài liệu căn cứ.')
    try {
      // Tải xong mà lưu lỗi thì lần sau dùng lại tệp đã tải
      const uploaded = file ? (fileId ?? (await upload.upload(file)).fileId) : null
      if (uploaded) setFileId(uploaded)
      await save.mutateAsync({
        itemId: item.itemId,
        body: {
          revision: project.revision,
          isRequired: mandatory || isRequired,
          status,
          evidenceFileId: status === CHECKLIST_STATUSES.pending ? null : (uploaded ?? item.evidenceFileId),
          note: note.trim() || null,
        },
      })
      toast.success(`Đã lưu ${checklistItemLabel(item)}.`)
      onClose()
    } catch (e) {
      setError(installationErrorMessage(e))
    }
  }

  const options: { value: ChecklistStatus; label: string; description: string }[] = [
    { value: 'PENDING', label: checklistStatusLabel('PENDING'), description: 'Chưa có giấy tờ.' },
    {
      value: 'SATISFIED',
      label: checklistStatusLabel('SATISFIED'),
      description: 'Đã có giấy tờ hợp lệ. Đính kèm bản chụp nếu có.',
    },
    {
      value: 'NOT_APPLICABLE',
      label: checklistStatusLabel('NOT_APPLICABLE'),
      description: mandatory
        ? 'Chỉ khi có quy định miễn đã được duyệt, kèm tài liệu căn cứ và lý do.'
        : 'Công trình này không cần giấy tờ này. Ghi lý do.',
    },
  ]

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      dismissible={!busy}
      className="max-w-lg"
      aria-label={`Ghi nhận ${checklistItemLabel(item)}`}
    >
      <DialogTitle>{checklistItemLabel(item)}</DialogTitle>
      <div className="mt-4 space-y-5">
        <Checkbox
          checked={mandatory || isRequired}
          disabled={mandatory || busy}
          onChange={(e) => setIsRequired(e.target.checked)}
          label="Bắt buộc trước khi thi công"
          description={
            mandatory
              ? 'Biên bản khảo sát yêu cầu giấy tờ này, không bỏ được.'
              : 'Giấy tờ bắt buộc còn Chưa xong thì kỹ thuật viên không bắt đầu thi công được.'
          }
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
        {status !== 'PENDING' && (
          <section aria-labelledby="checklist-document" className="space-y-2">
            <h3 id="checklist-document" className="text-body font-medium text-fg">
              Tài liệu
            </h3>
            <p className="text-body text-fg-2">
              {file ? (
                <span className="font-medium text-fg">{file.name}</span>
              ) : item.evidenceFileId ? (
                'Đã có tệp đính kèm, chọn tệp khác để thay.'
              ) : (
                'Chưa đính kèm tệp.'
              )}
            </p>
            <FileButton size="sm" icon="upload_file" accept={acceptFor(DOCUMENT)} disabled={busy} onFiles={pick}>
              {file || item.evidenceFileId ? 'Chọn tệp khác' : 'Chọn tệp'}
            </FileButton>
            {upload.progress !== null && (
              <Progress value={Math.round(upload.progress * 100)} label="Đang tải tài liệu lên" />
            )}
            {fileError ? (
              <p className="text-meta text-danger" role="alert">
                {fileError}
              </p>
            ) : (
              <p className="text-meta text-fg-3">
                {fileTypesText(DOCUMENT)}, tối đa {maxSizeText(DOCUMENT)}.
              </p>
            )}
          </section>
        )}
        <Field
          label={waived ? 'Lý do' : 'Ghi chú'}
          htmlFor="checklist-note"
          optional={!waived}
          required={waived}
          hint="Ví dụ số văn bản, ngày cấp. Tối đa 1.000 ký tự."
        >
          <Textarea
            id="checklist-note"
            rows={2}
            maxLength={NOTE_MAX}
            value={note}
            disabled={busy}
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
          {busy ? 'Đang lưu…' : 'Lưu'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

function itemTone(item: ChecklistItemView, missing: boolean) {
  if (item.status === 'SATISFIED') return 'ok' as const
  return missing ? ('warn' as const) : ('neutral' as const)
}

export function ChecklistPanel({ project, canEdit }: { project: InstallationStaffView; canEdit: boolean }) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewingSurvey, setViewingSurvey] = useState(false)
  const required = useRequiredDocuments(project.surveyRequestId)
  const missing = new Set(project.startConditions?.missingDocuments ?? [])
  const current = project.checklist.filter((item) => !isRetired(item.code))
  const retired = project.checklist.filter((item) => isRetired(item.code))
  const editing = current.find((item) => item.itemId === editingId) ?? null
  // Backend giữ nguyên checklist từ lúc bắt đầu thi công (căn cứ của việc bắt đầu), dự án đã khép lại cũng vậy
  const locked = !canEdit || isFinal(project.status) || project.startedAt !== null
  const mandatory = (item: ChecklistItemView) => isDocument(item.code) && (required?.has(item.code) ?? item.isRequired)

  return (
    <Panel>
      <PanelHeader title="Giấy tờ pháp lý" />
      <PanelBody>
        <SurveyFeasibility surveyRequestId={project.surveyRequestId} onView={() => setViewingSurvey(true)} />
        {current.length === 0 ? (
          <p className="text-body text-fg-2">Khảo sát không yêu cầu giấy tờ nào.</p>
        ) : (
          <ul className="divide-y divide-line">
            {current.map((item) => {
              const text = checklistItemText(item)
              const meta = [
                mandatory(item) ? 'Bắt buộc theo khảo sát' : item.isRequired ? 'Bắt buộc' : 'Không bắt buộc',
                item.evidenceFileId ? 'Có tệp đính kèm' : null,
                item.verifiedAt ? `Ghi nhận lúc ${formatMoment(item.verifiedAt)}` : null,
              ].filter(Boolean)
              return (
                <li key={item.itemId} className="py-4 first:pt-0 last:pb-0">
                  <p className="font-medium text-fg">{checklistItemLabel(item)}</p>
                  <p className="mt-1">
                    <Badge tone={itemTone(item, missing.has(item.code))}>{checklistStatusLabel(item.status)}</Badge>
                  </p>
                  {text && <p className="mt-1 text-body text-fg-2">{text}</p>}
                  {item.note && <p className="mt-1 text-body text-fg-2">{item.note}</p>}
                  <p className="tnum mt-1 text-meta text-fg-3">{meta.join('. ')}</p>
                  {!locked && (
                    <Button
                      variant="soft"
                      size="sm"
                      icon="edit"
                      className="mt-3"
                      onClick={() => setEditingId(item.itemId)}
                    >
                      Ghi nhận
                      <span className="sr-only"> {checklistItemLabel(item)}</span>
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {retired.length > 0 && (
          <details className="mt-4 border-t border-line pt-4">
            <summary className="cursor-pointer text-body font-medium text-fg">
              Mục duyệt sẵn sàng cũ ({retired.length}), chỉ lưu lịch sử
            </summary>
            <ul className="mt-3 space-y-2">
              {retired.map((item) => (
                <li key={item.itemId} className="text-body text-fg-2">
                  {RETIRED_READINESS_ITEMS[item.code]}: {checklistStatusLabel(item.status).toLocaleLowerCase('vi')}
                  {item.note ? `. ${item.note}` : ''}
                </li>
              ))}
            </ul>
          </details>
        )}
      </PanelBody>
      {editing && !locked && (
        <ChecklistDialog
          key={editing.itemId}
          project={project}
          item={editing}
          mandatory={mandatory(editing)}
          onClose={() => setEditingId(null)}
        />
      )}
      {viewingSurvey && (
        <SurveyDetailDialog surveyRequestId={project.surveyRequestId} onClose={() => setViewingSurvey(false)} />
      )}
    </Panel>
  )
}
