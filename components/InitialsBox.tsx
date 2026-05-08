'use client'

import { useState, useRef, useEffect, useCallback } from 'react'

interface Props {
  onCapture: (base64: string, name: string) => void
  captured: boolean
}

export default function InitialsBox({ onCapture, captured }: Props) {
  const [tab, setTab] = useState<'draw' | 'type'>('draw')
  const [typed, setTyped] = useState('')
  const [hasDrawing, setHasDrawing] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isDrawing = useRef(false)
  const lastPos = useRef({ x: 0, y: 0 })
  const rectCache = useRef<DOMRect | null>(null)

  // Init canvas on tab switch
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = '#1a1d27'
    ctx.lineWidth = 2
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

  // Non-passive touch listeners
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
    off.width = 320
    off.height = 80
    const ctx = off.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, off.width, off.height)
    ctx.fillStyle = '#1a1d27'
    ctx.font = '36px cursive'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(typed, off.width / 2, off.height / 2)
    return off.toDataURL('image/png')
  }

  function handleCapture() {
    if (tab === 'draw') {
      if (!hasDrawing || !canvasRef.current) return
      onCapture(canvasRef.current.toDataURL('image/png'), typed || 'Initialled')
    } else {
      if (!typed.trim()) return
      onCapture(getTypedData(), typed.trim())
    }
  }

  const canCapture = tab === 'draw' ? hasDrawing : typed.trim().length > 0

  if (captured) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-[#22c55e]/10 border border-[#22c55e]/30 px-4 py-3">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5">
          <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-sm text-[#22c55e] font-medium">Initialled</span>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#1a1d27] p-4">
      {/* Tabs */}
      <div className="flex bg-[#0f1117] rounded-lg p-0.5 mb-3">
        {(['draw', 'type'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 h-8 rounded-md text-sm font-semibold transition-colors ${
              tab === t ? 'bg-[#1a1d27] text-[#f1f5f9]' : 'text-[#64748b] hover:text-[#94a3b8]'
            }`}
          >
            {t === 'draw' ? 'Draw' : 'Type'}
          </button>
        ))}
      </div>

      {tab === 'draw' && (
        <div className="mb-3">
          <div className="relative rounded-lg overflow-hidden border border-white/[0.07]" style={{ height: 80 }}>
            <canvas
              ref={canvasRef}
              width={320}
              height={80}
              className="w-full h-full touch-none cursor-crosshair"
              onMouseDown={e => startDraw(e.nativeEvent)}
              onMouseMove={e => draw(e.nativeEvent)}
              onMouseUp={() => stopDraw()}
              onMouseLeave={() => stopDraw()}
            />
            {!hasDrawing && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <p className="text-xs text-[#94a3b8]/40">Initials here</p>
              </div>
            )}
          </div>
          <div className="flex justify-between items-center mt-1.5">
            <span className="text-xs text-[#64748b]">Draw your initials</span>
            {hasDrawing && (
              <button onClick={clearCanvas} className="text-xs text-[#f97316] hover:text-[#ea6a0a]">
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'type' && (
        <div className="mb-3">
          <input
            type="text"
            value={typed}
            onChange={e => setTyped(e.target.value)}
            placeholder="Your initials (e.g. J.S.)"
            autoFocus
            className="w-full h-10 bg-[#0f1117] border border-white/[0.07] rounded-lg px-3 text-sm text-[#f1f5f9] placeholder-[#64748b] focus:outline-none focus:border-[#f97316] transition-colors"
          />
          {typed && (
            <div className="bg-white rounded-lg flex items-center justify-center mt-2" style={{ height: 52 }}>
              <span style={{ fontFamily: 'cursive', fontSize: 24, color: '#1a1d27', userSelect: 'none' }}>
                {typed}
              </span>
            </div>
          )}
        </div>
      )}

      <button
        onClick={handleCapture}
        disabled={!canCapture}
        className="w-full h-10 bg-[#f97316] hover:bg-[#ea6a0a] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-sm font-semibold text-white transition-colors"
      >
        Confirm Initials
      </button>
    </div>
  )
}
