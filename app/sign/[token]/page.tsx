'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { use } from 'react'
import dynamic from 'next/dynamic'
import { SignField } from '@/lib/pdfEmbed'
import SignatureModal from '@/components/SignatureModal'

const PdfPageWithFields = dynamic(() => import('@/components/PdfPageWithFields'), { ssr: false })

interface Session {
  token: string
  title: string
  file_url: string
  page_count: number
  status: string
  signer_name?: string
  sign_fields: SignField[]
  signed_pdf_url?: string
}

export default function SignPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)

  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [currentPage, setCurrentPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({})

  const [activeField, setActiveField] = useState<SignField | null>(null)

  const [signerName, setSignerName] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [signedPdfUrl, setSignedPdfUrl] = useState('')
  const [done, setDone] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(600)
  const pageCountUpdated = useRef(false)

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
        if (!j.success) { setError(j.error || 'Session not found'); return }
        setSession(j.data)
        if (j.data.page_count > 1) setPageCount(j.data.page_count)
      })
      .catch(() => setError('Failed to load signing session'))
      .finally(() => setLoading(false))
  }, [token])

  const onPageCountLoaded = useCallback((n: number) => {
    setPageCount(n)
    if (!pageCountUpdated.current) {
      pageCountUpdated.current = true
      fetch(`/api/sign/${token}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page_count: n }),
      })
    }
  }, [token])

  function handleCapture(fieldId: string, data: string) {
    setFieldValues(prev => ({ ...prev, [fieldId]: data }))
    setActiveField(null)
  }

  const signFields: SignField[] = session?.sign_fields || []
  const requiredFields = signFields.filter(f => f.required)
  const allFieldsFilled = requiredFields.every(f => fieldValues[f.id])
  const canSubmit = allFieldsFilled && signerName.trim() && agreed && !submitting

  const currentPageFields = signFields.filter(f => f.page === currentPage)

  async function handleSubmit() {
    setSubmitError('')
    setSubmitting(true)
    try {
      const res = await fetch(`/api/sign/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signer_name: signerName.trim(),
          field_values: fieldValues,
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Could not save signature')
      setSignedPdfUrl(json.signed_pdf_url || '')
      setDone(true)
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to sign')
    } finally {
      setSubmitting(false)
    }
  }

  // ── Loading ────────────────────────────────────────────────────────────────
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
        <p className="text-[#ef4444] text-sm">{error || 'Document not found'}</p>
      </main>
    )
  }

  // ── Already signed ─────────────────────────────────────────────────────────
  if (session.status === 'signed' && !done) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="w-full max-w-md text-center bg-[#1a1d27] rounded-2xl border border-white/[0.07] p-8">
          <div className="w-16 h-16 bg-[#22c55e]/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2">
              <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-[#f1f5f9] mb-2">Already Signed</h2>
          <p className="text-sm text-[#64748b] mb-6">
            This document was signed by <strong className="text-[#f1f5f9]">{session.signer_name}</strong>.
          </p>
          <div className="flex flex-col gap-3">
            {session.signed_pdf_url && (
              <a
                href={session.signed_pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-[52px] bg-[#f97316] hover:bg-[#ea6a0a] rounded-xl font-semibold text-white text-sm transition-colors flex items-center justify-center gap-2"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Download Signed PDF
              </a>
            )}
            <a
              href={`/sign/${token}/certificate`}
              className="w-full h-[52px] bg-[#22263a] hover:bg-[#2a3050] border border-white/[0.07] rounded-xl font-semibold text-[#f1f5f9] text-sm transition-colors flex items-center justify-center"
            >
              View Signing Certificate
            </a>
          </div>
        </div>
      </main>
    )
  }

  // ── Success ────────────────────────────────────────────────────────────────
  if (done) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="w-full max-w-md text-center bg-[#1a1d27] rounded-2xl border border-white/[0.07] p-8">
          <div className="w-16 h-16 bg-[#22c55e]/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2">
              <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-[#f1f5f9] mb-2">Document Signed</h2>
          <p className="text-sm text-[#64748b] mb-1">
            <strong className="text-[#f1f5f9]">{session.title}</strong> signed by
          </p>
          <p className="text-sm text-[#f1f5f9] font-semibold mb-6">{signerName}</p>
          <div className="flex flex-col gap-3">
            {signedPdfUrl && (
              <a
                href={signedPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-[52px] bg-[#f97316] hover:bg-[#ea6a0a] rounded-xl font-semibold text-white text-base transition-colors flex items-center justify-center gap-2"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Download Signed PDF
              </a>
            )}
            <a
              href={`/sign/${token}/certificate`}
              className={`w-full h-[52px] rounded-xl font-semibold text-sm transition-colors flex items-center justify-center ${
                signedPdfUrl
                  ? 'bg-[#22263a] hover:bg-[#2a3050] border border-white/[0.07] text-[#f1f5f9]'
                  : 'bg-[#f97316] hover:bg-[#ea6a0a] text-white'
              }`}
            >
              Download Signing Certificate
            </a>
          </div>
        </div>
      </main>
    )
  }

  // ── Main signing flow ──────────────────────────────────────────────────────
  const filledCount = requiredFields.filter(f => fieldValues[f.id]).length

  return (
    <main className="min-h-screen pb-16">
      {/* Signature field capture modal */}
      <SignatureModal
        field={activeField}
        onCapture={handleCapture}
        onClose={() => setActiveField(null)}
      />

      {/* Header */}
      <div className="sticky top-0 z-10 bg-[#0f1117]/90 backdrop-blur border-b border-white/[0.07] px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-[#f1f5f9] truncate">{session.title}</h1>
            <p className="text-xs text-[#64748b]">Page {currentPage} of {pageCount}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {requiredFields.length > 0 && (
              <span className="text-xs text-[#64748b]">
                {filledCount}/{requiredFields.length} filled
              </span>
            )}
            {/* Progress dots */}
            {pageCount > 1 && (
              <div className="flex items-center gap-1.5">
                {Array.from({ length: pageCount }, (_, i) => {
                  const pageFields = signFields.filter(f => f.page === i + 1 && f.required)
                  const pageDone = pageFields.length === 0 || pageFields.every(f => fieldValues[f.id])
                  return (
                    <div
                      key={i}
                      className={`w-2 h-2 rounded-full transition-colors cursor-pointer ${
                        pageDone
                          ? 'bg-[#22c55e]'
                          : i + 1 === currentPage
                          ? 'bg-[#f97316]'
                          : 'bg-white/20'
                      }`}
                      onClick={() => setCurrentPage(i + 1)}
                    />
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 pt-6 xl:grid xl:grid-cols-[1fr_300px] xl:gap-8 xl:items-start">
        {/* PDF column */}
        <div ref={containerRef}>
          {signFields.length === 0 ? (
            <p className="text-xs text-[#64748b] mb-3 text-center">
              Click a signature field to fill it in
            </p>
          ) : (
            <p className="text-xs text-[#64748b] mb-3 text-center">
              {currentPageFields.length > 0
                ? `Click the orange fields to sign — ${currentPageFields.filter(f => fieldValues[f.id]).length}/${currentPageFields.length} done on this page`
                : 'No fields on this page'}
            </p>
          )}

          <PdfPageWithFields
            fileUrl={session.file_url}
            pageNumber={currentPage}
            containerWidth={containerWidth}
            onPageCountLoaded={onPageCountLoaded}
            fields={currentPageFields}
            fieldValues={fieldValues}
            mode="sign"
            onFieldClick={f => setActiveField(f)}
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

        {/* Right panel — confirm & sign */}
        <div className="mt-6 xl:mt-0 xl:sticky xl:top-20 space-y-4">
          <div className="bg-[#1a1d27] rounded-2xl border border-white/[0.07] p-5">
            <p className="text-xs font-semibold text-[#64748b] uppercase tracking-wide mb-4">Confirm & Sign</p>

            {/* Required fields status */}
            {signFields.length > 0 && (
              <div className="space-y-1.5 mb-4">
                {signFields.filter(f => f.required).map(f => (
                  <div
                    key={f.id}
                    className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                      fieldValues[f.id]
                        ? 'bg-[#22c55e]/10 border border-[#22c55e]/30 text-[#22c55e]'
                        : 'bg-[#22263a] border border-white/[0.07] text-[#64748b] hover:border-[#f97316]/40'
                    }`}
                    onClick={() => {
                      setCurrentPage(f.page)
                      if (!fieldValues[f.id]) setActiveField(f)
                    }}
                  >
                    <span>{f.label} (p.{f.page})</span>
                    {fieldValues[f.id] ? (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      <span className="text-[#f97316]">Tap</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Name field */}
            <div className="mb-3">
              <label className="block text-xs text-[#64748b] mb-1.5">Your full name</label>
              <input
                type="text"
                value={signerName}
                onChange={e => setSignerName(e.target.value)}
                placeholder="e.g. Jane Smith"
                className="w-full h-11 bg-[#0f1117] border border-white/[0.07] rounded-xl px-4 text-sm text-[#f1f5f9] placeholder-[#64748b] focus:outline-none focus:border-[#f97316] transition-colors"
              />
            </div>

            {/* Legal */}
            <div className="bg-[#0f1117] border border-white/[0.07] rounded-xl px-3 py-2.5 mb-3">
              <p className="text-[10px] text-[#64748b]/80 leading-relaxed">
                This e-signature complies with the Electronic Communications and Transactions Act 25 of 2002. Your name, IP address, and timestamp form an audit trail.
              </p>
            </div>

            {/* Agreement */}
            <label className="flex items-start gap-3 cursor-pointer mb-4">
              <div
                onClick={() => setAgreed(a => !a)}
                className={`mt-0.5 shrink-0 w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                  agreed ? 'bg-[#f97316] border-[#f97316]' : 'bg-[#0f1117] border-white/20'
                }`}
              >
                {agreed && (
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M2 6l3 3 5-5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
              <span className="text-xs text-[#64748b] leading-relaxed">
                I confirm this signature is legally binding and I agree to the terms of this document.
              </span>
            </label>

            {submitError && (
              <p className="text-xs text-[#ef4444] bg-[#ef4444]/10 rounded-lg px-3 py-2 mb-3">{submitError}</p>
            )}

            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="w-full h-[52px] bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-semibold text-white text-sm transition-colors flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Signing…
                </>
              ) : (
                'Confirm & Sign →'
              )}
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
