export type StackedPart = { key: string; label: string; value: number; percent: number; color: string }

// Thanh chia phần kèm chú thích từng phần: màu, tên, số lượng, tỉ lệ
export function StackedBar({ parts }: { parts: StackedPart[] }) {
  return (
    <div>
      <div aria-hidden className="flex h-2 w-full overflow-hidden rounded-control bg-surface-2">
        {parts.map((p) =>
          p.percent > 0 ? (
            <div
              key={p.key}
              style={{ width: `${p.percent}%`, backgroundColor: p.color }}
              title={`${p.label}: ${p.value} (${p.percent}%)`}
            />
          ) : null,
        )}
      </div>
      <dl className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-x-6 gap-y-1 text-body">
        {parts.map((p) => (
          <div key={p.key} className="flex items-baseline gap-2">
            {/* Tên tô màu của đoạn thay cho chấm màu; pha về màu chữ để đủ tương phản ở cả nền sáng và tối */}
            <dt className="min-w-0" style={{ color: `color-mix(in oklab, ${p.color} 70%, var(--fg))` }}>
              {p.label}
            </dt>
            <dd className="tnum ml-auto shrink-0 font-semibold text-fg">
              {p.value} <span className="font-normal text-fg-3">({p.percent}%)</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
