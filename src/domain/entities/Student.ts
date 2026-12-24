// Domain Entity: Student & Pure Financial Calculation Helpers
import { Money } from '@/lib/format/money';
import type { Payment } from './Payment';

export type StudentStatus = 'ACTIVE' | 'COC_READY' | 'CANCELLED' | 'ARCHIVED';

export interface StudentUpdatePayload {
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
  isOverpaid: boolean;
  overpaidAmount: string;
  createdAt: string;
  updatedAt: string;
  payments?: Payment[];
}

/**
 * Pure domain calculation: derives authoritative verified paid, pending paid,
 * remaining balance, and overpayment state from a student's payment ledger.
 */
export function enrichStudentWithLedger(student: Student, payments: Payment[]): Student {
  let verifiedPaid = Money.zero();
  let pendingPaid = Money.zero();

  for (const p of payments) {
    if (p.verificationStatus === 'VERIFIED') {
      verifiedPaid = Money.add(verifiedPaid, p.paidAmount);
    } else if (p.verificationStatus === 'PENDING') {
      pendingPaid = Money.add(pendingPaid, p.paidAmount);
    }
  }

  const rawDiff = Money.sub(student.totalFee, verifiedPaid);
  const remainingBalance = Money.max(Money.zero(), rawDiff);
  const isOverpaid = Money.gt(verifiedPaid, student.totalFee);
  const overpaidAmount = isOverpaid ? Money.sub(verifiedPaid, student.totalFee) : Money.zero();

  return {
    ...student,
    payments: [...payments],
    verifiedPaidAmount: verifiedPaid,
    pendingPaidAmount: pendingPaid,
    remainingBalance,
    isOverpaid,
    overpaidAmount,
  };
}

export function getStudentFullName(
  student: Pick<Student, 'firstName' | 'middleName' | 'lastName'>,
): string {
  return [student.firstName, student.middleName, student.lastName]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
}

