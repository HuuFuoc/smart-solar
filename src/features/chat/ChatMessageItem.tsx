import { Badge } from '@/components/common/ui/badge'
import { CHAT_ROLES } from '@/common/chat'
import { AdvisorResult } from '@/features/chat/AdvisorResult'
import { answerStateMeta } from '@/features/chat/chatDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import type { ChatMessageView, SolarAdvisorView } from '@/types/res/chatRes'
import { cx } from '@/utils/cx'

// Một tin nhắn trong cuộc trò chuyện. Trợ lý chỉ hiện câu trả lời và nhãn trạng thái (không hiện nguồn RAG, lời lưu ý).

export function ChatMessageItem({
  message,
  advisor,
  reason,
}: {
  message: ChatMessageView
  /** Không còn hiển thị; giữ để nơi gọi khỏi phải đổi */
  notice?: string
  /** `insufficientReason` nhận lúc gửi; xem lại lịch sử thì không có */
  reason?: string
  /** Kết quả trợ lý cấu hình, chỉ có với câu trả lời nhận trong lần dùng trang này */
  advisor?: SolarAdvisorView
  /** Không còn hiển thị nguồn; giữ để nơi gọi khỏi phải đổi */
  documentHref?: (documentId: string) => string
}) {
  const isUser = message.role === CHAT_ROLES.USER
  const state = isUser ? null : answerStateMeta(message, reason)

  return (
    <li className={cx('flex', isUser ? 'justify-end' : 'justify-start')}>
      <article
        aria-label={isUser ? 'Câu hỏi của bạn' : 'Trợ lý trả lời'}
        className={cx('min-w-0 max-w-[85%]', isUser && 'text-right')}
      >
        {!isUser && <p className="mb-1 text-meta font-medium text-fg-2">Trợ lý Smart Solar</p>}

        <div
          className={cx(
            'inline-block max-w-full rounded-container px-4 py-3 text-left text-body break-words whitespace-pre-wrap',
            isUser ? 'bg-accent text-on-accent' : 'border border-line bg-panel text-fg',
          )}
        >
          {message.content}
        </div>

        {!isUser && advisor && <AdvisorResult advisor={advisor} />}

        {state && !advisor && (
          <div className="mt-2 text-left">
            <Badge tone={state.tone}>{state.label}</Badge>
          </div>
        )}

        <p className="tnum mt-1.5 text-meta text-fg-3">{formatMoment(message.createdAt)}</p>
      </article>
    </li>
  )
}

