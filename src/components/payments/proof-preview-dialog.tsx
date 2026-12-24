'use client';

import { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { PaymentProof } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';

export function ProofPreviewDialog({
  paymentId,
  proof,
  onClose,
}: {
  paymentId: string;
  proof: PaymentProof | null;
  onClose: () => void;
}) {
  const { dict, fmt } = useI18n();
  useEffect(() => {
    if (!proof) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [proof, onClose]);

  if (!proof) return null;

  const url = `/api/v1/payments/${paymentId}/proofs/${proof.id}`;
  const isPdf = proof.fileType === 'application/pdf';

  return (
    <div
      className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-[#0f1528]/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proof-preview-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-[#e6eaf2] bg-white shadow-[0_24px_48px_-12px_rgba(15,21,40,0.28)]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div>
            <h2 id="proof-preview-title" className="text-sm font-bold text-slate-900">
              {proof.fileName}
            </h2>
            <p className="font-mono text-[11px] text-slate-500">
              {fmt(dict.payments.proofDialog.bytes, { type: proof.fileType, size: proof.fileSize })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{dict.common.open}</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label={dict.payments.proofDialog.closeAria}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex max-h-[75vh] items-center justify-center overflow-auto bg-slate-100 p-4">
          {isPdf ? (
            <iframe src={url} title={proof.fileName} className="h-[65vh] w-full rounded border" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={url}
              alt={proof.fileName}
              className="max-h-[70vh] max-w-full rounded object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}
