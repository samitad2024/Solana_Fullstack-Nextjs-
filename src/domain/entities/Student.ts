// Domain Entity: Student & Pure Financial Calculation Helpers
import { Money } from '@/lib/format/money';
import type { Payment } from './Payment';

export type StudentStatus = 'ACTIVE' | 'COC_READY' | 'CANCELLED' | 'ARCHIVED';

export interface StudentUpdatePayload {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  gender?: string;
  phone?: string;
  alternativePhone?: string | null;
  emergencyContact?: string | null;
  emergencyPhone?: string | null;
  program?: string;
  machineryCategory?: string;
  licenseType?: string;
}

export interface Student {
  id: string;
  studentId: string; // e.g. SOL-2026-00001
  firstName: string;
  middleName: string;
  lastName: string;
  gender: string;
  phone: string;
  alternativePhone: string | null;
  emergencyContact: string | null;
  emergencyPhone: string | null;
  program: string;
  machineryCategory: string;
  licenseType: string;
  status: StudentStatus;
  registeredAt: string;
  cocTransitionAt: string | null;
  archivedAt: string | null;
  createdBy: string;
  createdByName: string | null;
  totalFee: string;
  remainingBalance: string;
  verifiedPaidAmount: string;
  pendingPaidAmount: string;
  rejectedPaymentCount?: number;
  isOverpaid: boolean;
  overpaidAmount: string;
  createdAt: string;
  updatedAt: string;
  payments?: Payment[];
}

export interface StudentLedgerTotals {
  verifiedPaidAmount: string;
  pendingPaidAmount: string;
  rejectedPaymentCount?: number;
}

/**
 * Pure domain calculation: derives authoritative remaining balance and overpayment
 * state from pre-aggregated verified and pending payment totals.
 */
export function enrichStudentWithTotals(
  student: Student,
  totals: StudentLedgerTotals,
  payments?: Payment[],
): Student {
  const verifiedPaid = totals.verifiedPaidAmount;
  const pendingPaid = totals.pendingPaidAmount;
  const rawDiff = Money.sub(student.totalFee, verifiedPaid);
  const remainingBalance = Money.max(Money.zero(), rawDiff);
  const isOverpaid = Money.gt(verifiedPaid, student.totalFee);
  const overpaidAmount = isOverpaid ? Money.sub(verifiedPaid, student.totalFee) : Money.zero();

  return {
    ...student,
    ...(payments !== undefined ? { payments: [...payments] } : {}),
    verifiedPaidAmount: verifiedPaid,
    pendingPaidAmount: pendingPaid,
    ...(totals.rejectedPaymentCount !== undefined
      ? { rejectedPaymentCount: totals.rejectedPaymentCount }
      : {}),
    remainingBalance,
    isOverpaid,
    overpaidAmount,
  };
}

/**
 * Pure domain calculation: derives authoritative verified paid, pending paid,
 * unresolved rejected payment count (cleared once a subsequent payment is verified),
 * remaining balance, and overpayment state from a student's payment ledger.
 */
export function enrichStudentWithLedger(student: Student, payments: Payment[]): Student {
  let verifiedPaid = Money.zero();
  let pendingPaid = Money.zero();
  let latestVerifiedMs: number | null = null;

  for (const p of payments) {
    if (p.verificationStatus === 'VERIFIED') {
      verifiedPaid = Money.add(verifiedPaid, p.paidAmount);
      const ts = Date.parse(p.verifiedAt ?? p.updatedAt);
      if (Number.isFinite(ts) && (latestVerifiedMs === null || ts > latestVerifiedMs)) {
        latestVerifiedMs = ts;
      }
    } else if (p.verificationStatus === 'PENDING') {
      pendingPaid = Money.add(pendingPaid, p.paidAmount);
    }
  }

  let rejectedPaymentCount = 0;
  for (const p of payments) {
    if (p.verificationStatus === 'REJECTED') {
      const ts = Date.parse(p.verifiedAt ?? p.updatedAt);
      if (latestVerifiedMs === null || !Number.isFinite(ts) || ts > latestVerifiedMs) {
        rejectedPaymentCount += 1;
      }
    }
  }

  return enrichStudentWithTotals(
    student,
    {
      verifiedPaidAmount: verifiedPaid,
      pendingPaidAmount: pendingPaid,
      rejectedPaymentCount,
    },
    payments,
  );
}

export function getStudentFullName(
  student: Pick<Student, 'firstName' | 'middleName' | 'lastName'>,
): string {
  return [student.firstName, student.middleName, student.lastName]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
}

