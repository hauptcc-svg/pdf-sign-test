'use client'

import { useState, useEffect, useRef } from 'react'
import { use } from 'react'

interface InitialEntry {
  page: number
  data: string
  name: string
}

interface Session {
  title: string
  signer_name: string
  signed_at: string
  ip_address: string
  initials_data: InitialEntry[]
  signature_data: string
  page_count: number
  signed_pdf_url?: string
  sign_fields?: unknown[]
  field_values?: Record<string, string>
}

function fmtDateTime(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString('en-ZA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  })
}

export default function CertificatePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const certRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch(`/api/sign/${token}`)
      .then(r => r.json())
      .then(j => {
        if (!j.success) { setError(j.error || 'Not found'); return }
        if (j.data.status !== 'signed') { setError('Document not yet signed'); return }
        setSession(j.data)
      })
      .catch(() => setError('Failed to load certificate'))
  }, [token])

  async function downloadPdf() {
    if (!certRef.current || downloading) return
    setDownloading(true)
    try {
      // html2pdf.js is ESM-incompatible with Next.js SSR — dynamic import client-side
      const html2pdf = (await import('html2pdf.js')).default
      await html2pdf()
        .set({
          margin: [10, 12],
          filename: `signing-certificate-${token.slice(0, 8)}.pdf`,
          html2canvas: { scale: 2, useCORS: true },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        })
        .from(certRef.current)
        .save()
    } catch (e) {
      console.error('PDF download failed:', e)
    } finally {
      setDownloading(false)
    }
  }

  if (error) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <p className="text-[#ef4444] text-sm">{error}</p>
      </main>
    )
  }
  if (!session) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white/20 border-t-[#f97316] rounded-full animate-spin" />
      </main>
    )
  }

  return (
    <main className="min-h-screen px-4 py-10">
      <div className="max-w-2xl mx-auto">
        {/* Action bar */}
        <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
          <h1 className="text-lg font-bold text-[#f1f5f9]">Signing Certificate</h1>
          <div className="flex gap-2">
            {session.signed_pdf_url && (
              <a
                href={session.signed_pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-4 bg-[#22c55e] hover:bg-[#16a34a] rounded-xl font-semibold text-white text-sm transition-colors flex items-center gap-2"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Signed PDF
              </a>
            )}
            <button
              onClick={downloadPdf}
              disabled={downloading}
              className="h-11 px-4 bg-[#f97316] hover:bg-[#ea6a0a] disabled:opacity-50 rounded-xl font-semibold text-white text-sm transition-colors flex items-center gap-2"
            >
              {downloading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Generating…
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Certificate PDF
                </>
              )}
            </button>
          </div>
        </div>

        {/* Certificate — white card for print */}
        <div
          ref={certRef}
          className="bg-white rounded-2xl p-8 text-gray-900"
          style={{ fontFamily: 'Georgia, serif' }}
        >
          {/* Header */}
          <div className="border-b-2 border-gray-200 pb-6 mb-6">
            <h2 className="text-2xl font-bold text-gray-900 mb-1">SIGNING CERTIFICATE</h2>
            <p className="text-lg text-gray-700">{session.title}</p>
          </div>

          {/* Details */}
          <div className="grid grid-cols-2 gap-4 mb-8 text-sm">
            <div>
              <p className="text-gray-500 font-semibold uppercase tracking-wide text-xs mb-0.5">Signed by</p>
              <p className="text-gray-900 font-medium">{session.signer_name}</p>
            </div>
            <div>
              <p className="text-gray-500 font-semibold uppercase tracking-wide text-xs mb-0.5">Date &amp; Time</p>
              <p className="text-gray-900 font-medium">{fmtDateTime(session.signed_at)}</p>
            </div>
            <div>
              <p className="text-gray-500 font-semibold uppercase tracking-wide text-xs mb-0.5">IP Address</p>
              <p className="text-gray-900 font-medium">{session.ip_address || 'N/A'}</p>
            </div>
            <div>
              <p className="text-gray-500 font-semibold uppercase tracking-wide text-xs mb-0.5">Pages</p>
              <p className="text-gray-900 font-medium">{session.page_count} page{session.page_count !== 1 ? 's' : ''}</p>
            </div>
          </div>

          {/* Per-page initials */}
          <div className="mb-8">
            <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4 border-b border-gray-200 pb-2">
              Page Initials
            </h3>
            <div className="space-y-4">
              {(session.initials_data || []).map((entry, idx) => (
                <div key={idx} className="flex items-center gap-4">
                  <div className="shrink-0">
                    <p className="text-xs text-gray-500 mb-1">Page {entry.page}</p>
                    {entry.data && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={entry.data}
                        alt={`Page ${entry.page} initials`}
                        className="border border-gray-200 rounded"
                        style={{ height: 48, maxWidth: 160 }}
                        onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                      />
                    )}
                  </div>
                  {entry.name && (
                    <p className="text-sm text-gray-600">{entry.name}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Final signature */}
          <div className="mb-8">
            <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4 border-b border-gray-200 pb-2">
              Final Signature
            </h3>
            {session.signature_data && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={session.signature_data}
                alt="Signature"
                className="border border-gray-200 rounded"
                style={{ height: 80, maxWidth: 320 }}
                onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
              />
            )}
            <p className="text-sm text-gray-700 mt-2 font-semibold">{session.signer_name}</p>
          </div>

          {/* Footer */}
          <div className="border-t border-gray-200 pt-4">
            <p className="text-xs text-gray-400 leading-relaxed">
              This document was signed using an electronic signature process. The record above, including
              the signer&apos;s name, IP address, and timestamp, constitutes an audit trail supporting the
              legal validity of this signature under the Electronic Communications and Transactions
              Act 25 of 2002 (ECT Act).
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
