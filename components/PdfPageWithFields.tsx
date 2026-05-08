'use client'

import { useCallback, useState } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'
import { SignField } from '@/lib/pdfEmbed'

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`

interface Props {
  fileUrl: string
  pageNumber: number
  containerWidth: number
  onPageCountLoaded: (n: number) => void
  fields: SignField[]
  fieldValues: Record<string, string>
  mode: 'setup' | 'sign'
  onFieldClick?: (field: SignField) => void
  // setup mode: drag-to-place
  addingType?: 'signature' | 'initials' | null
  onFieldPlace?: (rect: { x: number; y: number; w: number; h: number }) => void
  onFieldDelete?: (id: string) => void
  onFieldMove?: (id: string, x: number, y: number) => void
}

export default function PdfPageWithFields({
  fileUrl,
  pageNumber,
  containerWidth,
  onPageCountLoaded,
  fields,
  fieldValues,
  mode,
  onFieldClick,
  addingType,
  onFieldPlace,
  onFieldDelete,
  onFieldMove,
}: Props) {
  const [loading, setLoading] = useState(true)
  const [pagePixelSize, setPagePixelSize] = useState({ w: 0, h: 0 })

  // drag state for placing new fields
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null)
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null)

  // drag state for moving existing fields
  const [movingId, setMovingId] = useState<string | null>(null)
  const [moveOffset, setMoveOffset] = useState({ x: 0, y: 0 })

  const pageWidth = Math.min(containerWidth - 32, 640)

  const onLoadSuccess = useCallback(
    ({ numPages }: { numPages: number }) => {
      onPageCountLoaded(numPages)
      setLoading(false)
    },
    [onPageCountLoaded]
  )

  function getRelativePos(e: React.MouseEvent, el: HTMLDivElement) {
    const rect = el.getBoundingClientRect()
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    }
  }

  function onOverlayMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (mode !== 'setup' || !addingType || !onFieldPlace) return
    e.preventDefault()
    const pos = getRelativePos(e, e.currentTarget)
    setDragStart(pos)
    setDragCurrent(pos)
  }

  function onOverlayMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (movingId && onFieldMove) {
      const pos = getRelativePos(e, e.currentTarget)
      onFieldMove(movingId, pos.x - moveOffset.x, pos.y - moveOffset.y)
      return
    }
    if (!dragStart) return
    setDragCurrent(getRelativePos(e, e.currentTarget))
  }

  function onOverlayMouseUp(e: React.MouseEvent<HTMLDivElement>) {
    if (movingId) { setMovingId(null); return }
    if (!dragStart || !dragCurrent || !onFieldPlace) return
    const x = Math.min(dragStart.x, dragCurrent.x)
    const y = Math.min(dragStart.y, dragCurrent.y)
    const w = Math.abs(dragCurrent.x - dragStart.x)
    const h = Math.abs(dragCurrent.y - dragStart.y)
    if (w > 0.02 && h > 0.01) onFieldPlace({ x, y, w, h })
    setDragStart(null)
    setDragCurrent(null)
  }

  const dragRect = dragStart && dragCurrent ? {
    x: Math.min(dragStart.x, dragCurrent.x),
    y: Math.min(dragStart.y, dragCurrent.y),
    w: Math.abs(dragCurrent.x - dragStart.x),
    h: Math.abs(dragCurrent.y - dragStart.y),
  } : null

  return (
    <div className="relative select-none">
      {loading && (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-white/20 border-t-[#f97316] rounded-full animate-spin" />
        </div>
      )}

      <div className={loading ? 'invisible' : 'relative'}>
        <Document
          file={fileUrl}
          onLoadSuccess={onLoadSuccess}
          onLoadError={() => setLoading(false)}
          loading=""
        >
          <Page
            pageNumber={pageNumber}
            width={pageWidth}
            renderTextLayer={false}
            renderAnnotationLayer={false}
            className="rounded-xl overflow-hidden shadow-lg"
            onRenderSuccess={p => setPagePixelSize({ w: p.width, h: p.height })}
          />
        </Document>

        {/* Interaction overlay */}
        <div
          className={`absolute inset-0 rounded-xl ${
            mode === 'setup' && addingType ? 'cursor-crosshair' : ''
          }`}
          onMouseDown={onOverlayMouseDown}
          onMouseMove={onOverlayMouseMove}
          onMouseUp={onOverlayMouseUp}
          onMouseLeave={onOverlayMouseUp}
        >
          {/* Existing fields */}
          {fields.map(f => {
            const filled = !!fieldValues[f.id]
            return (
              <div
                key={f.id}
                style={{
                  position: 'absolute',
                  left: `${f.x * 100}%`,
                  top: `${f.y * 100}%`,
                  width: `${f.w * 100}%`,
                  height: `${f.h * 100}%`,
                }}
                className={`border-2 border-dashed rounded flex items-center justify-center overflow-hidden transition-colors ${
                  filled
                    ? 'border-[#22c55e] bg-[#22c55e]/10'
                    : 'border-[#f97316] bg-[#f97316]/10 hover:bg-[#f97316]/20'
                } ${mode === 'sign' ? 'cursor-pointer' : 'cursor-move'}`}
                onClick={e => {
                  e.stopPropagation()
                  if (mode === 'sign') onFieldClick?.(f)
                }}
                onMouseDown={e => {
                  if (mode !== 'setup') return
                  e.stopPropagation()
                  const rect = e.currentTarget.parentElement!.getBoundingClientRect()
                  const fieldRect = e.currentTarget.getBoundingClientRect()
                  setMoveOffset({
                    x: (e.clientX - fieldRect.left) / rect.width,
                    y: (e.clientY - fieldRect.top) / rect.height,
                  })
                  setMovingId(f.id)
                }}
              >
                {filled ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fieldValues[f.id]} alt={f.label} className="w-full h-full object-contain p-0.5" />
                ) : (
                  <span className="text-[10px] font-semibold text-[#f97316] px-1 text-center leading-tight">
                    {f.label}
                  </span>
                )}

                {/* Delete button (setup only) */}
                {mode === 'setup' && onFieldDelete && (
                  <button
                    className="absolute -top-2 -right-2 w-5 h-5 bg-[#ef4444] rounded-full flex items-center justify-center text-white hover:bg-[#dc2626] transition-colors z-10"
                    onClick={e => { e.stopPropagation(); onFieldDelete(f.id) }}
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                      <path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </div>
            )
          })}

          {/* Drag-to-place ghost rect */}
          {dragRect && dragRect.w > 0.01 && (
            <div
              style={{
                position: 'absolute',
                left: `${dragRect.x * 100}%`,
                top: `${dragRect.y * 100}%`,
                width: `${dragRect.w * 100}%`,
                height: `${dragRect.h * 100}%`,
                border: '2px dashed #f97316',
                background: 'rgba(249,115,22,0.15)',
                borderRadius: 4,
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
