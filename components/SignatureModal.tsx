'use client'

import { useEffect } from 'react'
import SignatureBox from '@/components/SignatureBox'
import InitialsBox from '@/components/InitialsBox'
import { SignField } from '@/lib/pdfEmbed'

interface Props {
  field: SignField | null
  onCapture: (fieldId: string, data: string) => void
  onClose: () => void
}

export default function SignatureModal({ field, onCapture, onClose }: Props) {
  useEffect(() => {
    if (!field) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [field, onClose])

  if (!field) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm px-4 pb-4 sm:pb-0"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="w-full max-w-md bg-[#1a1d27] rounded-2xl border border-white/[0.07] p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-base font-bold text-[#f1f5f9]">{field.label}</h3>
            <p className="text-xs text-[#64748b] mt-0.5">
              {field.type === 'signature' ? 'Draw or type your full signature' : 'Draw or type your initials'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#64748b] hover:text-[#f1f5f9] hover:bg-white/[0.07] transition-colors"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {field.type === 'signature' ? (
          <SignatureBox
            onCapture={data => { onCapture(field.id, data); onClose() }}
          />
        ) : (
          <InitialsBox
            onCapture={(data) => { onCapture(field.id, data); onClose() }}
            captured={false}
          />
        )}
      </div>
    </div>
  )
}
