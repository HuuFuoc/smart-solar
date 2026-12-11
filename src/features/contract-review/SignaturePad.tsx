import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Button } from '@/components/common/ui/button'

// Ô vẽ chữ ký tay bằng chuột, bút hoặc ngón tay. Nền trắng, nét đen cố định vì ảnh được in vào PDF hợp đồng

const WIDTH = 800
const HEIGHT = 280

/** `onChange` nhận tệp PNG của chữ ký hiện tại, null khi trống */
export function SignaturePad({ disabled, onChange }: { disabled?: boolean; onChange: (file: File | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const [empty, setEmpty] = useState(true)

  function clear() {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
  }
  useEffect(clear, [])

  const pointOf = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - box.left) / box.width) * WIDTH, y: ((e.clientY - box.top) / box.height) * HEIGHT }
  }

  function draw(e: PointerEvent<HTMLCanvasElement>) {
    const from = last.current
    const ctx = canvas.current?.getContext('2d')
    if (!from || !ctx || disabled) return
    const to = pointOf(e)
    ctx.strokeStyle = '#000'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
    last.current = to
    setEmpty(false)
  }

  function finish() {
    if (!last.current) return
    last.current = null
    if (empty) return
    canvas.current?.toBlob(
      (blob) => blob && onChange(new File([blob], 'chu-ky.png', { type: 'image/png' })),
      'image/png',
    )
  }

  return (
    <div className="space-y-2">
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label={empty ? 'Ô ký, chưa có chữ ký' : 'Ô ký, đã có chữ ký'}
        className="aspect-[20/7] w-full cursor-crosshair touch-none rounded-container border border-line-2"
        onPointerDown={(e) => {
          if (disabled) return
          e.currentTarget.setPointerCapture(e.pointerId)
          last.current = pointOf(e)
        }}
        onPointerMove={draw}
        onPointerUp={finish}
        onPointerCancel={finish}
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-meta text-fg-2">Ký bằng chuột, bút hoặc ngón tay trong khung trắng.</p>
        <Button
          size="sm"
          icon="ink_eraser"
          disabled={disabled || empty}
          onClick={() => {
            clear()
            setEmpty(true)
            onChange(null)
          }}
        >
          Ký lại
        </Button>
      </div>
    </div>
  )
}
