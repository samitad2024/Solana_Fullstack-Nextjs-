import Decimal from 'decimal.js-light';
import { z } from 'zod';
import { normalizePhone } from '@/lib/format/phone';

// Shared primitives (Section 11)
export const ethiopianPhone = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s\-()]/g, ''))
  .pipe(
    z
      .string()
      .min(
        9,
        'Validation Error: A valid Ethiopian phone number (e.g. +251 9... or 09...) is required.',
      )
      .max(20)
      .regex(
        /^(\+?251|0)?[79]\d{8}$/,
        'Enter a valid Ethiopian mobile number (09XXXXXXXX or +2519XXXXXXXX).',
      ),
  )
  .transform((val) => normalizePhone(val));

export const optionalEthiopianPhone = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => {
    if (!val) return null;
    return normalizePhone(val);
  });

export const moneyString = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/,/g, ''))
  .refine((s) => /^\d+(\.\d+)?$/.test(s), 'Amount must be a valid positive number.')
  .refine(
    (s) => /^\d+(\.\d{1,2})?$/.test(s),
    'Validation Error: Amount cannot have more than 2 decimal places.',
  )
  .refine((s) => new Decimal(s).gt(0), 'Amount must be greater than 0 ETB.')
  .refine((s) => new Decimal(s).lte('9999999999.99'), 'Amount exceeds maximum allowed value.')
  .transform((s) => new Decimal(s).toFixed(2));

export const personName = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters.')
  .max(50, 'Name must be at most 50 characters.')
  .regex(/^[\p{L}\p{M}'\-\s]+$/u, 'Names may contain letters, apostrophes and hyphens only.');

export const studentStatusEnum = z.enum(['ACTIVE', 'COC_READY', 'CANCELLED', 'ARCHIVED']);
export const paymentCategoryEnum = z.enum([
  'FIRST_ROUND',
  'SECOND_ROUND',
  'EXAMINATION',
  'ADDITIONAL',
]);
export const paymentMethodEnum = z.enum([
  'CASH',
  'TELEBIRR',
  'CBE',
  'AWASH',
  'DASHEN',
  'BANK_TRANSFER',
  'OTHER',
]);
export const verificationStatusEnum = z.enum(['PENDING', 'VERIFIED', 'REJECTED']);

export const loginSchema = z
  .object({
    username: z.string().trim().min(1, 'Username is required.').max(50),
    password: z.string().min(1, 'Password is required.').max(128),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: z.string().min(1, 'New password is required.').max(128),
    confirmPassword: z.string().min(1, 'Password confirmation is required.').max(128),
  })
  .strict()
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'New password and confirmation do not match.',
  });

export const createSubAdminSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters.')
      .max(50)
      .regex(
        /^[a-zA-Z0-9._-]+$/,
        'Username may contain letters, digits, dots, underscores, and hyphens.',
      ),
    email: z.string().trim().email('Valid email address is required.').max(100),
    fullName: z.string().trim().min(2, 'Full name is required.').max(100),
  })
  .strict();

export const optionalTransactionNumber = z
  .string()
  .trim()
  .max(100)
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null));

export const initialPaymentSchema = z
  .object({
    paidAmount: moneyString,
    payerName: z
      .string()
      .trim()
      .min(1, 'Validation Error: Payer name is required for the initial payment.')
      .max(100),
    paidAccount: z
      .string()
      .trim()
      .min(1, 'Validation Error: Paid account / sender phone number is required.')
      .max(100),
    paymentMethod: paymentMethodEnum,
    transactionNumber: optionalTransactionNumber,
    paymentDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD payment date is required.')
      .optional(),
  })
  .strict();

export const registerStudentSchema = z
  .object({
    firstName: personName,
    middleName: personName,
    lastName: personName,
    gender: z.string().trim().min(1, 'Gender is required.').max(10),
    phone: ethiopianPhone,
    alternativePhone: optionalEthiopianPhone,
    emergencyContact: z
      .string()
      .trim()
      .max(100)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    emergencyPhone: optionalEthiopianPhone,
    program: z
      .string()
      .trim()
      .max(100)
      .optional()
      .nullable()
      .transform((v) => v ?? ''),
    machineryCategory: z
      .string()
      .trim()
      .max(100)
      .optional()
      .nullable()
      .transform((v) => v ?? ''),
    licenseType: z
      .string()
      .trim()
      .max(50)
      .optional()
      .nullable()
      .transform((v) => v ?? ''),
    totalFee: moneyString,
    initialPayment: initialPaymentSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.initialPayment) {
      const initDec = new Decimal(data.initialPayment.paidAmount);
      const totalDec = new Decimal(data.totalFee);
      if (initDec.gt(totalDec)) {
        const fmtInit = Number(initDec.toFixed(2)).toLocaleString('en-US');
        const fmtTotal = Number(totalDec.toFixed(2)).toLocaleString('en-US');
        ctx.addIssue({
          code: 'custom',
          path: ['initialPayment', 'paidAmount'],
          message: `Validation Error: Initial payment (${fmtInit} ETB) cannot exceed the course fee (${fmtTotal} ETB).`,
        });
      }
    }
  });

export const updateStudentDetailsSchema = z
  .object({
    firstName: personName.optional(),
    middleName: personName.optional(),
    lastName: personName.optional(),
    gender: z.string().trim().min(1, 'Gender is required.').max(10).optional(),
    phone: ethiopianPhone.optional(),
    alternativePhone: optionalEthiopianPhone,
    emergencyContact: z
      .string()
      .trim()
      .max(100)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    emergencyPhone: optionalEthiopianPhone,
    program: z.string().trim().max(100).optional(),
    machineryCategory: z.string().trim().max(100).optional(),
    licenseType: z.string().trim().max(50).optional(),
  })
  .strict();

export const updateStudentStatusSchema = z
  .object({
    status: studentStatusEnum,
    acknowledgeOutstandingBalance: z.boolean().optional(),
  })
  .strict();

export const recordPaymentSchema = z
  .object({
    studentId: z.string().trim().min(1, 'Student ID is required.'),
    paymentCategory: paymentCategoryEnum,
    paidAmount: moneyString,
    payerName: z.string().trim().min(1, 'Validation Error: Payer full name is required.').max(100),
    paidAccount: z
      .string()
      .trim()
      .min(1, 'Validation Error: Paid account / phone number is required.')
      .max(100),
    paymentMethod: paymentMethodEnum,
    transactionNumber: optionalTransactionNumber,
    paymentDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD payment date is required.')
      .optional(),
  })
  .strict();

export const updatePaymentSchema = z
  .object({
    paymentCategory: paymentCategoryEnum.optional(),
    paidAmount: moneyString.optional(),
    payerName: z
      .string()
      .trim()
      .min(1, 'Validation Error: Payer full name is required.')
      .max(100)
      .optional(),
    paidAccount: z
      .string()
      .trim()
      .min(1, 'Validation Error: Paid account / phone number is required.')
      .max(100)
      .optional(),
    paymentMethod: paymentMethodEnum.optional(),
    transactionNumber: optionalTransactionNumber,
    paymentDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD payment date is required.')
      .optional(),
  })
  .strict();

export const rejectPaymentSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, 'Rejection reason is mandatory.')
      .min(5, 'Rejection reason must be at least 5 characters.')
      .max(500, 'Rejection reason must be at most 500 characters.'),
  })
  .strict();

export const purgeStudentsSchema = z
  .object({
    studentIds: z
      .array(z.string().trim().min(1))
      .min(1, 'Validation Error: Select at least one candidate to purge.'),
    confirmation: z.literal('PURGE', {
      message: 'Type PURGE to confirm candidate removal.',
    }),
  })
  .strict();

export const permanentDeleteStudentsSchema = z
  .object({
    studentIds: z
      .array(z.string().trim().min(1))
      .min(1, 'Validation Error: Select at least one trainee to permanently delete.'),
    confirmation: z.string().trim().min(1, 'Confirmation phrase is required.').max(100),
    password: z.string().min(1, 'Super Admin password is required.').max(128),
  })
  .strict();

export const archiveStudentsSchema = z
  .object({
    studentIds: z
      .array(z.string().trim().min(1))
      .min(1, 'Validation Error: Select at least one candidate to archive.'),
    note: z
      .string()
      .trim()
      .max(500, 'Archive note must be at most 500 characters.')
      .optional()
      .transform((val) => (val && val.length > 0 ? val : undefined)),
    acknowledgeOutstandingBalance: z.boolean().optional(),
  })
  .strict();

export const studentFiltersSchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    status: z.union([studentStatusEnum, z.literal('ALL')]).optional(),
    category: z.string().trim().max(100).optional(),
    verificationStatus: z.enum(['VERIFIED', 'PENDING', 'ALL']).optional(),
    financialStatus: z.enum(['FULLY_PAID', 'UNPAID', 'ALL']).optional(),
    sort: z
      .enum([
        'registeredAt.asc',
        'registeredAt.desc',
        'name.asc',
        'name.desc',
        'balance.asc',
        'balance.desc',
        'status.asc',
        'status.desc',
      ])
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const paymentFiltersSchema = z
  .object({
    verificationStatus: z.union([verificationStatusEnum, z.literal('ALL')]).optional(),
    method: z.union([paymentMethodEnum, z.literal('ALL')]).optional(),
    category: z.union([paymentCategoryEnum, z.literal('ALL')]).optional(),
    studentId: z.string().trim().optional(),
    from: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    to: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const cocReportFiltersSchema = z
  .object({
    fromDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    toDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    category: z.string().trim().max(100).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.fromDate && data.toDate && data.fromDate > data.toDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['fromDate'],
        message: 'Validation Error: fromDate cannot be after toDate.',
      });
    }
  });

export const financialReportScopeEnum = z.enum(['all', 'current', 'archived']);

export const financialReportFiltersSchema = z
  .object({
    from: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD start date is required.')
      .optional(),
    to: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD end date is required.')
      .optional(),
    scope: financialReportScopeEnum.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.from && data.to && data.from > data.to) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'Validation Error: from date cannot be after to date.',
      });
    }
  });

export const auditFiltersSchema = z
  .object({
    actionType: z.string().trim().max(100).optional(),
    entityAffected: z.string().trim().max(50).optional(),
    userId: z.string().trim().uuid().optional(),
    from: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    to: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export const proofUploadSchema = z
  .object({
    fileName: z.string().trim().min(1).max(255),
    fileSize: z.number().int().positive(),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  })
  .strict();

export const analyticsRangeSchema = z.enum(['30d', '6m', '12m', 'yearly']);
