// Domain Policy: Role-Based Access Control (RBAC)
// Pure business authorization rules — decoupled from Next.js or Prisma.

import type { User, UserRole } from '../entities/User';
import { AuthorizationError } from '../errors/DomainError';

export type PermissionCapability =
  | 'AUTH_SELF'
  | 'REGISTER_STUDENT'
  | 'EDIT_STUDENT_INFO'
  | 'RECORD_PAYMENT_PENDING'
  | 'UPLOAD_PAYMENT_PROOF'
  | 'PRINT_INDIVIDUAL_RECEIPT'
  | 'VIEW_OWN_RECORDED_PAYMENTS'
  | 'VIEW_FINANCIAL_SUMMARY'
  | 'VERIFY_PAYMENT'
  | 'REJECT_PAYMENT'
  | 'MOVE_STUDENT_TO_COC'
  | 'REVERT_STUDENT_TO_ACTIVE'
  | 'DOWNLOAD_COC_PDF_LIST'
  | 'EXPORT_FINANCIAL_REPORT'
  | 'DELETE_CLEARED_COC_STUDENT'
  | 'MANAGE_SUB_ADMINS'
  | 'CONFIGURE_SYSTEM'
  | 'VIEW_AUDIT_LOGS'
  | 'SYSTEM_BACKUP'
  | 'VIEW_PAYMENT_PROOF';

const SUPER_ADMIN_PERMISSIONS: Readonly<Record<PermissionCapability, boolean>> = Object.freeze({
  AUTH_SELF: true,
  REGISTER_STUDENT: true,
  EDIT_STUDENT_INFO: true,
  RECORD_PAYMENT_PENDING: true,
  UPLOAD_PAYMENT_PROOF: true,
  PRINT_INDIVIDUAL_RECEIPT: true,
  VIEW_OWN_RECORDED_PAYMENTS: true,
  VIEW_FINANCIAL_SUMMARY: true,
  VERIFY_PAYMENT: true,
  REJECT_PAYMENT: true,
  MOVE_STUDENT_TO_COC: true,
  REVERT_STUDENT_TO_ACTIVE: true,
  DOWNLOAD_COC_PDF_LIST: true,
  EXPORT_FINANCIAL_REPORT: true,
  DELETE_CLEARED_COC_STUDENT: true,
  MANAGE_SUB_ADMINS: true,
  CONFIGURE_SYSTEM: true,
  VIEW_AUDIT_LOGS: true,
  SYSTEM_BACKUP: true,
  VIEW_PAYMENT_PROOF: true,
});

const SUB_ADMIN_PERMISSIONS: Readonly<Record<PermissionCapability, boolean>> = Object.freeze({
  AUTH_SELF: true,
  REGISTER_STUDENT: true,
  EDIT_STUDENT_INFO: true,
  RECORD_PAYMENT_PENDING: true,
  UPLOAD_PAYMENT_PROOF: true,
  PRINT_INDIVIDUAL_RECEIPT: true,
  VIEW_OWN_RECORDED_PAYMENTS: true,
  VIEW_FINANCIAL_SUMMARY: false,
  VERIFY_PAYMENT: false,
  REJECT_PAYMENT: false,
  MOVE_STUDENT_TO_COC: false,
  REVERT_STUDENT_TO_ACTIVE: false,
  DOWNLOAD_COC_PDF_LIST: false,
  EXPORT_FINANCIAL_REPORT: false,
  DELETE_CLEARED_COC_STUDENT: false,
  MANAGE_SUB_ADMINS: false,
  CONFIGURE_SYSTEM: false,
  VIEW_AUDIT_LOGS: false,
  SYSTEM_BACKUP: false,
  VIEW_PAYMENT_PROOF: true,
});

export const ROLE_PERMISSIONS: Readonly<
  Record<UserRole, Readonly<Record<PermissionCapability, boolean>>>
> = Object.freeze({
  SUPER_ADMIN: SUPER_ADMIN_PERMISSIONS,
  SUB_ADMIN: SUB_ADMIN_PERMISSIONS,
});

export function hasPermission(role: UserRole, capability: PermissionCapability): boolean {
  const permissions = ROLE_PERMISSIONS[role];
  if (!permissions || !Object.prototype.hasOwnProperty.call(permissions, capability)) {
    return false;
  }
  return permissions[capability] === true;
}

export function assertPermission(
  user: User,
  capability: PermissionCapability,
  customMessage?: string,
): void {
  if (!user.isActive) {
    throw new AuthorizationError('User account is deactivated. Contact the Super Administrator.');
  }
  if (!hasPermission(user.role, capability)) {
    throw new AuthorizationError(
      customMessage || `Access Denied: Role ${user.role} lacks permission for ${capability}.`,
    );
  }
}

export function assertSuperAdmin(user: User, customMessage?: string): void {
  if (!user.isActive) {
    throw new AuthorizationError('User account is deactivated. Contact the Super Administrator.');
  }
  if (user.role !== 'SUPER_ADMIN') {
    throw new AuthorizationError(
      customMessage || 'Access Denied: Only Super Administrator is authorized for this action.',
    );
  }
}

