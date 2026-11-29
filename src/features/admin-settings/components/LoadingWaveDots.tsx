type Props = {
  text?: string
  subtitle?: string
}

export function LoadingWaveDots({ text = 'Đang tải cấu hình AI', subtitle }: Props) {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <div className="flex items-center gap-1.5 text-body font-medium text-fg-2">
        <span>{text}…</span>
      </div>
      {subtitle && <p className="mt-2 text-meta text-fg-3">{subtitle}</p>}
    </div>
  )
}
