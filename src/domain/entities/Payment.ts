// Domain Entity: Payment & Proof Value Objects
// Pure domain model — zero framework or infrastructure dependencies.
import type { StudentStatus } from './Student';

export type PaymentCategory = 'FIRST_ROUND' | 'SECOND_ROUND' | 'EXAMINATION' | 'ADDITIONAL';

export type PaymentMethod =
  'CASH' | 'TELEBIRR' | 'CBE' | 'AWASH' | 'DASHEN' | 'BANK_TRANSFER' | 'OTHER';

export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface StudentSnapshot {
  studentId: string;
  studentCode: string;
  fullName: string;
  machineryCategory: string;
  licenseType: string;
  program: string;
}

export interface PaymentProof {
  id: string;
  paymentId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  checksumSha256: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface Payment {
  id: string;
  paymentId: string;
  studentId: string | null;
  studentName: string | null;
  studentCode: string | null;
  machineryCategory: string | null;
  paymentCategory: PaymentCategory;
  paidAmount: string;
  remainingBalance: string;
  payerName: string;
  paidAccount: string;
  paymentMethod: PaymentMethod;
  transactionNumber: string | null;
  receiptNumber: string;
  paymentDate: string;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  recordedBy: string;
  recordedByName: string | null;
  verifiedBy: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  studentStatus: StudentStatus | null;
  studentStatusAtDeletion: string | null;
  studentSnapshot: StudentSnapshot | null;
  createdAt: string;
  updatedAt: string;
  proofs: PaymentProof[];
}

export function isBankPaymentMethod(method: PaymentMethod): boolean {
  return ['CBE', 'AWASH', 'DASHEN', 'BANK_TRANSFER'].includes(method);
}
