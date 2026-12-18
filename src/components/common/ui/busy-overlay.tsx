import { Icon } from '@/components/common/stitch-ui/Icon'

// Lớp phủ cả màn hình khi một thao tác ghi đang chạy (tải tệp, công bố…): chặn bấm thêm cho tới khi máy chủ trả lời. Hiện đúng lúc
// request còn chạy, không tự đặt thời gian. Đặt bên trong hộp thoại đang mở thì vẫn nằm trên hộp thoại (cùng lớp top layer)
export function BusyOverlay({ show, label, detail }: { show: boolean; label: string; detail?: string }) {
  if (!show) return null
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex cursor-wait items-center justify-center bg-scrim p-4"
    >
      <div className="flex max-w-sm items-center gap-3 rounded-container border border-line bg-panel px-5 py-4 shadow-pop">
        <Icon name="progress_activity" className="animate-spin text-[24px] text-accent-fg" />
        <div className="min-w-0">
          <p className="text-body font-semibold text-fg">{label}</p>
          {detail && <p className="text-meta text-fg-2">{detail}</p>}
        </div>
      </div>
    </div>
  )
}
