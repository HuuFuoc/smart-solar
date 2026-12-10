import { useState } from 'react'
import { FileButton } from '@/components/common/ui/file-button'
import { acceptFor, fileProblem } from '@/features/files/fileDisplay'

// Một ô chọn ảnh giữ tệp trong form (chưa tải lên): ảnh thiết bị, ảnh tem serial, ảnh giấy của hãng. Tải lên lúc gửi form

const PURPOSE = 'SERVICE_EVIDENCE'

export function PhotoPick({
  label,
  file,
  onChange,
  disabled,
}: {
  label: string
  file: File | null
  onChange: (file: File) => void
  disabled?: boolean
}) {
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-body font-medium text-fg">{label}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <FileButton
          variant="soft"
          size="sm"
          icon="add_a_photo"
          accept={acceptFor(PURPOSE)}
          capture="environment"
          disabled={disabled}
          onFiles={([picked]) => {
            if (!picked) return
            const issue = fileProblem(picked, PURPOSE)
            setProblem(issue)
            if (!issue) onChange(picked)
          }}
        >
          {file ? 'Chọn ảnh khác' : 'Chụp / chọn ảnh'}
        </FileButton>
        <span className="min-w-0 truncate text-meta text-fg-2">{file ? file.name : 'Chưa có ảnh'}</span>
      </div>
      {problem && (
        <p role="alert" className="text-meta text-danger">
          {problem}
        </p>
      )}
    </div>
  )
}
