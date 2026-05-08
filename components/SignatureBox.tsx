'use client'

import { useState, useRef, useEffect, useCallback } from 'react'

interface Props {
  onCapture: (base64: string) => void
}

export default function SignatureBox({ onCapture }: Props) {
  const [tab, setTab] = useState<'draw' | 'type'>('draw')
  const [typed, setTyped] = useState('')
  const [hasDrawing, setHasDrawing] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isDrawing = useRef(false)
  const lastPos = useRef({ x: 0, y: 0 })
  const rectCache = useRef<DOMRect | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = '#1a1d27'
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    setHasDrawing(false)
  }, [tab])

  function getPos(e: MouseEvent | TouchEvent, canvas: HTMLCanvasElement, rect: DOMRect) {
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    if ('touches' in e) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      }
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    }
  }

  const startDraw = useCallback((e: MouseEvent | TouchEvent) => {
    const canvas = canvasRef.current
    if (!canvas) return
    rectCache.current = canvas.getBoundingClientRect()
    isDrawing.current = true
    lastPos.current = getPos(e, canvas, rectCache.current)
  }, [])

  const draw = useCallback((e: MouseEvent | TouchEvent) => {
    if (!isDrawing.current) return
    const canvas = canvasRef.current
    if (!canvas || !rectCache.current) return
    const ctx = canvas.getContext('2d')!
    const pos = getPos(e, canvas, rectCache.current)
    ctx.beginPath()
    ctx.moveTo(lastPos.current.x, lastPos.current.y)
    ctx.lineTo(pos.x, pos.y)
    ctx.stroke()
    lastPos.current = pos
    setHasDrawing(true)
  }, [])

  const stopDraw = useCallback(() => {
    isDrawing.current = false
    rectCache.current = null
  }, [])

  useEffect(() => {
    if (tab !== 'draw') return
    const canvas = canvasRef.current
    if (!canvas) return
    const onTouchStart = (e: TouchEvent) => { e.preventDefault(); startDraw(e) }
    const onTouchMove = (e: TouchEvent) => { e.preventDefault(); draw(e) }
    const onTouchEnd = () => stopDraw()
    canvas.addEventListener('touchstart', onTouchStart, { passive: false })
    canvas.addEventListener('touchmove', onTouchMove, { passive: false })
    canvas.addEventListener('touchend', onTouchEnd)
    return () => {
      canvas.removeEventListener('touchstart', onTouchStart)
      canvas.removeEventListener('touchmove', onTouchMove)
      canvas.removeEventListener('touchend', onTouchEnd)
    }
  }, [tab, startDraw, draw, stopDraw])

  function clearCanvas() {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    setHasDrawing(false)
  }

  function getTypedData() {
    const off = document.createElement('canvas')
    off.width = 480
    off.height = 140
    const ctx = off.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, off.width, off.height)
    ctx.fillStyle = '#1a1d27'
    ctx.font = '56px cursive'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(typed, off.width / 2, off.height / 2)
    return off.toDataURL('image/png')
  }

  const canCapture = tab === 'draw' ? hasDrawing : typed.trim().length > 0

  function handleCapture() {
    if (tab === 'draw') {
      if (!hasDrawing || !canvasRef.current) return
      onCapture(canvasRef.current.toDataURL('image/png'))
    } else {
      if (!typed.trim()) return
      onCapture(getTypedData())
    }
  }

  return (
    <div>
      {/* Tabs */}
      <div className="flex bg-[#0f1117] rounded-xl p-1 mb-4">
        {(['draw', 'type'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 h-9 rounded-lg text-sm font-semibold transition-colors ${
              tab === t ? 'bg-[#1a1d27] text-[#f1f5f9]' : 'text-[#64748b] hover:text-[#94a3b8]'
            }`}
          >
            {t === 'draw' ? 'Draw' : 'Type'}
          </button>
        ))}
      </div>

      {tab === 'draw' && (
        <div className="mb-4">
          <div className="relative rounded-xl overflow-hidden border border-white/[0.07]" style={{ height: 140 }}>
            <canvas
              ref={canvasRef}
              width={480}
              height={140}
              className="w-full h-full touch-none cursor-crosshair"
              onMouseDown={e => startDraw(e.nativeEvent)}
              onMouseMove={e => draw(e.nativeEvent)}
              onMouseUp={() => stopDraw()}
              onMouseLeave={() => stopDraw()}
            />
            {!hasDrawing && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <p className="text-sm text-[#94a3b8]/40">Sign here</p>
              </div>
            )}
          </div>
          <div className="flex justify-between items-center mt-2">
            <p className="text-xs text-[#64748b]">Draw your signature above</p>
            {hasDrawing && (
              <button onClick={clearCanvas} className="text-xs text-[#f97316] hover:text-[#ea6a0a] transition-colors">
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'type' && (
        <div className="mb-4">
          <input
            type="text"
            value={typed}
            onChange={e => setTyped(e.target.value)}
            placeholder="Type your full name"
            autoFocus
            className="w-full h-11 bg-[#0f1117] border border-white/[0.07] rounded-xl px-4 text-sm text-[#f1f5f9] placeholder-[#64748b] focus:outline-none focus:border-[#f97316] transition-colors mb-3"
          />
          {typed && (
            <div className="bg-white rounded-xl border border-white/20 flex items-center justify-center" style={{ height: 80 }}>
              <span style={{ fontFamily: 'cursive', fontSize: 32, color: '#1a1d27', userSelect: 'none' }}>
                {typed}
              </span>
            </div>
          )}
        </div>
      )}

      <button
        onClick={handleCapture}
        disabled={!canCapture}
        className="w-full h-[52px] bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-semibold text-white text-base transition-colors"
      >
        Confirm Signature
      </button>
    </div>
  )
}
