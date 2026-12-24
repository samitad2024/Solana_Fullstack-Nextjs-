import { describe, expect, it } from 'vitest';
import {
  archiveStudentsSchema,
  changePasswordSchema,
  cocReportFiltersSchema,
  createSubAdminSchema,
  purgeStudentsSchema,
  recordPaymentSchema,
  registerStudentSchema,
  rejectPaymentSchema,
  studentFiltersSchema,
} from '@/application/schemas';
import {
  enrichStudentWithLedger,
  getStudentFullName,
  isBankPaymentMethod,
  type Payment,
  type Student,
  type User,
} from '@/domain/entities';
import { AuthorizationError } from '@/domain/errors/DomainError';
import {
  assertPermission,
  assertSuperAdmin,
  hasPermission,
  ROLE_PERMISSIONS,
  type PermissionCapability,
} from '@/domain/policies/AccessPolicy';

function makeStudent(totalFee = '50000.00'): Student {
  return {
    id: 'stu-1',
    studentId: 'SOL-2026-00001',
    firstName: 'Abebe',
    middleName: 'Kebede',
    lastName: 'Tadesse',
    gender: 'Male',
    phone: '+251912345678',
    alternativePhone: null,
    emergencyContact: null,
    emergencyPhone: null,
    program: 'Heavy Machinery',
    machineryCategory: 'Excavator',
    licenseType: 'Level 3',
    status: 'ACTIVE',
    registeredAt: '2026-12-01T00:00:00.000Z',
    cocTransitionAt: null,
    archivedAt: null,
    createdBy: 'usr-1',
    createdByName: 'Admin',
    totalFee,
    remainingBalance: totalFee,
    verifiedPaidAmount: '0.00',
    pendingPaidAmount: '0.00',
    isOverpaid: false,
    overpaidAmount: '0.00',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

function makePayment(
  paidAmount: string,
  verificationStatus: Payment['verificationStatus'],
  id = 'pay-1',
): Payment {
  return {
    id,
    paymentId: `SOL-PAY-2026-${id}`,
    studentId: 'stu-1',
    studentName: 'Abebe Kebede Tadesse',
    studentCode: 'SOL-2026-00001',
    machineryCategory: 'Excavator',
    paymentCategory: 'FIRST_ROUND',
    paidAmount,
    remainingBalance: '0.00',
    payerName: 'Abebe',
    paidAccount: '+251912345678',
    paymentMethod: 'TELEBIRR',
    transactionNumber: `TX-${id}`,
    receiptNumber: `SOL-REC-2026-${id}`,
    paymentDate: '2026-12-01',
    verificationStatus,
    rejectionReason: null,
    recordedBy: 'usr-1',
    recordedByName: 'Admin',
    verifiedBy: null,
    verifiedByName: null,
    verifiedAt: null,
    studentStatus: null,
    studentStatusAtDeletion: null,
    studentSnapshot: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    proofs: [],
  };
}

const activeSuperAdmin: User = {
  id: 'u-super',
  username: 'super',
  email: 's@test.local',
  fullName: 'Super',
  role: 'SUPER_ADMIN',
  isActive: true,
  mustChangePassword: false,
  lastLoginAt: null,
  failedLoginCount: 0,
  lockedUntil: null,
  createdByUserId: null,
  deactivatedAt: null,
  createdAt: '',
  updatedAt: '',
};

const activeSubAdmin: User = {
  ...activeSuperAdmin,
  id: 'u-sub',
  username: 'sub',
  role: 'SUB_ADMIN',
};

const inactiveSubAdmin: User = {
  ...activeSubAdmin,
  id: 'u-inactive',
  isActive: false,
};

describe('§1 Domain Entities & Pure Functions', () => {
  it('BE-1-01/02: getStudentFullName joins and trims whitespace', () => {
    expect(
      getStudentFullName({ firstName: 'Abebe', middleName: 'Kebede', lastName: 'Tadesse' }),
    ).toBe('Abebe Kebede Tadesse');
    expect(
      getStudentFullName({
        firstName: '  Abebe ',
        middleName: '  Kebede  ',
        lastName: ' Tadesse ',
      }),
    ).toBe('Abebe Kebede Tadesse');
  });

  it('BE-1-03/04: isBankPaymentMethod identifies bank vs non-bank methods', () => {
    for (const m of ['CBE', 'AWASH', 'DASHEN', 'BANK_TRANSFER'] as const) {
      expect(isBankPaymentMethod(m)).toBe(true);
    }
    for (const m of ['CASH', 'TELEBIRR', 'OTHER'] as const) {
      expect(isBankPaymentMethod(m)).toBe(false);
    }
  });
});

describe('§2 Ledger Derivation (enrichStudentWithLedger)', () => {
  it('BE-2-01: no payments', () => {
    const res = enrichStudentWithLedger(makeStudent('50000.00'), []);
    expect(res.verifiedPaidAmount).toBe('0.00');
    expect(res.pendingPaidAmount).toBe('0.00');
    expect(res.remainingBalance).toBe('50000.00');
  });

  it('BE-2-02: one PENDING payment moves no money', () => {
    const res = enrichStudentWithLedger(makeStudent('50000.00'), [
      makePayment('20000.00', 'PENDING'),
    ]);
    expect(res.verifiedPaidAmount).toBe('0.00');
    expect(res.pendingPaidAmount).toBe('20000.00');
    expect(res.remainingBalance).toBe('50000.00');
  });

  it('BE-2-03/04/05: VERIFIED reduces, REJECTED contributes nothing, combined works', () => {
    const res = enrichStudentWithLedger(makeStudent('50000.00'), [
      makePayment('20000.00', 'VERIFIED', '1'),
      makePayment('15000.00', 'PENDING', '2'),
      makePayment('10000.00', 'REJECTED', '3'),
    ]);
    expect(res.verifiedPaidAmount).toBe('20000.00');
    expect(res.pendingPaidAmount).toBe('15000.00');
    expect(res.remainingBalance).toBe('30000.00');
  });

  it('BE-2-06/07/08: exact and overpaid clamp to 0.00 and expose isOverpaid', () => {
    const exact = enrichStudentWithLedger(makeStudent('50000.00'), [
      makePayment('50000.00', 'VERIFIED'),
    ]);
    expect(exact.remainingBalance).toBe('0.00');
    expect(exact.isOverpaid).toBe(false);

    const over = enrichStudentWithLedger(makeStudent('50000.00'), [
      makePayment('60000.00', 'VERIFIED'),
    ]);
    expect(over.remainingBalance).toBe('0.00');
    expect(over.isOverpaid).toBe(true);
    expect(over.overpaidAmount).toBe('10000.00');
  });

  it('BE-2-09/11: 33 x 333.33 exactness and purity', () => {
    const student = makeStudent('20000.00');
    const payments = Array.from({ length: 33 }, (_, i) =>
      makePayment('333.33', 'VERIFIED', String(i)),
    );
    const r1 = enrichStudentWithLedger(student, payments);
    const r2 = enrichStudentWithLedger(student, payments);
    expect(r1.verifiedPaidAmount).toBe('10999.89');
    expect(r1.remainingBalance).toBe('9000.11');
    expect(r1).toEqual(r2);
    expect(student.remainingBalance).toBe('20000.00');
  });
});

describe('§3 AccessPolicy & Capability Matrix', () => {
  const allCapabilities: PermissionCapability[] = [
    'AUTH_SELF',
    'REGISTER_STUDENT',
    'EDIT_STUDENT_INFO',
    'RECORD_PAYMENT_PENDING',
    'UPLOAD_PAYMENT_PROOF',
    'PRINT_INDIVIDUAL_RECEIPT',
    'VIEW_OWN_RECORDED_PAYMENTS',
    'VIEW_FINANCIAL_SUMMARY',
    'VERIFY_PAYMENT',
    'REJECT_PAYMENT',
    'MOVE_STUDENT_TO_COC',
    'REVERT_STUDENT_TO_ACTIVE',
    'DOWNLOAD_COC_PDF_LIST',
    'EXPORT_FINANCIAL_REPORT',
    'DELETE_CLEARED_COC_STUDENT',
    'MANAGE_SUB_ADMINS',
    'CONFIGURE_SYSTEM',
    'VIEW_AUDIT_LOGS',
    'SYSTEM_BACKUP',
    'VIEW_PAYMENT_PROOF',
  ];

  const subAdminAllowed = new Set<PermissionCapability>([
    'AUTH_SELF',
    'REGISTER_STUDENT',
    'EDIT_STUDENT_INFO',
    'RECORD_PAYMENT_PENDING',
    'UPLOAD_PAYMENT_PROOF',
    'PRINT_INDIVIDUAL_RECEIPT',
    'VIEW_OWN_RECORDED_PAYMENTS',
    'VIEW_PAYMENT_PROOF',
  ]);

  it('BE-3-01/02/03/04: matrix matches every role/capability row and denies unknown', () => {
    for (const cap of allCapabilities) {
      expect(hasPermission('SUPER_ADMIN', cap)).toBe(true);
      expect(hasPermission('SUB_ADMIN', cap)).toBe(subAdminAllowed.has(cap));
    }
    expect(hasPermission('SUB_ADMIN', 'VERIFY_PAYMENT')).toBe(false);
    expect(hasPermission('SUPER_ADMIN', 'NOT_A_CAPABILITY' as PermissionCapability)).toBe(false);
  });

  it('BE-3-05..10: assertPermission & assertSuperAdmin enforce active & role checks', () => {
    expect(() => assertPermission(inactiveSubAdmin, 'REGISTER_STUDENT')).toThrow(
      'User account is deactivated. Contact the Super Administrator.',
    );
    expect(() => assertPermission(activeSubAdmin, 'VERIFY_PAYMENT')).toThrow(AuthorizationError);
    expect(() => assertPermission(activeSubAdmin, 'VERIFY_PAYMENT', 'custom msg')).toThrow(
      'custom msg',
    );
    expect(() => assertSuperAdmin(activeSubAdmin)).toThrow(
      'Access Denied: Only Super Administrator is authorized for this action.',
    );
    expect(() => assertSuperAdmin({ ...activeSuperAdmin, isActive: false })).toThrow(
      'User account is deactivated. Contact the Super Administrator.',
    );
    expect(() => assertSuperAdmin(activeSuperAdmin)).not.toThrow();
  });

  it('BE-3-11: ROLE_PERMISSIONS is frozen at runtime', () => {
    expect(Object.isFrozen(ROLE_PERMISSIONS)).toBe(true);
    expect(Object.isFrozen(ROLE_PERMISSIONS.SUB_ADMIN)).toBe(true);
    expect(() => {
      (ROLE_PERMISSIONS.SUB_ADMIN as Record<string, boolean>)['VERIFY_PAYMENT'] = true;
    }).toThrow();
  });
});

describe('Zod Schemas (Section 11)', () => {
  it('validates registerStudentSchema, rejectPaymentSchema, purgeStudentsSchema, cocReportFiltersSchema', () => {
    expect(
      registerStudentSchema.safeParse({
        firstName: '<script>alert(1)</script>',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '0912345678',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: '50000',
      }).success,
    ).toBe(false);

    expect(
      registerStudentSchema.safeParse({
        firstName: "O'Brien",
        middleName: 'Haile-Mariam',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '0912 345 678',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: '50,000',
      }).success,
    ).toBe(true);

    expect(rejectPaymentSchema.safeParse({ reason: 'abcd' }).success).toBe(false);
    expect(purgeStudentsSchema.safeParse({ studentIds: ['1'], confirmation: 'NOPE' }).success).toBe(
      false,
    );
    expect(
      cocReportFiltersSchema.safeParse({ fromDate: '2026-12-10', toDate: '2026-12-01' }).success,
    ).toBe(false);
    expect(studentFiltersSchema.parse({ pageSize: 50 }).pageSize).toBe(50);
    expect(
      recordPaymentSchema.safeParse({
        studentId: 'SOL-2026-00001',
        paymentCategory: 'FIRST_ROUND',
        paidAmount: '1000',
        payerName: 'Abebe',
        paidAccount: '0911111111',
        paymentMethod: 'CASH',
        transactionNumber: 'TX1',
        unknownField: true,
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'old-password-123',
        newPassword: 'NewStrongPassword123!',
        confirmPassword: 'MismatchPassword123!',
      }).success,
    ).toBe(false);

    expect(
      createSubAdminSchema.safeParse({
        username: 'sub_1',
        email: 'sub1@solana.local',
        fullName: 'Sub Admin One',
      }).success,
    ).toBe(true);

    expect(
      registerStudentSchema.safeParse({
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '0912345678',
        alternativePhone: '0911223344',
        emergencyContact: '   ',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: '50000',
        initialPayment: {
          paidAmount: '60000',
          payerName: 'Abebe',
          paidAccount: '0912345678',
          paymentMethod: 'CASH',
          transactionNumber: 'TX-OVER',
        },
      }).success,
    ).toBe(false);

    const optionalFieldsParsed = registerStudentSchema.safeParse({
      firstName: 'Abebe',
      middleName: 'Kebede',
      lastName: 'Tadesse',
      gender: 'Male',
      phone: '0912345678',
      machineryCategory: 'Excavator',
      totalFee: '50000',
      initialPayment: {
        paidAmount: '10000',
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'CASH',
        transactionNumber: '   ',
      },
    });
    expect(optionalFieldsParsed.success).toBe(true);
    if (optionalFieldsParsed.success) {
      expect(optionalFieldsParsed.data.program).toBe('');
      expect(optionalFieldsParsed.data.licenseType).toBe('');
      expect(optionalFieldsParsed.data.initialPayment?.transactionNumber).toBeNull();
    }

    const optionalRecordTx = recordPaymentSchema.safeParse({
      studentId: 'SOL-2026-00001',
      paymentCategory: 'SECOND_ROUND',
      paidAmount: '1000',
      payerName: 'Abebe',
      paidAccount: '0911111111',
      paymentMethod: 'CASH',
      transactionNumber: null,
    });
    expect(optionalRecordTx.success).toBe(true);
    if (optionalRecordTx.success) {
      expect(optionalRecordTx.data.transactionNumber).toBeNull();
    }

    expect(archiveStudentsSchema.safeParse({ studentIds: [] }).success).toBe(false);
    expect(archiveStudentsSchema.safeParse({ studentIds: ['stu-1'] }).success).toBe(true);
    const archivedWithBlankNote = archiveStudentsSchema.safeParse({
      studentIds: ['stu-1'],
      note: '   ',
    });
    expect(archivedWithBlankNote.success).toBe(true);
    if (archivedWithBlankNote.success) {
      expect(archivedWithBlankNote.data.note).toBeUndefined();
    }
    const archivedWithNote = archiveStudentsSchema.safeParse({
      studentIds: ['stu-1'],
      note: '  March batch  ',
      acknowledgeOutstandingBalance: true,
    });
    expect(archivedWithNote.success).toBe(true);
    if (archivedWithNote.success) {
      expect(archivedWithNote.data.note).toBe('March batch');
      expect(archivedWithNote.data.acknowledgeOutstandingBalance).toBe(true);
    }
  });
});

