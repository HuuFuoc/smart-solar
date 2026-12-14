import { parseTerms } from '@/features/contracts/contractTerms'
import { cx } from '@/utils/cx'

// Điều khoản hợp đồng / báo giá đúng như máy chủ trả (backend 9a1b0f6: không giới hạn độ dài, có khi trên 20.000 ký tự). Dòng
// "ĐIỀU n. …" (và các dòng IN HOA khác) thành tiêu đề, điều "1.1." thụt đầu dòng, giữ nguyên xuống dòng; không cắt, không thêm "…",
// không đổi chữ nào. Khung có thanh cuộn để trang không bị kéo quá dài

export function TermsText({ text, className }: { text: string; className?: string }) {
  const sections = parseTerms(text)
  return (
    <div className={cx('max-h-[32rem] overflow-y-auto pr-2 text-body text-fg-2 [overflow-wrap:anywhere]', className)}>
      <div className="space-y-4">
        {sections.map((s, i) => (
          <section key={`${i}-${s.heading ?? ''}`} className="space-y-1.5">
            {s.heading && <h3 className="text-body font-semibold text-fg">{s.heading}</h3>}
            {s.lines.map((l, j) =>
              l.kind === 'item' ? (
                <p key={j} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
                  <span className="tnum">{l.number}.</span>
                  <span className="whitespace-pre-line">{l.text}</span>
                </p>
              ) : (
                <p key={j} className="whitespace-pre-line">
                  {l.text}
                </p>
              ),
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
