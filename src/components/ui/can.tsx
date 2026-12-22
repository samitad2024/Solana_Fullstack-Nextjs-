'use client';

import type { UserRole } from '@/domain/entities';
import type { PermissionCapability } from '@/domain/policies/AccessPolicy';

const SUB_ADMIN_CAPS = new Set<PermissionCapability>([
  'AUTH_SELF',
  'REGISTER_STUDENT',
  'EDIT_STUDENT_INFO',
  'RECORD_PAYMENT_PENDING',
  'UPLOAD_PAYMENT_PROOF',
  'PRINT_INDIVIDUAL_RECEIPT',
  'VIEW_OWN_RECORDED_PAYMENTS',
  'VIEW_PAYMENT_PROOF',
]);

export function useCan(role: UserRole, capability: PermissionCapability): boolean {
  if (role === 'SUPER_ADMIN') return true;
  return SUB_ADMIN_CAPS.has(capability);
}

export function Can({
  role,
  capability,
  fallback = null,
  children,
}: {
  role: UserRole;
  capability: PermissionCapability;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}) {
  return useCan(role, capability) ? <>{children}</> : <>{fallback}</>;
}

