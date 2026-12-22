import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaAuditLogRepository } from '@/infrastructure/prisma/AuditLogRepository';
import { PrismaPaymentRepository } from '@/infrastructure/prisma/PaymentRepository';
import { PrismaSequenceRepository } from '@/infrastructure/prisma/SequenceRepository';
import { PrismaStudentRepository } from '@/infrastructure/prisma/StudentRepository';
import { PrismaUserRepository } from '@/infrastructure/prisma/UserRepository';
import { prisma, truncateAllTables } from '../helpers/db';

describe('Phase 1 Data Layer Integration (PostgreSQL)', () => {
  const userRepo = new PrismaUserRepository(prisma);
  const studentRepo = new PrismaStudentRepository(prisma);
  const paymentRepo = new PrismaPaymentRepository(prisma);
  const auditRepo = new PrismaAuditLogRepository(prisma);
  const sequenceRepo = new PrismaSequenceRepository(prisma);

  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('inserts a user, student, and payment via repositories and reads them back', async () => {
    const user = await userRepo.create({
      username: 'superadmin',
      email: 'super@solana.local',
      passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$dummy$hash',
      fullName: 'Super Administrator',
      role: 'SUPER_ADMIN',
    });

    const studentCode = await sequenceRepo.allocateStudentCode(2026);
    const student = await studentRepo.create({
      studentId: studentCode,
      firstName: 'Abebe',
      middleName: 'Kebede',
      lastName: 'Tadesse',
      gender: 'Male',
      phone: '+251912345678',
      program: 'Heavy Machinery Operator',
      machineryCategory: 'Excavator',
      licenseType: 'Level 3',
      totalFee: '50000.00',
      remainingBalance: '50000.00',
      createdBy: user.id,
    });

    const { paymentId, receiptNumber } = await sequenceRepo.allocatePaymentAndReceiptCodes(2026);
    const payment = await paymentRepo.create({
      paymentId,
      studentId: student.id,
      studentName: 'Abebe Kebede Tadesse',
      studentCode: student.studentId,
      machineryCategory: student.machineryCategory,
      paymentCategory: 'FIRST_ROUND',
      paidAmount: '20000.00',
      remainingBalance: '30000.00',
      payerName: 'Abebe Kebede',
      paidAccount: '+251912345678',
      paymentMethod: 'TELEBIRR',
      transactionNumber: 'TX-2026-001',
      receiptNumber,
      paymentDate: new Date('2026-12-02T00:00:00Z'),
      recordedBy: user.id,
    });

    const fetchedStudent = await studentRepo.findByIdOrCode(student.studentId);
    const fetchedPayment = await paymentRepo.findByIdOrCode(payment.paymentId);

    expect(fetchedStudent?.id).toBe(student.id);
    expect(fetchedStudent?.totalFee).toBe('50000.00');
    expect(fetchedPayment?.id).toBe(payment.id);
    expect(fetchedPayment?.paidAmount).toBe('20000.00');
    expect(fetchedPayment?.verificationStatus).toBe('PENDING');
  });

  it('allocates 10 distinct gap-free student codes under parallel contention', async () => {
    const codes = await Promise.all(
      Array.from({ length: 10 }, () => sequenceRepo.allocateStudentCode(2026)),
    );
    const unique = new Set(codes);
    expect(unique.size).toBe(10);
    expect([...codes].sort()).toEqual([
      'SOL-2026-00001',
      'SOL-2026-00002',
      'SOL-2026-00003',
      'SOL-2026-00004',
      'SOL-2026-00005',
      'SOL-2026-00006',
      'SOL-2026-00007',
      'SOL-2026-00008',
      'SOL-2026-00009',
      'SOL-2026-00010',
    ]);
  });

  it('enforces every Section 4.3 PostgreSQL constraint', async () => {
    const admin = await userRepo.create({
      username: 'AdminOne',
      email: 'Admin@Solana.local',
      passwordHash: 'hash1',
      fullName: 'Admin One',
      role: 'SUPER_ADMIN',
    });

    // 1. one_super_admin_only
    await expect(
      prisma.$executeRaw`
        INSERT INTO users (id, username, email, password_hash, full_name, role)
        VALUES (gen_random_uuid(), 'super2', 'super2@solana.local', 'h', 'Super 2', 'SUPER_ADMIN'::user_role_enum)
      `,
    ).rejects.toThrow();

    // 2. users_username_lower_key
    await expect(
      prisma.$executeRaw`
        INSERT INTO users (id, username, email, password_hash, full_name, role)
        VALUES (gen_random_uuid(), 'adminone', 'other@solana.local', 'h', 'Dup', 'SUB_ADMIN'::user_role_enum)
      `,
    ).rejects.toThrow();

    // 3. users_email_lower_key
    await expect(
      prisma.$executeRaw`
        INSERT INTO users (id, username, email, password_hash, full_name, role)
        VALUES (gen_random_uuid(), 'otheruser', 'admin@solana.local', 'h', 'Dup', 'SUB_ADMIN'::user_role_enum)
      `,
    ).rejects.toThrow();

    // 4. students_total_fee_positive
    await expect(
      prisma.$executeRaw`
        INSERT INTO students (id, student_id, first_name, middle_name, last_name, gender, phone, program, machinery_category, license_type, total_fee, remaining_balance, created_by)
        VALUES (gen_random_uuid(), 'SOL-2026-90001', 'A', 'B', 'C', 'Male', '+251911111111', 'P', 'Excavator', 'L3', 0, 0, ${admin.id}::uuid)
      `,
    ).rejects.toThrow();

    // 5. students_balance_non_negative
    await expect(
      prisma.$executeRaw`
        INSERT INTO students (id, student_id, first_name, middle_name, last_name, gender, phone, program, machinery_category, license_type, total_fee, remaining_balance, created_by)
        VALUES (gen_random_uuid(), 'SOL-2026-90002', 'A', 'B', 'C', 'Male', '+251911111111', 'P', 'Excavator', 'L3', 1000, -1, ${admin.id}::uuid)
      `,
    ).rejects.toThrow();

    // 6. students_coc_transition_required
    await expect(
      prisma.$executeRaw`
        INSERT INTO students (id, student_id, first_name, middle_name, last_name, gender, phone, program, machinery_category, license_type, status, coc_transition_at, total_fee, remaining_balance, created_by)
        VALUES (gen_random_uuid(), 'SOL-2026-90003', 'A', 'B', 'C', 'Male', '+251911111111', 'P', 'Excavator', 'L3', 'COC_READY'::student_status_enum, NULL, 1000, 0, ${admin.id}::uuid)
      `,
    ).rejects.toThrow();

    const validStudent = await studentRepo.create({
      studentId: 'SOL-2026-00099',
      firstName: 'Abebe',
      middleName: 'Kebede',
      lastName: 'Tadesse',
      gender: 'Male',
      phone: '+251911111111',
      program: 'P',
      machineryCategory: 'Excavator',
      licenseType: 'L3',
      totalFee: '10000.00',
      remainingBalance: '10000.00',
      createdBy: admin.id,
    });

    // 7. payments_paid_amount_positive
    await expect(
      prisma.$executeRaw`
        INSERT INTO payments (id, payment_id, student_id, payment_category, paid_amount, remaining_balance, payer_name, paid_account, payment_method, transaction_number, receipt_number, payment_date, recorded_by)
        VALUES (gen_random_uuid(), 'SOL-PAY-2026-900001', ${validStudent.id}::uuid, 'FIRST_ROUND'::payment_category_enum, 0, 10000, 'P', 'A', 'CASH'::payment_method_enum, 'TX-NEG-1', 'SOL-REC-2026-900001', CURRENT_DATE, ${admin.id}::uuid)
      `,
    ).rejects.toThrow();

    // 8. payments_remaining_non_negative
    await expect(
      prisma.$executeRaw`
        INSERT INTO payments (id, payment_id, student_id, payment_category, paid_amount, remaining_balance, payer_name, paid_account, payment_method, transaction_number, receipt_number, payment_date, recorded_by)
        VALUES (gen_random_uuid(), 'SOL-PAY-2026-900002', ${validStudent.id}::uuid, 'FIRST_ROUND'::payment_category_enum, 100, -1, 'P', 'A', 'CASH'::payment_method_enum, 'TX-NEG-2', 'SOL-REC-2026-900002', CURRENT_DATE, ${admin.id}::uuid)
      `,
    ).rejects.toThrow();

    // 9. payments_rejection_reason_required
    await expect(
      prisma.$executeRaw`
        INSERT INTO payments (id, payment_id, student_id, payment_category, paid_amount, remaining_balance, payer_name, paid_account, payment_method, transaction_number, receipt_number, payment_date, verification_status, rejection_reason, recorded_by, verified_by, verified_at)
        VALUES (gen_random_uuid(), 'SOL-PAY-2026-900003', ${validStudent.id}::uuid, 'FIRST_ROUND'::payment_category_enum, 100, 9900, 'P', 'A', 'CASH'::payment_method_enum, 'TX-REJ-1', 'SOL-REC-2026-900003', CURRENT_DATE, 'REJECTED'::verification_status_enum, '   ', ${admin.id}::uuid, ${admin.id}::uuid, now())
      `,
    ).rejects.toThrow();

    // 10. payments_decision_attribution
    await expect(
      prisma.$executeRaw`
        INSERT INTO payments (id, payment_id, student_id, payment_category, paid_amount, remaining_balance, payer_name, paid_account, payment_method, transaction_number, receipt_number, payment_date, verification_status, recorded_by, verified_by, verified_at)
        VALUES (gen_random_uuid(), 'SOL-PAY-2026-900004', ${validStudent.id}::uuid, 'FIRST_ROUND'::payment_category_enum, 100, 9900, 'P', 'A', 'CASH'::payment_method_enum, 'TX-VER-1', 'SOL-REC-2026-900004', CURRENT_DATE, 'VERIFIED'::verification_status_enum, ${admin.id}::uuid, NULL, NULL)
      `,
    ).rejects.toThrow();

    // 11 & 12. audit_logs_no_update and audit_logs_no_delete
    const log = await auditRepo.append({
      userId: admin.id,
      actorName: admin.fullName,
      actionType: 'TEST_AUDIT',
      entityAffected: 'USERS',
      entityId: admin.id,
    });

    await prisma.$executeRaw`UPDATE audit_logs SET action_type = 'TAMPERED' WHERE id = ${log.id}::uuid`;
    await prisma.$executeRaw`DELETE FROM audit_logs WHERE id = ${log.id}::uuid`;

    const afterTamper = await prisma.auditLog.findUnique({ where: { id: log.id } });
    expect(afterTamper).not.toBeNull();
    expect(afterTamper?.actionType).toBe('TEST_AUDIT');
  });
});

