import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { SignaturePad } from '@/features/contract-review/SignaturePad'
import { FormError } from '@/features/warranty/FormError'
import { useCompanySignMutation } from '@/hooks/useContractSigning'
import { useFileUpload } from '@/hooks/useFiles'
import type { SigningPackageView } from '@/types/res/contractSigningRes'

/**
 * Công ty ký sau khách. Người ký vẽ chữ ký mới cho từng hợp đồng. Lệnh ký gắn với đúng nội dung lúc mở hộp thoại: nội dung đổi trong
 * lúc đó thì phải đóng và đọc lại. Người chưa được uỷ quyền nhận lỗi của backend
 */
export function CompanySignDialog({ p, onClose }: { p: SigningPackageView; onClose: () => void }) {
  const sign = useCompanySignMutation(p.contractId)
  const { upload, uploading } = useFileUpload('CONTRACT_SIGNATURE')
  const [opened] = useState({ hash: p.documentHash, revision: p.approvedRevision, statement: p.statement })
  const [accepted, setAccepted] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  // Chữ ký đã tải lên mà lệnh ký lỗi thì lần sau dùng lại đúng tệp đó; vẽ lại thì tải tệp mới
  const [uploaded, setUploaded] = useState<{ file: File; fileId: string } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const busy = uploading || sign.isPending
  const changed = p.documentHash !== opened.hash || p.approvedRevision !== opened.revision

  async function submit() {
    if (busy || !file || !accepted) return
    setError(null)
    try {
      const fileId = uploaded?.file === file ? uploaded.fileId : (await upload(file)).fileId
      setUploaded({ file, fileId })
      await sign.mutateAsync({
        documentHash: opened.hash,
        approvedRevision: opened.revision,
        acceptTerms: true,
        acceptanceStatementVersion: opened.statement.version,
        signatureFileId: fileId,
      })
      toast.success('Công ty đã ký hợp đồng')
      onClose()
    } catch (e) {
      setError(e)
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      dismissible={!busy}
      className="max-w-xl"
      aria-label="Ký phần công ty"
    >
      <DialogTitle>Ký phần công ty</DialogTitle>
      <p className="mt-1 text-body text-fg-2">
        Hợp đồng {p.contractNumber}, bản đã duyệt số {opened.revision}. Ký xong không sửa hay rút lại được.
      </p>
      <div className="mt-4 space-y-4">
        <SignaturePad disabled={busy} onChange={setFile} />
        <Checkbox
          label="Tôi đã đọc toàn bộ hợp đồng và đồng ý ký"
          description={opened.statement.text}
          checked={accepted}
          disabled={busy}
          onChange={(e) => setAccepted(e.target.checked)}
        />
        {changed && <Notice tone="danger">Nội dung hợp đồng vừa đổi. Đóng hộp thoại và đọc lại trước khi ký.</Notice>}
        <FormError error={error} />
      </div>
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={busy} onClick={onClose}>
          Đóng
        </Button>
        <Button
          icon="draw"
          variant="primary"
          disabled={busy || !file || !accepted || changed}
          onClick={() => void submit()}
        >
          {uploading ? 'Đang tải chữ ký…' : sign.isPending ? 'Đang ký…' : 'Ký hợp đồng'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
