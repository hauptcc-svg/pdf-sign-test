'use client'

import { useState, useRef, useCallback } from 'react'
import { supabase } from '@/lib/supabase'

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [signingUrl, setSigningUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = useCallback((f: File) => {
    if (f.type !== 'application/pdf') {
      setError('Only PDF files are supported')
      return
    }
    if (f.size > 50 * 1024 * 1024) {
      setError('File too large — maximum 50 MB')
      return
    }
    setError('')
    setFile(f)
    if (!title) setTitle(f.name.replace(/\.pdf$/i, ''))
  }, [title])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) handleFile(f)
  }, [handleFile])

  async function handleUpload() {
    if (!file) return
    setError('')
    setUploading(true)
    setProgress(5)

    try {
      // 1. Upload directly to Supabase Storage from the browser (no serverless body limit)
      const fileId = crypto.randomUUID()
      const storagePath = `uploads/${fileId}.pdf`

      setProgress(15)

      const { error: storageError } = await supabase.storage
        .from('sign-docs')
        .upload(storagePath, file, { contentType: 'application/pdf', upsert: false })

      if (storageError) throw new Error(`Storage upload failed: ${storageError.message}`)

      setProgress(70)

      const { data: urlData } = supabase.storage.from('sign-docs').getPublicUrl(storagePath)
      const fileUrl = urlData.publicUrl

      // 2. POST metadata only to the API route (tiny JSON payload, no body limit issue)
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title || file.name.replace(/\.pdf$/i, ''), file_url: fileUrl }),
      })

      setProgress(90)

      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Upload failed')

      setProgress(100)
      setSigningUrl(json.signing_url)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(signingUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function reset() {
    setFile(null)
    setTitle('')
    setSigningUrl('')
    setProgress(0)
    setError('')
  }

  // ── Success state ──────────────────────────────────────────────────────────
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
            <h2 className="text-xl font-bold text-[#f1f5f9] mb-1">Link Ready</h2>
            <p className="text-sm text-[#64748b] mb-6">
              Share this link with the person who needs to sign.
            </p>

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
                Open Link
              </a>
            </div>

            <button
              onClick={reset}
              className="mt-4 text-sm text-[#64748b] hover:text-[#94a3b8] transition-colors"
            >
              Upload another document
            </button>
          </div>
        </div>
      </main>
    )
  }

  // ── Upload form ────────────────────────────────────────────────────────────
  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-[#f97316]/10 rounded-xl mb-4">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" strokeLinecap="round" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="12" y1="18" x2="12" y2="12" />
              <line x1="9" y1="15" x2="15" y2="15" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-[#f1f5f9]">PDF Sign</h1>
          <p className="text-sm text-[#64748b] mt-1">Upload a PDF · Client initials every page · Signs at the end</p>
        </div>

        <div className="bg-[#1a1d27] rounded-2xl border border-white/[0.07] p-6">
          {/* Drop zone */}
          <div
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            className={`relative cursor-pointer rounded-xl border-2 border-dashed transition-colors flex flex-col items-center justify-center py-10 px-6 mb-4 ${
              dragging
                ? 'border-[#f97316] bg-[#f97316]/5'
                : file
                ? 'border-[#22c55e]/50 bg-[#22c55e]/5'
                : 'border-white/10 hover:border-white/20'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="sr-only"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f) }}
            />
            {file ? (
              <>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" className="mb-2">
                  <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <p className="text-sm font-medium text-[#f1f5f9]">{file.name}</p>
                <p className="text-xs text-[#64748b] mt-0.5">{(file.size / 1024 / 1024).toFixed(1)} MB</p>
                <button
                  onClick={e => { e.stopPropagation(); setFile(null); setTitle('') }}
                  className="mt-2 text-xs text-[#f97316] hover:text-[#ea6a0a]"
                >
                  Remove
                </button>
              </>
            ) : (
              <>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.5" className="mb-2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <p className="text-sm font-medium text-[#f1f5f9]">
                  {dragging ? 'Drop it here' : 'Click or drag PDF here'}
                </p>
                <p className="text-xs text-[#64748b] mt-0.5">PDF only · max 50 MB</p>
              </>
            )}
          </div>

          {/* Title field */}
          <div className="mb-4">
            <label className="block text-xs text-[#64748b] mb-1.5">Document title</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Service Agreement"
              className="w-full h-11 bg-[#0f1117] border border-white/[0.07] rounded-xl px-4 text-sm text-[#f1f5f9] placeholder-[#64748b] focus:outline-none focus:border-[#f97316] transition-colors"
            />
          </div>

          {/* Error */}
          {error && (
            <p className="text-xs text-[#ef4444] bg-[#ef4444]/10 rounded-lg px-3 py-2 mb-3">{error}</p>
          )}

          {/* Progress bar */}
          {uploading && (
            <div className="h-1.5 bg-[#0f1117] rounded-full overflow-hidden mb-4">
              <div
                className="h-full bg-[#f97316] rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          {/* Upload button */}
          <button
            onClick={handleUpload}
            disabled={!file || uploading}
            className="w-full h-[52px] bg-[#f97316] hover:bg-[#ea6a0a] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-semibold text-white text-base transition-colors flex items-center justify-center gap-2"
          >
            {uploading ? (
              <>
                <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Uploading…
              </>
            ) : (
              'Upload & Generate Link'
            )}
          </button>
        </div>
      </div>
    </main>
  )
}
