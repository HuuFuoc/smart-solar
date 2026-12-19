import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, fieldMessageId, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import {
  canContinueRepair,
  continueRepairBody,
  finishBody,
  FINISH_NOTE_MAX,
  onSiteBlock,
  readiness,
  repairMethodsOf,
  repairTimeWarning,
  type Readiness,
} from '@/features/after-sales/technicianVisitRules'
import { useNow } from '@/hooks/useNow'
import { useWarrantyContextQuery } from '@/hooks/useStructuredAfterSales'
import { useContinueRepairMutation, useFinishOnSiteMutation } from '@/hooks/useTechnicianAfterSales'
import { isApiError, rateLimitedMessage } from '@/services/api/errors'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Buổi kiểm tra đã gửi kết quả kèm "ở lại công trình": chờ hệ thống xét bảo hành từng hạng mục và khách trả phần phải trả, rồi bắt đầu làm
// trong khung giờ còn lại của buổi. Backend quyết định có bắt đầu làm được không; không được thì kỹ thuật viên tự bấm kết thúc
// buổi chờ (FE không tự gọi), quản lý xếp buổi sửa riêng. Hết khung giờ thì backend tự kết thúc buổi bảo hành, bảo trì

const READINESS_TEXT: Record<Readiness, (count: number) => string> = {
  decision: (n) => `Còn ${n} hạng mục đang đánh giá bảo hành. Hệ thống tự xét khi đủ dữ liệu (ảnh của buổi, cách sửa).`,
  quotation: (n) =>
    `Còn ${n} hạng mục khách phải trả tiền chưa có báo giá. Bấm "Lập báo giá cho khách" ở khối Hạng mục.`,
  payment: (n) => `Còn ${n} hạng mục đã báo giá, chờ khách đồng ý và thanh toán.`,
  ready: (n) => `${n} hạng mục đã được phép làm. Bấm Bắt đầu làm.`,
  purchase: (n) =>
    `Còn ${n} hạng mục thay thiết bị mới khách tự trả, không báo giá sửa chữa. Mời khách mua thiết bị thay thế ở khối Thiết bị hư hỏng; xong thì kết thúc buổi.`,
  none: () => 'Không còn hạng mục nào được làm. Kết thúc buổi bảo hành, bảo trì.',
}

/**
 * Buổi chờ đã đóng ở nơi khác (hết khung giờ thì backend tự kết thúc, hoặc gửi từ máy khác): trang tải lại và khối này biến
 * mất cùng hộp thoại, nên báo bằng toast
 */
function noLongerWaiting(error: unknown) {
  if (!isApiError(error) || error.code !== 'AFTER_SALES_INVALID_STATE') return false
  toast.error('Buổi chờ đã kết thúc (hết khung giờ hoặc đã gửi từ máy khác). Trang đã tải lại trạng thái mới.')
  return true
}

export function OnSiteWaitPanel({ visit }: { visit: TechnicianVisitView }) {
  const proceed = useContinueRepairMutation()
  const finish = useFinishOnSiteMutation()
  const [blocked, setBlocked] = useState<{ title: string; body: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [finishing, setFinishing] = useState(false)
  const now = useNow()
  const busy = proceed.isPending || finish.isPending
  const context = useWarrantyContextQuery(visit.visitId)
  const status = readiness(visit.items, repairMethodsOf(context.data?.items))
  const warning = repairTimeWarning(visit, now)

  async function continueRepair() {
    setError(null)
    setBlocked(null)
    try {
      // Không hỏi linh kiện nữa: bấm Bắt đầu làm là đã có đủ để làm (thiếu thì kỹ thuật viên kết thúc buổi)
      await proceed.mutateAsync({ visitId: visit.visitId, body: continueRepairBody({ partsAvailable: true }) })
      toast.success('Đã bắt đầu làm trong buổi này. Sửa xong thì chụp ảnh và gửi báo cáo.')
    } catch (e) {
      if (noLongerWaiting(e)) return
      const block = isApiError(e) ? onSiteBlock(e.code) : null
      if (block) setBlocked(block)
      else setError(rateLimitedMessage(e))
    }
  }

  return (
    <Panel id="visit-onsite" className="scroll-mt-6">
      <PanelHeader title="Chờ tại công trình để bắt đầu làm" />
      <PanelBody className="space-y-4">
        {/* Đã được phép làm thì chỉ còn nút Bắt đầu làm; còn chờ (bảo hành, báo giá, thanh toán) thì báo đang chờ gì */}
        {status.state !== 'ready' && (
          <Notice tone={status.state === 'none' ? 'warn' : 'info'}>
            {READINESS_TEXT[status.state](status.count)} Trang tự cập nhật khi có thay đổi.
          </Notice>
        )}
        {canContinueRepair(visit) && warning && <p className="text-meta text-warn">{warning}</p>}

        {blocked && (
          <div role="alert">
            <Notice tone="warn" title={blocked.title}>
              {blocked.body}
            </Notice>
          </div>
        )}
        {error && (
          <div role="alert">
            <Notice tone="danger">{error}</Notice>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {canContinueRepair(visit) && (
            <Button icon="build" variant="primary" disabled={busy} onClick={() => void continueRepair()}>
              {proceed.isPending ? 'Đang gửi…' : 'Bắt đầu làm'}
            </Button>
          )}
          <Button icon="stop_circle" variant="warn" disabled={busy} onClick={() => setFinishing(true)}>
            Kết thúc buổi bảo hành, bảo trì
          </Button>
        </div>
      </PanelBody>

      <FinishDialog
        open={finishing}
        pending={finish.isPending}
        onClose={() => setFinishing(false)}
        onSubmit={async (note) => {
          try {
            await finish.mutateAsync({ visitId: visit.visitId, body: finishBody(note) })
            toast.success('Đã kết thúc buổi bảo hành, bảo trì. Quản lý sẽ xếp buổi sửa riêng.')
          } catch (e) {
            if (!noLongerWaiting(e)) throw e
          }
        }}
      />
    </Panel>
  )
}

/** Ghi chú không bắt buộc; lỗi thì giữ hộp thoại và hiện lỗi */
function FinishDialog({
  open,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean
  pending: boolean
  onClose: () => void
  onSubmit: (note: string) => Promise<unknown>
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    setError(null)
    try {
      await onSubmit(note)
      setNote('')
      onClose()
    } catch (e) {
      setError(rateLimitedMessage(e))
    }
  }

  return (
    <ModalDialog
      open={open}
      onOpenChange={(next) => !next && !pending && onClose()}
      dismissible={!pending}
      aria-label="Kết thúc buổi bảo hành, bảo trì?"
    >
      <DialogTitle>Kết thúc buổi bảo hành, bảo trì?</DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        Kết quả kiểm tra đã gửi được giữ nguyên. Bạn không sửa trong buổi này; quản lý sẽ xếp một buổi sửa riêng.
      </p>
      <Field
        label="Ghi chú"
        htmlFor="finish-note"
        optional
        hint="Ví dụ: Khách chưa thanh toán, thiếu quạt tản nhiệt."
        className="mt-4"
      >
        <Textarea
          id="finish-note"
          rows={2}
          maxLength={FINISH_NOTE_MAX}
          aria-describedby={fieldMessageId('finish-note')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      {error && (
        <div role="alert" className="mt-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={pending} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="stop_circle" variant="warn" disabled={pending} onClick={() => void submit()}>
          {pending ? 'Đang gửi…' : 'Kết thúc buổi bảo hành, bảo trì'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
