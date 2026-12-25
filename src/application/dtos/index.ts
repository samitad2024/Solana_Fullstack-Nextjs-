import type { z } from 'zod';
import type { PaymentCategory, PaymentMethod, StudentStatus } from '@/domain/entities';
import type {
  auditFiltersSchema,
  archiveStudentsSchema,
  changePasswordSchema,
  cocReportFiltersSchema,
  createSubAdminSchema,
  loginSchema,
  paymentFiltersSchema,
  permanentDeleteStudentsSchema,
  purgeStudentsSchema,
  rejectPaymentSchema,
  studentFiltersSchema,
  updateStudentStatusSchema,
} from '../schemas';

export interface InitialPaymentDTO {
  paidAmount: string | number;
  payerName: string;
  paidAccount: string;
  paymentMethod: PaymentMethod;
  transactionNumber?: string | null | undefined;
  paymentDate?: string | undefined;
}

export interface RegisterStudentDTO {
  firstName: string;
  middleName: string;
  lastName: string;
  gender: string;
  phone: string;
  alternativePhone?: string | null | undefined;
  emergencyContact?: string | null | undefined;
  emergencyPhone?: string | null | undefined;
  program: string;
  machineryCategory?: string | null | undefined;
  licenseType: string;
  totalFee: string | number;
  initialPayment?: InitialPaymentDTO | undefined;
}

export interface RecordPaymentDTO {
  studentId: string;
  paymentCategory: PaymentCategory;
  paidAmount: string | number;
  payerName: string;
  paidAccount: string;
  paymentMethod: PaymentMethod;
  transactionNumber?: string | null | undefined;
  paymentDate?: string | undefined;
}

export interface UpdatePaymentDTO {
  paymentCategory?: PaymentCategory | undefined;
  paidAmount?: string | number | undefined;
  payerName?: string | undefined;
  paidAccount?: string | undefined;
  paymentMethod?: PaymentMethod | undefined;
  transactionNumber?: string | null | undefined;
  paymentDate?: string | undefined;
}

export interface StudentFiltersDTO {
  search?: string;
  status?: StudentStatus | 'ALL';
  category?: string;
  verificationStatus?: 'VERIFIED' | 'PENDING' | 'ALL';
  financialStatus?: 'FULLY_PAID' | 'UNPAID' | 'ALL';
  sort?:
    | 'registeredAt.asc'
    | 'registeredAt.desc'
    | 'name.asc'
    | 'name.desc'
    | 'balance.asc'
    | 'balance.desc'
    | 'status.asc'
    | 'status.desc';
  page?: number;
  pageSize?: number;
}

export type LoginDTO = z.infer<typeof loginSchema>;
export type ChangePasswordDTO = z.infer<typeof changePasswordSchema>;
export type CreateSubAdminDTO = z.infer<typeof createSubAdminSchema>;
export type UpdateStudentStatusDTO = z.infer<typeof updateStudentStatusSchema>;
export type RejectPaymentDTO = z.infer<typeof rejectPaymentSchema>;
export type PurgeStudentsDTO = z.infer<typeof purgeStudentsSchema>;
export type PermanentDeleteStudentsDTO = z.infer<typeof permanentDeleteStudentsSchema>;
export type ArchiveStudentsDTO = z.infer<typeof archiveStudentsSchema>;
export type StudentFiltersQueryDTO = z.infer<typeof studentFiltersSchema>;
export type PaymentFiltersDTO = z.infer<typeof paymentFiltersSchema>;
export type COCReportFiltersDTO = z.infer<typeof cocReportFiltersSchema>;
export type AuditFiltersDTO = z.infer<typeof auditFiltersSchema>;
