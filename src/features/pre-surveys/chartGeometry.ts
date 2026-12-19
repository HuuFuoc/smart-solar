// Hình học dùng chung của các biểu đồ cột theo tháng (sản lượng, lượng mưa)

const RADIUS = 4

/** Bước chia trục tròn số (1, 2, 2.5, 5, 10 × 10^n) cho khoảng 4 vạch */
export function niceStep(max: number) {
  const raw = max / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const unit = raw / power
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * power
}

/** Cột bo hai góc trên */
export function columnPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(RADIUS, h, w / 2)
  const base = y + h
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`
}
