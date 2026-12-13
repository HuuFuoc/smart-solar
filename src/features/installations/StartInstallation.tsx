import { useState } from 'react'
import { toast } from 'sonner'
import { Icon } from '@/components/common/stitch-ui/Icon'
import { Button } from '@/components/common/ui/button'
import { startBlockedText, windowText } from '@/features/installations/technicianInstallationDisplay'
import { useStartInstallationMutation } from '@/hooks/useTechnicianInstallations'
import { errorMessage } from '@/services/api/errors'
import type { InstallationTechnicianView } from '@/types/res/technicianInstallationsRes'

// Bắt đầu lắp đặt. Nút luôn bấm được: backend kiểm tra ngày, khung giờ, hợp đồng (đủ hai chữ ký, đã nhận 30%) và kết luận khảo sát rồi
// báo lý do ngay dưới nút nếu chưa cho
export function StartInstallation({ view }: { view: InstallationTechnicianView }) {
  const start = useStartInstallationMutation()
  const [error, setError] = useState<string | null>(null)
  const blocked = view.canStart ? null : startBlockedText(view.startBlockedReason)

  async function onStart() {
    if (start.isPending) return
    setError(null)
    try {
      await start.mutateAsync({ id: view.projectId })
      toast.success('Đã bắt đầu lắp đặt.')
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-body text-fg-2">
        Bạn đã nhận lắp đặt <span className="tnum text-fg">{windowText(view)}</span>.
        {view.canStart ? ' Tới công trình thì bấm bắt đầu.' : blocked && ` ${blocked}`}
      </p>
      <span className="flex flex-wrap items-center gap-3">
        <Button icon="play_arrow" variant="primary" disabled={start.isPending} onClick={() => void onStart()}>
          {start.isPending ? 'Đang bắt đầu…' : 'Bắt đầu lắp đặt'}
        </Button>
        {error && (
          <span className="flex items-center gap-1.5 text-body font-medium text-danger" role="alert">
            <Icon name="error" className="shrink-0 text-[20px]" />
            {error}
          </span>
        )}
      </span>
    </div>
  )
}
