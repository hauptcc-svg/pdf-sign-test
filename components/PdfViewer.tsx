'use client'

import { useState, useCallback } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'

// Configure worker — served from CDN so no local copy needed
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`

interface Props {
  fileUrl: string
  pageNumber: number
  onPageCountLoaded: (n: number) => void
  containerWidth?: number
}

export default function PdfViewer({ fileUrl, pageNumber, onPageCountLoaded, containerWidth = 600 }: Props) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const pageWidth = Math.min(containerWidth - 32, 640)

  const onLoadSuccess = useCallback(
    ({ numPages }: { numPages: number }) => {
      onPageCountLoaded(numPages)
      setLoading(false)
    },
    [onPageCountLoaded]
  )

  if (error) {
    return (
      <div className="flex items-center justify-center h-40 rounded-xl border border-red-500/30 bg-red-500/10">
        <p className="text-sm text-red-400">{error}</p>
      </div>
    )
  }

  return (
    <div className="relative">
      {loading && (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-white/20 border-t-[#f97316] rounded-full animate-spin" />
        </div>
      )}
      <Document
        file={fileUrl}
        onLoadSuccess={onLoadSuccess}
        onLoadError={() => setError('Failed to load PDF')}
        loading=""
        className={loading ? 'invisible' : ''}
      >
        <Page
          pageNumber={pageNumber}
          width={pageWidth}
          renderTextLayer={false}
          renderAnnotationLayer={false}
          className="rounded-xl overflow-hidden shadow-lg"
        />
      </Document>
    </div>
  )
}
