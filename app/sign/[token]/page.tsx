'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { use } from 'react'
import dynamic from 'next/dynamic'
import InitialsBox from '@/components/InitialsBox'
import SignatureBox from '@/components/SignatureBox'

// react-pdf is client-only (uses window/canvas)
const PdfViewer = dynamic(() => import('@/components/PdfViewer'), { ssr: false })

interface Session {
  token: string
  title: string
  file_url: string
  page_count: number
  status: string
  signer_name?: string
  signed_at?: string
}

interface InitialEntry {
  page: number
  data: string
  name: string
}

export default function SignPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)

  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [currentPage, setCurrentPage] = useState(1)
  const [pageCount, setPageCount] = useState(0)
  const [initials, setInitials] = useState<Record<number, InitialEntry>>({})

  const [showSignature, setShowSignature] = useState(false)
  const [signatureData, setSignatureData] = useState('')
  const [signerName, setSignerName] = useState('')
  const [agreed, setAgreed] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [done, setDone] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(600)
  const pageCountUpdated = useRef(false)

  // Measure container width
  useEffect(() => {
    if (!containerRef.current) return
    const ro = new ResizeObserver(entries => {
      setContainerWidth(entries[0].contentRect.width)
    })
    ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [])

  // Fetch session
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

  // After react-pdf tells us the real page count, update the DB
  const onPageCountLoaded = useCallback((n: number) => {
    setPageCount(n)
    if (!pageCountUpdated.current && n !== session?.page_count) {
      pageCountUpdated.current = true
      fetch(`/api/sign/${token}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page_count: n }),
      })
    }
  }, [token, session?.page_count])

  function handleInitialCapture(page: number, base64: string, name: string) {
    setInitials(prev => ({ ...prev, [page]: { page, data: base64, name } }))
  }

  const allInitialled = pageCount > 0 && Object.keys(initials).length === pageCount
  const canSubmit = allInitialled && signatureData && signerName.trim() && agreed && !submitting

  async function handleSubmit() {
    setSubmitError('')
    setSubmitting(true)
    try {
      const initialsArr = Array.from({ length: pageCount }, (_, i) => initials[i + 1])
      const res = await fetch(`/api/sign/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signer_name: signerName.trim(),
          initials_data: initialsArr,
          signature_data: signatureData,
        }),
      })
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Could not save signature')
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
        <div className="text-center">
          <p className="text-[#ef4444] text-sm">{error || 'Document not found'}</p>
        </div>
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
          <a
            href={`/sign/${token}/certificate`}
            className="inline-flex items-center justify-center h-[52px] px-6 bg-[#f97316] hover:bg-[#ea6a0a] rounded-xl font-semibold text-white text-sm transition-colors"
          >
            View Signing Certificate
          </a>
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
            <strong className="text-[#f1f5f9]">{session.title}</strong> has been signed by
          </p>
          <p className="text-sm text-[#f1f5f9] font-semibold mb-6">{signerName}</p>
          <a
            href={`/sign/${token}/certificate`}
            className="w-full h-[52px] bg-[#f97316] hover:bg-[#ea6a0a] rounded-xl font-semibold text-white text-base transition-colors flex items-center justify-center"
          >
            Download Signing Certificate
          </a>
        </div>
      </main>
    )
  }

  // ── Main signing flow ──────────────────────────────────────────────────────
  return (
    <main className="min-h-screen pb-16">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-[#0f1117]/90 backdrop-blur border-b border-white/[0.07] px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-sm font-bold text-[#f1f5f9] truncate max-w-[200px]">{session.title}</h1>
            {pageCount > 0 && (
              <p className="text-xs text-[#64748b]">
                {showSignature
                  ? 'Final signature'
                  : `Page ${currentPage} of ${pageCount}`}
              </p>
            )}
          </div>
          {/* Progress dots */}
          {pageCount > 0 && !showSignature && (
            <div className="flex items-center gap-1.5">
              {Array.from({ length: pageCount }, (_, i) => (
                <div
                  key={i}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    initials[i + 1]
                      ? 'bg-[#22c55e]'
                      : i + 1 === currentPage
                      ? 'bg-[#f97316]'
                      : 'bg-white/20'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 pt-6">
        {!showSignature ? (
          /* ── Per-page initialling ── */
          <div className="xl:grid xl:grid-cols-[1fr_360px] xl:gap-8 xl:items-start">
            {/* PDF column */}
            <div ref={containerRef}>
              <div className="text-xs text-[#64748b] mb-3 text-center">
                Page {currentPage} of {pageCount || '…'}
              </div>
              <PdfViewer
                fileUrl={session.file_url}
                pageNumber={currentPage}
                onPageCountLoaded={onPageCountLoaded}
                containerWidth={containerWidth}
              />
            </div>

            {/* Initials + navigation column */}
            <div className="mt-6 xl:mt-0 xl:sticky xl:top-20">
              <p className="text-sm text-[#64748b] mb-3">
                {initials[currentPage]
                  ? 'Page initialled — move to the next page.'
                  : 'Initial below to confirm you have read this page.'}
              </p>

              <InitialsBox
                onCapture={(b64, name) => handleInitialCapture(currentPage, b64, name)}
                captured={!!initials[currentPage]}
              />

              <div className="flex gap-3 mt-4">
                {currentPage > 1 && (
                  <button
                    onClick={() => setCurrentPage(p => p - 1)}
                    className="flex-1 h-[52px] bg-[#22263a] hover:bg-[#2a3050] border border-white/[0.07] rounded-xl font-semibold text-[#f1f5f9] text-sm transition-colors"
                  >
                    ← Previous
                  </button>
                )}
                {currentPage < pageCount ? (
                  <button
                    onClick={() => setCurrentPage(p => p + 1)}
                    disabled={!initials[currentPage]}
                    className="flex-1 h-[52px] bg-[#f97316] hover:bg-[#ea6a0a] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-semibold text-white text-sm transition-colors"
                  >
                    Next Page →
                  </button>
                ) : (
                  <button
                    onClick={() => setShowSignature(true)}
                    disabled={!allInitialled}
                    className="flex-1 h-[52px] bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-semibold text-white text-sm transition-colors"
                  >
                    Sign Document →
                  </button>
                )}
              </div>

              {/* Page overview */}
              {pageCount > 1 && (
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {Array.from({ length: pageCount }, (_, i) => (
                    <button
                      key={i}
                      onClick={() => setCurrentPage(i + 1)}
                      className={`h-10 rounded-lg text-xs font-semibold border transition-colors ${
                        initials[i + 1]
                          ? 'border-[#22c55e]/40 bg-[#22c55e]/10 text-[#22c55e]'
                          : i + 1 === currentPage
                          ? 'border-[#f97316]/40 bg-[#f97316]/10 text-[#f97316]'
                          : 'border-white/[0.07] bg-[#1a1d27] text-[#64748b]'
                      }`}
                    >
                      {initials[i + 1] ? '✓' : i + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ── Final signature ── */
          <div className="max-w-md mx-auto">
            <button
              onClick={() => setShowSignature(false)}
              className="flex items-center gap-1.5 text-sm text-[#64748b] hover:text-[#94a3b8] mb-6 transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Back to pages
            </button>

            <div className="bg-[#1a1d27] rounded-2xl border border-white/[0.07] p-6">
              <h2 className="text-base font-bold text-[#f1f5f9] mb-1">Sign the Document</h2>
              <p className="text-xs text-[#64748b] mb-5">
                All {pageCount} page{pageCount !== 1 ? 's' : ''} initialled. Add your full signature to complete.
              </p>

              <SignatureBox onCapture={setSignatureData} />

              {signatureData && (
                <>
                  {/* Name field */}
                  <div className="mt-5">
                    <label className="block text-xs text-[#64748b] mb-1.5">Full name</label>
                    <input
                      type="text"
                      value={signerName}
                      onChange={e => setSignerName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full h-11 bg-[#0f1117] border border-white/[0.07] rounded-xl px-4 text-sm text-[#f1f5f9] placeholder-[#64748b] focus:outline-none focus:border-[#f97316] transition-colors"
                    />
                  </div>

                  {/* Legal block */}
                  <div className="bg-[#0f1117] border border-white/[0.07] rounded-xl px-4 py-3 mt-4">
                    <p className="text-xs font-semibold text-[#64748b] mb-1">Electronic Signature — Legal Validity</p>
                    <p className="text-xs text-[#64748b]/80 leading-relaxed">
                      This e-signature is designed to comply with the Electronic Communications and
                      Transactions Act 25 of 2002. Your name, IP address, and timestamp form an audit
                      trail supporting its legal validity.
                    </p>
                  </div>

                  {/* Agreement checkbox */}
                  <label className="flex items-start gap-3 cursor-pointer mt-4">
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
                      I confirm that this signature is legally binding and I agree to the terms of this document.
                    </span>
                  </label>

                  {submitError && (
                    <p className="text-xs text-[#ef4444] bg-[#ef4444]/10 rounded-lg px-3 py-2 mt-3">{submitError}</p>
                  )}

                  <button
                    onClick={handleSubmit}
                    disabled={!canSubmit}
                    className="w-full h-[52px] bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-semibold text-white text-base transition-colors flex items-center justify-center gap-2 mt-5"
                  >
                    {submitting ? (
                      <>
                        <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Signing…
                      </>
                    ) : (
                      'Confirm & Sign'
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
