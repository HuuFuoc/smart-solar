import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Facts } from '@/features/pre-surveys/Facts'
import {
  cashConfirmFailure,
  technicianCashBody,
  type TechnicianCashBody,
} from '@/features/payments/technicianCashRules'
import { errorMessage } from '@/services/api/errors'
import { formatMoney } from '@/utils/format'

const vnd = (amount: number) => formatMoney(amount, 'VND')

// Kỹ thuật viên được giao xác nhận đã nhận đủ tiền mặt, như ứng dụng di động (Business V4): số tiền chỉ đọc, phải tích đã nhận đủ mới
// bấm được, một lệnh là khoản thành đã trả. Bấm hai lần chỉ gửi một lệnh. Mất mạng hoặc khoản vừa đổi thì đọc lại khoản: thấy đã trả
// thì coi như xong, không gửi lại. Không cập nhật lạc quan: chỉ báo đã nhận khi backend trả về

export function TechnicianCashConfirmDialog({
  paymentAttemptId,
  amount,
  facts,
  confirm,
  reload,
  onClose,
}: {
  paymentAttemptId: string
  amount: number
  /** Thu của khoản nào */
  facts: { k: string; v: string }[]
  confirm: (body: TechnicianCashBody) => Promise<unknown>
  /** Đọc lại khoản; true khi backend đã ghi đã trả */
  reload: () => Promise<boolean>
  onClose: () => void
}) {
  const [received, setReceived] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [waitUntil, setWaitUntil] = useState(0)
  const inFlight = useRef(false)

  function done(text: string) {
    toast.success(text)
    onClose()
  }

  async function send() {
    if (inFlight.current || !received || Date.now() < waitUntil) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      await confirm(technicianCashBody(paymentAttemptId, amount))
      done(`Đã xác nhận nhận ${vnd(amount)} tiền mặt. Khoản đã được ghi đã trả.`)
    } catch (e) {
      const failure = cashConfirmFailure(e)
      if (failure.action === 'rate-limited') setWaitUntil(Date.now() + failure.seconds * 1000)
      if (failure.action === 'reload' || failure.action === 'ambiguous') {
        const paid = await reload().catch(() => false)
        if (paid) {
          done('Khoản này đã được ghi đã trả.')
          return
        }
      }
      setError(errorMessage(e))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      dismissible={!busy}
      aria-label="Xác nhận đã nhận tiền mặt"
    >
      <DialogTitle>Xác nhận đã nhận tiền mặt</DialogTitle>
      <div className="mt-3 space-y-4">
        <Facts column items={[...facts, { k: 'Số tiền nhận', v: vnd(amount) }]} />
        <Checkbox
          label={`Tôi đã nhận đủ ${vnd(amount)} tiền mặt. Xác nhận xong không sửa được.`}
          checked={received}
          disabled={busy}
          onChange={() => setReceived(!received)}
        />
        {error && (
          <div role="alert">
            <Notice tone="danger">{error}</Notice>
          </div>
        )}
      </div>
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={busy} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="check_circle" variant="primary" disabled={busy || !received} onClick={() => void send()}>
          {busy ? 'Đang xác nhận…' : 'Xác nhận đã nhận tiền mặt'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
