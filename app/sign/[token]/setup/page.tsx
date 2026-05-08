'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { use } from 'react'
import dynamic from 'next/dynamic'
import { SignField } from '@/lib/pdfEmbed'

const PdfPageWithFields = dynamic(() => import('@/components/PdfPageWithFields'), { ssr: false })

interface Session {
  token: string
  title: string
  file_url: string
  page_count: number
}

export default function SetupPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)

  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [currentPage, setCurrentPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [fields, setFields] = useState<SignField[]>([])
  const [addingType, setAddingType] = useState<'signature' | 'initials' | null>(null)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [signingUrl, setSigningUrl] = useState('')
  const [copied, setCopied] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(600)

  useEffect(() => {
    if (!containerRef.current) return
    const ro = new ResizeObserver(entries => setContainerWidth(entries[0].contentRect.width))
    ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    fetch(`/api/sign/${token}`)
      .then(r => r.json())
      .then(j => {
        if (!j.success) { setError(j.error || 'Not found'); return }
        setSession(j.data)
        if (j.data.page_count > 1) setPageCount(j.data.page_count)
        if (j.data.sign_fields?.length) setFields(j.data.sign_fields)
      })
      .catch(() => setError('Failed to load document'))
      .finally(() => setLoading(false))
  }, [token])

  const onPageCountLoaded = useCallback((n: number) => {
    setPageCount(n)
    fetch(`/api/sign/${token}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_count: n }),
    })
  }, [token])

  function handleFieldPlace(rect: { x: number; y: number; w: number; h: number }) {
    if (!addingType) return
    const newField: SignField = {
      id: crypto.randomUUID(),
      page: currentPage,
      type: addingType,
      label: addingType === 'signature' ? 'Signature' : 'Initials',
      required: true,
      ...rect,
    }
    setFields(prev => [...prev, newField])
    setAddingType(null)
  }

  function handleFieldDelete(id: string) {
    setFields(prev => prev.filter(f => f.id !== id))
  }

  function handleFieldMove(id: string, x: number, y: number) {
    setFields(prev => prev.map(f => f.id === id ? {
      ...f,
      x: Math.max(0, Math.min(1 - f.w, x)),
      y: Math.max(0, Math.min(1 - f.h, y)),
    } : f))
  }

  async function handleSendLink() {
    setSaveError('')
    setSaving(true)
    try {
      const res = await fetch(`/api/sign/${token}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sign_fields: fields }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Could not save fields')
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin
      setSigningUrl(`${appUrl}/sign/${token}`)
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(signingUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const currentPageFields = fields.filter(f => f.page === currentPage)
  const totalFields = fields.length

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white/20 border-t-[#f97316] rounded-full animate-spin" />
      </main>
    )
  }

  if (error || !session) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <p className="text-[#ef4444] text-sm">{error || 'Not found'}</p>
      </main>
    )
  }

  if (signingUrl) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg">
          <div className="bg-[#1a1d27] rounded-2xl border border-white/[0.07] p-8 text-center">
            <div className="w-16 h-16 bg-[#22c55e]/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2">
                <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-[#f1f5f9] mb-1">Fields Saved</h2>
            <p className="text-sm text-[#64748b] mb-2">
              {totalFields} field{totalFields !== 1 ? 's' : ''} placed across {pageCount} page{pageCount !== 1 ? 's' : ''}.
            </p>
            <p className="text-sm text-[#64748b] mb-6">Share this link with the person who needs to sign.</p>

            <div className="bg-[#0f1117] rounded-xl border border-white/[0.07] px-4 py-3 mb-4 break-all text-sm text-[#f97316] text-left">
              {signingUrl}
            </div>

            <div className="flex gap-3">
              <button
                onClick={copyLink}
                className="flex-1 h-[52px] bg-[#f97316] hover:bg-[#ea6a0a] rounded-xl font-semibold text-white text-sm transition-colors"
              >
                {copied ? 'Copied!' : 'Copy Link'}
              </button>
              <a
                href={signingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 h-[52px] bg-[#22263a] hover:bg-[#2a3050] border border-white/[0.07] rounded-xl font-semibold text-[#f1f5f9] text-sm transition-colors flex items-center justify-center"
              >
                Preview
              </a>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen pb-16">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-[#0f1117]/90 backdrop-blur border-b border-white/[0.07] px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-[#f1f5f9] truncate">{session.title}</h1>
            <p className="text-xs text-[#64748b]">Place signature fields · Page {currentPage} of {pageCount}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-[#64748b]">{totalFields} field{totalFields !== 1 ? 's' : ''}</span>
            <button
              onClick={handleSendLink}
              disabled={totalFields === 0 || saving}
              className="h-9 px-4 bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-semibold text-white text-sm transition-colors flex items-center gap-2"
            >
              {saving ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : 'Send Link →'}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 pt-6 xl:grid xl:grid-cols-[1fr_280px] xl:gap-8 xl:items-start">
        {/* PDF column */}
        <div ref={containerRef}>
          <div className="text-xs text-[#64748b] mb-3 text-center">
            {addingType
              ? `Click and drag on the PDF to place a ${addingType} field`
              : 'Select a field type from the panel, then drag to place it on the PDF'}
          </div>
          <PdfPageWithFields
            fileUrl={session.file_url}
            pageNumber={currentPage}
            containerWidth={containerWidth}
            onPageCountLoaded={onPageCountLoaded}
            fields={currentPageFields}
            fieldValues={{}}
            mode="setup"
            addingType={addingType}
            onFieldPlace={handleFieldPlace}
            onFieldDelete={handleFieldDelete}
            onFieldMove={handleFieldMove}
          />

          {/* Page navigation */}
          {pageCount > 1 && (
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => setCurrentPage(p => p - 1)}
                disabled={currentPage === 1}
                className="flex-1 h-11 bg-[#22263a] hover:bg-[#2a3050] disabled:opacity-40 border border-white/[0.07] rounded-xl font-semibold text-[#f1f5f9] text-sm transition-colors"
              >
                ← Prev
              </button>
              <button
                onClick={() => setCurrentPage(p => p + 1)}
                disabled={currentPage === pageCount}
                className="flex-1 h-11 bg-[#22263a] hover:bg-[#2a3050] disabled:opacity-40 border border-white/[0.07] rounded-xl font-semibold text-[#f1f5f9] text-sm transition-colors"
              >
                Next →
              </button>
            </div>
          )}
        </div>

        {/* Right panel */}
        <div className="mt-6 xl:mt-0 xl:sticky xl:top-20 space-y-4">
          <div className="bg-[#1a1d27] rounded-2xl border border-white/[0.07] p-5">
            <p className="text-xs font-semibold text-[#64748b] uppercase tracking-wide mb-3">Add Field</p>

            <div className="space-y-2">
              <button
                onClick={() => setAddingType(t => t === 'signature' ? null : 'signature')}
                className={`w-full h-11 rounded-xl font-semibold text-sm transition-colors flex items-center gap-3 px-4 border ${
                  addingType === 'signature'
                    ? 'bg-[#f97316] border-[#f97316] text-white'
                    : 'bg-[#22263a] border-white/[0.07] text-[#f1f5f9] hover:bg-[#2a3050]'
                }`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" strokeLinecap="round" />
                </svg>
                {addingType === 'signature' ? 'Click & drag on PDF…' : '+ Signature Field'}
              </button>

              <button
                onClick={() => setAddingType(t => t === 'initials' ? null : 'initials')}
                className={`w-full h-11 rounded-xl font-semibold text-sm transition-colors flex items-center gap-3 px-4 border ${
                  addingType === 'initials'
                    ? 'bg-[#f97316] border-[#f97316] text-white'
                    : 'bg-[#22263a] border-white/[0.07] text-[#f1f5f9] hover:bg-[#2a3050]'
                }`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" strokeLinecap="round" />
                </svg>
                {addingType === 'initials' ? 'Click & drag on PDF…' : '+ Initials Field'}
              </button>
            </div>
          </div>

          {/* Field list */}
          {totalFields > 0 && (
            <div className="bg-[#1a1d27] rounded-2xl border border-white/[0.07] p-5">
              <p className="text-xs font-semibold text-[#64748b] uppercase tracking-wide mb-3">
                Fields ({totalFields})
              </p>
              <div className="space-y-2">
                {fields.map(f => (
                  <div
                    key={f.id}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                      f.page === currentPage
                        ? 'border-[#f97316]/40 bg-[#f97316]/10'
                        : 'border-white/[0.07] bg-[#22263a] hover:bg-[#2a3050]'
                    }`}
                    onClick={() => setCurrentPage(f.page)}
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#f1f5f9]">{f.label}</p>
                      <p className="text-[10px] text-[#64748b]">Page {f.page} · {f.type}</p>
                    </div>
                    <button
                      onClick={e => { e.stopPropagation(); handleFieldDelete(f.id) }}
                      className="text-[#64748b] hover:text-[#ef4444] transition-colors"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {saveError && (
            <p className="text-xs text-[#ef4444] bg-[#ef4444]/10 rounded-lg px-3 py-2">{saveError}</p>
          )}

          <p className="text-xs text-[#64748b] leading-relaxed">
            Drag to reposition fields. Fields on other pages are listed above — click to jump to that page.
          </p>
        </div>
      </div>
    </main>
  )
}
