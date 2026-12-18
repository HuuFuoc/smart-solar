import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { BusyOverlay } from '@/components/common/ui/busy-overlay'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import {
  PUBLISH_NOTE_MAX,
  canReconfirmVersion,
  publishBody,
  shareConfirmationText,
} from '@/features/knowledge/knowledgeRules'
import { usePublishKnowledgeVersionMutation } from '@/hooks/useKnowledgeDocuments'
import { errorMessage, isApiError, rateLimitedMessage } from '@/services/api/errors'
import type { KnowledgeDocumentView, KnowledgeVersionView } from '@/types/res/knowledgeDocumentsRes'

// Công bố một phiên bản cho mọi tài khoản đã đăng nhập. Quản trị phải tự tick ô xác nhận mới gửi được; không tick sẵn.
// Cùng hộp này duyệt lại bản đang công bố của tài liệu chờ duyệt chia sẻ (backend giữ trạng thái, ghi thêm lượt duyệt)

export function KnowledgePublishDialog({
  document: d,
  version,
  onClose,
}: {
  document: KnowledgeDocumentView
  version: KnowledgeVersionView
  onClose: () => void
}) {
  const publish = usePublishKnowledgeVersionMutation()
  const [confirmed, setConfirmed] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const reconfirm = canReconfirmVersion(d, version)
  const noteTooLong = note.trim().length > PUBLISH_NOTE_MAX
  // Backend trả câu cảnh báo kèm lỗi 400 thì hiện đúng câu đó
  const warning = shareConfirmationText(publish.error)

  async function submit() {
    const body = publishBody(d, version.versionId, confirmed, note)
    if (publish.isPending || !body) return
    setError(null)
    try {
      await publish.mutateAsync({ id: d.documentId, body })
      toast.success(
        reconfirm
          ? `Đã duyệt chia sẻ bản ${version.versionNumber}. Trợ lý dùng tài liệu này từ bây giờ.`
          : `Đã công bố bản ${version.versionNumber}. Trợ lý dùng bản này từ bây giờ.`,
      )
      onClose()
    } catch (e) {
      if (isApiError(e) && e.code === 'RAG_STALE_REVISION') {
        toast.error(errorMessage(e))
        onClose()
        return
      }
      if (isApiError(e) && e.code === 'RAG_PUBLISH_CONFIRMATION_REQUIRED') setConfirmed(false)
      setError(rateLimitedMessage(e))
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !publish.isPending && onClose()}
      dismissible={!publish.isPending}
      aria-label={reconfirm ? 'Duyệt chia sẻ' : 'Công bố'}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <BusyOverlay
          show={publish.isPending}
          label={reconfirm ? 'Đang duyệt chia sẻ…' : `Đang công bố bản ${version.versionNumber}…`}
          detail="Chờ máy chủ trả lời, không đóng trang."
        />
        <DialogTitle>
          {reconfirm ? `Duyệt chia sẻ bản ${version.versionNumber}?` : `Công bố bản ${version.versionNumber}?`}
        </DialogTitle>
        <div className="mt-4 space-y-4">
          {!reconfirm && d.publishedVersionId && (
            <p className="text-body text-fg-2">Bản đang công bố được thay ra cùng lúc.</p>
          )}
          <Notice tone="warn">{warning}</Notice>
          <Checkbox
            checked={confirmed}
            disabled={publish.isPending}
            onChange={(e) => setConfirmed(e.target.checked)}
            label="Tôi đã đọc nội dung và đồng ý chia sẻ cho mọi người dùng đã đăng nhập"
          />
          <Field
            label="Ghi chú"
            optional
            htmlFor="kb-publish-note"
            error={noteTooLong ? `Tối đa ${PUBLISH_NOTE_MAX} ký tự.` : undefined}
          >
            <Textarea
              id="kb-publish-note"
              rows={3}
              value={note}
              disabled={publish.isPending}
              aria-invalid={noteTooLong || undefined}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          {error && (
            <div role="alert">
              <Notice tone="danger">{error}</Notice>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button icon="close" variant="secondary" disabled={publish.isPending} onClick={onClose}>
            Huỷ
          </Button>
          <Button
            icon="publish"
            type="submit"
            variant="primary"
            disabled={publish.isPending || !confirmed || noteTooLong}
          >
            {publish.isPending ? 'Đang lưu…' : reconfirm ? 'Duyệt chia sẻ' : 'Công bố'}
          </Button>
        </DialogFooter>
      </form>
    </ModalDialog>
  )
}
