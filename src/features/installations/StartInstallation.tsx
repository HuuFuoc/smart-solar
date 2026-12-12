import { useState } from 'react'
import { toast } from 'sonner'
import { SAFETY_CHECK_STATUSES, START_CONFIRMABLE_REASONS } from '@/common/installation'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Textarea } from '@/components/common/ui/field'
import { FileButton } from '@/components/common/ui/file-button'
import { acceptFor, fileProblem, fileTypesText, maxSizeText } from '@/features/files/fileDisplay'
import { ErrorLine } from '@/features/installation-projects/formParts'
import { formatDateTime } from '@/features/pre-surveys/preSurveyDisplay'
import { startBlockedText, windowText } from '@/features/installations/technicianInstallationDisplay'
import { useFileUpload } from '@/hooks/useFiles'
import { useSafetyCheckMutation, useStartInstallationMutation } from '@/hooks/useTechnicianInstallations'
import { errorMessage } from '@/services/api/errors'
import type { InstallationTechnicianView } from '@/types/res/technicianInstallationsRes'

// Bắt đầu lắp đặt (backend 41c6517): không còn chờ quản lý duyệt. Tới công trình, kỹ thuật viên xác nhận an toàn và khớp khảo sát rồi
// bắt đầu trong một lệnh; công trình chưa an toàn hoặc khác khảo sát thì báo sự cố (ảnh tuỳ chọn), lệnh bắt đầu bị chặn tới khi đánh giá
// lại. Điều kiện còn lại (hợp đồng, khảo sát, giấy tờ) đọc từ `startBlockedReason` của backend

const NOTE_MAX = 1000
const PHOTO_MAX = 10
const PHOTO = 'INSTALLATION_EVIDENCE'

function ConfirmStartDialog({
  view,
  issueReported,
  onClose,
}: {
  view: InstallationTechnicianView
  issueReported: boolean
  onClose: () => void
}) {
  const start = useStartInstallationMutation()
  const [safe, setSafe] = useState(false)
  const [matches, setMatches] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const busy = start.isPending

  async function submit() {
    setError(null)
    if (busy) return
    if (!safe || !matches) return setError('Đánh dấu cả hai xác nhận trước khi bắt đầu.')
    if (issueReported && !note.trim()) return setError('Ghi cách đã xử lý sự cố đã báo.')
    try {
      await start.mutateAsync({ id: view.projectId, note: note.trim() || null })
      toast.success('Đã bắt đầu lắp đặt.')
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      dismissible={!busy}
      className="max-w-lg"
      aria-label="Xác nhận an toàn và bắt đầu lắp đặt"
    >
      <DialogTitle>Xác nhận tại công trình</DialogTitle>
      <div className="mt-4 space-y-4">
        <Checkbox
          checked={safe}
          disabled={busy}
          onChange={(e) => setSafe(e.target.checked)}
          label="Công trình an toàn để thi công"
          description="Lối lên mái, điểm neo, khu vực đặt thiết bị và điện đã kiểm tra."
        />
        <Checkbox
          checked={matches}
          disabled={busy}
          onChange={(e) => setMatches(e.target.checked)}
          label="Hiện trạng khớp biên bản khảo sát"
        />
        <Field
          label={issueReported ? 'Cách đã xử lý sự cố' : 'Ghi chú'}
          htmlFor="start-note"
          required={issueReported}
          optional={!issueReported}
          hint="Tối đa 1.000 ký tự."
        >
          <Textarea
            id="start-note"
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
        <Button icon="play_arrow" variant="primary" disabled={busy} onClick={() => void submit()}>
          {busy ? 'Đang bắt đầu…' : 'Bắt đầu lắp đặt'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

function ReportIssueDialog({ view, onClose }: { view: InstallationTechnicianView; onClose: () => void }) {
  const report = useSafetyCheckMutation()
  const upload = useFileUpload(PHOTO)
  const [unsafe, setUnsafe] = useState(false)
  const [different, setDifferent] = useState(false)
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [uploaded, setUploaded] = useState<Map<File, string>>(() => new Map())
  const [error, setError] = useState<string | null>(null)
  const busy = report.isPending || upload.uploading

  function pick(files: File[]) {
    const problem = files.map((f) => fileProblem(f, PHOTO)).find(Boolean)
    if (problem) return setError(problem)
    setError(null)
    setPhotos((current) => [...current, ...files].slice(0, PHOTO_MAX))
  }

  async function submit() {
    setError(null)
    if (busy) return
    if (!unsafe && !different) return setError('Chọn ít nhất một vấn đề.')
    if (!note.trim()) return setError('Mô tả vấn đề ở công trình.')
    try {
      // Ảnh đã tải ở lần gửi lỗi trước thì dùng lại, không tải lại
      const ids: string[] = []
      for (const file of photos) {
        const id = uploaded.get(file) ?? (await upload.upload(file)).fileId
        setUploaded((current) => new Map(current).set(file, id))
        ids.push(id)
      }
      await report.mutateAsync({
        id: view.projectId,
        siteSafe: !unsafe,
        matchesSurvey: !different,
        note: note.trim(),
        evidenceFileIds: ids,
      })
      toast.success('Đã báo sự cố. Quản lý và quản trị đã được thông báo.')
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      dismissible={!busy}
      className="max-w-lg"
      aria-label="Báo công trình chưa an toàn hoặc khác khảo sát"
    >
      <DialogTitle>Báo sự cố tại công trình</DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        Chưa bắt đầu lắp đặt được tới khi bạn đánh giá lại. Hợp đồng và thanh toán không thay đổi.
      </p>
      <div className="mt-4 space-y-4">
        <Checkbox
          checked={unsafe}
          disabled={busy}
          onChange={(e) => setUnsafe(e.target.checked)}
          label="Công trình chưa an toàn để thi công"
        />
        <Checkbox
          checked={different}
          disabled={busy}
          onChange={(e) => setDifferent(e.target.checked)}
          label="Hiện trạng khác biên bản khảo sát"
        />
        <Field label="Mô tả" htmlFor="issue-note" required hint="Tối đa 1.000 ký tự.">
          <Textarea
            id="issue-note"
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <section aria-labelledby="issue-photos" className="space-y-2">
          <h3 id="issue-photos" className="text-body font-medium text-fg">
            Ảnh hiện trường ({photos.length}/{PHOTO_MAX})
          </h3>
          {photos.length > 0 && (
            <ul className="space-y-1">
              {photos.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-3 text-body text-fg">
                  <span className="min-w-0 truncate">{f.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="close"
                    disabled={busy}
                    onClick={() => setPhotos((current) => current.filter((x) => x !== f))}
                  >
                    Bỏ<span className="sr-only"> {f.name}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <FileButton
            size="sm"
            icon="add_a_photo"
            accept={acceptFor(PHOTO)}
            capture="environment"
            multiple
            disabled={busy || photos.length >= PHOTO_MAX}
            onFiles={pick}
          >
            Thêm ảnh
          </FileButton>
          <p className="text-meta text-fg-3">
            {fileTypesText(PHOTO)}, tối đa {maxSizeText(PHOTO)} mỗi ảnh.
          </p>
        </section>
      </div>
      <DialogFooter className="items-center">
        <ErrorLine message={error} />
        <Button icon="close" variant="secondary" disabled={busy} onClick={onClose}>
          Huỷ
        </Button>
        <Button icon="report" variant="warn" disabled={busy} onClick={() => void submit()}>
          {busy ? 'Đang gửi…' : 'Gửi báo sự cố'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

export function StartInstallation({ view }: { view: InstallationTechnicianView }) {
  const [dialog, setDialog] = useState<'start' | 'issue' | null>(null)
  const reason = view.startBlockedReason
  const confirmable = view.canStart || !reason || START_CONFIRMABLE_REASONS.includes(reason)
  const safety = view.startConditions?.safetyCheckStatus ?? null
  const issueReported = safety === 'ISSUE_REPORTED' || reason === 'INSTALLATION_SITE_ISSUE_REPORTED'
  const safetyMeta = safety ? SAFETY_CHECK_STATUSES[safety] : null

  return (
    <div className="space-y-3">
      <p className="text-body text-fg-2">
        Bạn đã nhận lắp đặt <span className="tnum text-fg">{windowText(view)}</span>.
        {confirmable
          ? ' Tới công trình, kiểm tra an toàn rồi bắt đầu.'
          : ` ${startBlockedText(reason) ?? 'Chưa bắt đầu được.'}`}
      </p>
      {safetyMeta && (
        <div className="space-y-1">
          <Badge tone={safetyMeta.tone}>{safetyMeta.label}</Badge>
          {view.startConditions?.safetyCheckedAt && (
            <p className="tnum text-meta text-fg-2">Ghi lúc {formatDateTime(view.startConditions.safetyCheckedAt)}</p>
          )}
          {view.startConditions?.safetyCheckNote && (
            <p className="text-body whitespace-pre-line text-fg">{view.startConditions.safetyCheckNote}</p>
          )}
        </div>
      )}
      <span className="flex flex-wrap items-center gap-3">
        <Button icon="play_arrow" variant="primary" disabled={!confirmable} onClick={() => setDialog('start')}>
          {issueReported ? 'Đánh giá lại và bắt đầu' : 'Xác nhận an toàn và bắt đầu'}
        </Button>
        <Button icon="report" variant="secondary" onClick={() => setDialog('issue')}>
          Báo công trình chưa an toàn
        </Button>
      </span>
      {dialog === 'start' && (
        <ConfirmStartDialog view={view} issueReported={issueReported} onClose={() => setDialog(null)} />
      )}
      {dialog === 'issue' && <ReportIssueDialog view={view} onClose={() => setDialog(null)} />}
    </div>
  )
}
