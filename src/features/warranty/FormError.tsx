import { Notice } from '@/components/common/ui/lists'
import { errorMessage } from '@/services/api/errors'

/** Lỗi của một lần gửi form */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <div role="alert">
      <Notice tone="danger">{errorMessage(error)}</Notice>
    </div>
  )
}
