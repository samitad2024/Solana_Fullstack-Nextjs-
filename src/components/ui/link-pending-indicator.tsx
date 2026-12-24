'use client';

import { useLinkStatus } from 'next/link';
import { Loader2 } from 'lucide-react';

/**
 * Swaps a Link's leading/trailing icon for a fixed-size spinner while Next.js
 * completes a navigation. Delays 80ms so instant prefetched transitions never flash.
 */
export function LinkPendingIcon({
  children,
  spinnerClassName = 'h-4 w-4',
}: {
  children: React.ReactNode;
  spinnerClassName?: string;
}) {
  const { pending } = useLinkStatus();

  return (
    <span className="relative inline-flex shrink-0 items-center justify-center">
      <span className={pending ? 'link-pending-icon-exit inline-flex' : 'inline-flex'}>
        {children}
      </span>
      {pending && (
        <Loader2
          aria-hidden="true"
          className={`link-pending-spinner-enter absolute animate-spin ${spinnerClassName}`}
        />
      )}
    </span>
  );
}

/**
 * Inline subtle spinner shown beside link text or inside cards when a navigation
 * takes longer than 80ms. Uses a fixed-size box to avoid layout shift.
 */
export function LinkPendingSpinner({
  className = 'h-3.5 w-3.5 text-[#5138ee]',
}: {
  className?: string;
}) {
  const { pending } = useLinkStatus();

  if (!pending) return null;

  return (
    <Loader2
      aria-hidden="true"
      className={`link-pending-spinner-enter shrink-0 animate-spin ${className}`}
    />
  );
}
