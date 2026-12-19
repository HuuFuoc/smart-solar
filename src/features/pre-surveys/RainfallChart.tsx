import { useId, useState, type KeyboardEvent } from 'react'
import { columnPath, niceStep } from '@/features/pre-surveys/chartGeometry'
import { MONTH_NAMES, formatKwh } from '@/features/pre-surveys/simulationDisplay'
import type { RainfallBar } from '@/features/pre-surveys/simulationOutcome'
import { useElementWidth } from '@/hooks/useElementWidth'

// Biểu đồ cột nhỏ lượng mưa T1 đến T12 (mm) trong mục khí hậu, cùng kiểu với biểu đồ sản lượng. Số lấy nguyên từ
// climate.context.monthly[].precipitationMm: tháng không có số thì không vẽ cột và ghi "chưa có số liệu", không coi là 0 mm.
// Bảng khí hậu ngay bên dưới đã có cột Mưa (mm) nên không lặp bảng số liệu ở đây

const MARGIN = { top: 20, right: 8, bottom: 26, left: 44 }
/** Thấp hơn biểu đồ sản lượng: đây là số tham khảo trong mục gập */
const PLOT_HEIGHT = { min: 110, max: 150, ratio: 0.16 }
const BAR_MAX = 18

const monthValue = (bar: RainfallBar) => (bar.mm === null ? 'chưa có số liệu' : `${formatKwh(bar.mm)} mm`)

export function RainfallChart({ bars }: { bars: RainfallBar[] }) {
  const [boxRef, width] = useElementWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const hintId = useId()
  if (bars.length === 0) return null

  const values = bars.map((bar) => bar.mm ?? 0)
  const max = Math.max(...values, 0)
  const step = niceStep(max || 1)
  const top = Math.ceil((max || 1) / step) * step
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)

  const plotW = Math.max(0, width - MARGIN.left - MARGIN.right)
  const plotH = Math.round(Math.min(PLOT_HEIGHT.max, Math.max(PLOT_HEIGHT.min, width * PLOT_HEIGHT.ratio)))
  const band = plotW / bars.length
  const barW = Math.min(BAR_MAX, band * 0.6)
  const y = (v: number) => MARGIN.top + plotH - (v / top) * plotH
  const cx = (i: number) => MARGIN.left + band * i + band / 2
  const shortLabels = band < 30

  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    const last = bars.length - 1
    const current = active ?? 0
    const next =
      e.key === 'ArrowRight'
        ? Math.min(last, current + 1)
        : e.key === 'ArrowLeft'
          ? Math.max(0, current - 1)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : null
    if (next !== null) {
      e.preventDefault()
      setActive(next)
    } else if (e.key === 'Escape') setActive(null)
  }

  const current = active === null ? null : bars[active]!
  return (
    <div>
      <div ref={boxRef} className="relative w-full">
        {width > 0 && (
          <svg
            width={width}
            height={MARGIN.top + plotH + MARGIN.bottom}
            role="group"
            aria-label="Biểu đồ lượng mưa theo tháng, mm"
            aria-describedby={hintId}
            tabIndex={0}
            className="block rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            onKeyDown={onKeyDown}
            onFocus={() => setActive((a) => a ?? 0)}
            onBlur={() => setActive(null)}
            onPointerLeave={() => setActive(null)}
          >
            <g aria-hidden>
              {ticks.map((t) => (
                <g key={t}>
                  <line
                    x1={MARGIN.left}
                    x2={MARGIN.left + plotW}
                    y1={y(t)}
                    y2={y(t)}
                    className={t === 0 ? 'stroke-line-2' : 'stroke-line'}
                    strokeWidth="1"
                  />
                  <text x={MARGIN.left - 8} y={y(t) + 4} textAnchor="end" className="tnum fill-fg-3 text-meta">
                    {formatKwh(t)}
                  </text>
                </g>
              ))}
              {bars.map((bar, i) => (
                <g key={bar.month}>
                  {active === i && (
                    <rect x={cx(i) - band / 2} y={MARGIN.top} width={band} height={plotH} className="fill-hover" />
                  )}
                  {bar.mm !== null && bar.mm > 0 && (
                    <path
                      d={columnPath(cx(i) - barW / 2, y(bar.mm), barW, Math.max(0, y(0) - y(bar.mm)))}
                      className="fill-info"
                    />
                  )}
                  <text
                    x={cx(i)}
                    y={MARGIN.top + plotH + 17}
                    textAnchor="middle"
                    className={active === i ? 'fill-fg text-meta font-semibold' : 'fill-fg-3 text-meta'}
                  >
                    {shortLabels ? bar.month : bar.label}
                  </text>
                  <rect
                    x={cx(i) - band / 2}
                    y={MARGIN.top}
                    width={band}
                    height={plotH}
                    fill="transparent"
                    onPointerEnter={() => setActive(i)}
                    onPointerDown={() => setActive(i)}
                  />
                </g>
              ))}
            </g>
          </svg>
        )}
        {current && (
          <div
            aria-hidden
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-container border border-line bg-panel px-3 py-2 shadow-pop"
            style={{
              left: Math.min(Math.max(cx(active!), 64), width - 64),
              top: Math.max(0, y(current.mm ?? 0) - 8),
            }}
          >
            <p className="tnum text-body font-semibold whitespace-nowrap text-fg">{monthValue(current)}</p>
            <p className="text-meta whitespace-nowrap text-fg-2">{MONTH_NAMES[current.month - 1]}</p>
          </div>
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        {current ? `${MONTH_NAMES[current.month - 1]}: lượng mưa ${monthValue(current)}` : ''}
      </p>
      <p id={hintId} className="mt-1 text-meta text-fg-3">
        Lượng mưa trung bình tháng (mm). Rê chuột lên cột, hoặc chọn biểu đồ rồi dùng phím mũi tên để xem từng tháng.
      </p>
    </div>
  )
}
