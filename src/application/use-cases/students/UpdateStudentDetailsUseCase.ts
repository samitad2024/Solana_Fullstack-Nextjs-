import 'server-only';
import type { Student, StudentUpdatePayload, User } from '@/domain/entities';
import { enrichStudentWithLedger, getStudentFullName } from '@/domain/entities';
import { NotFoundError, ValidationError } from '@/domain/errors/DomainError';
import { assertPermission } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager, UpdateStudentInput } from '@/domain/ports';
import type { RequestAuditMeta } from '../shared/auditContext';

export class UpdateStudentDetailsUseCase {
  constructor(private readonly txManager: ITransactionManager) { }

  public async execute(
    studentId: string,
    updates: StudentUpdatePayload,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<Student> {
    assertPermission(actor, 'EDIT_STUDENT_INFO');

    return this.txManager.runInTransaction(async (ctx) => {
      const student = await ctx.studentRepo.findByIdOrCode(studentId);
      if (!student) {
        throw new NotFoundError(`Student ${studentId} not found.`);
      }

      const patch: UpdateStudentInput = {};
      const changes: Record<string, { before: unknown; after: unknown }> = {};

      let nextFirstName = student.firstName;
      let nextMiddleName = student.middleName;
      let nextLastName = student.lastName;
      let nameChanged = false;

      if (updates.firstName !== undefined) {
        const trimmed = updates.firstName.trim();
        if (!trimmed || trimmed.length < 2) {
          throw new ValidationError('Validation Error: First name must be at least 2 characters.');
        }
        if (trimmed !== student.firstName) {
          patch.firstName = trimmed;
          changes['firstName'] = { before: student.firstName, after: trimmed };
          nextFirstName = trimmed;
          nameChanged = true;
        }
      }

      if (updates.middleName !== undefined) {
        const trimmed = updates.middleName.trim();
        if (!trimmed || trimmed.length < 2) {
          throw new ValidationError('Validation Error: Middle name must be at least 2 characters.');
        }
        if (trimmed !== student.middleName) {
          patch.middleName = trimmed;
          changes['middleName'] = { before: student.middleName, after: trimmed };
          nextMiddleName = trimmed;
          nameChanged = true;
        }
      }

      if (updates.lastName !== undefined) {
        const trimmed = updates.lastName.trim();
        if (!trimmed || trimmed.length < 2) {
          throw new ValidationError('Validation Error: Last name must be at least 2 characters.');
        }
        if (trimmed !== student.lastName) {
          patch.lastName = trimmed;
          changes['lastName'] = { before: student.lastName, after: trimmed };
          nextLastName = trimmed;
          nameChanged = true;
        }
      }

      if (nameChanged && ctx.paymentRepo.updateStudentNameByStudentId) {
        await ctx.paymentRepo.updateStudentNameByStudentId(
          student.id,
          getStudentFullName({
            firstName: nextFirstName,
            middleName: nextMiddleName,
            lastName: nextLastName,
          }),
        );
      }

      if (updates.gender !== undefined) {
        const trimmed = updates.gender.trim();
        if (!trimmed || trimmed.length > 10) {
          throw new ValidationError('Validation Error: Gender is required.');
        }
        if (trimmed !== student.gender) {
          patch.gender = trimmed;
          changes['gender'] = { before: student.gender, after: trimmed };
        }
      }

      if (updates.phone !== undefined) {
        const trimmed = updates.phone.trim();
        if (!trimmed || trimmed.length < 9) {
          throw new ValidationError(
            'Validation Error: Primary phone number must be at least 9 characters.',
          );
        }
        if (trimmed !== student.phone) {
          patch.phone = trimmed;
          changes['phone'] = { before: student.phone, after: trimmed };
        }
      }

      if (updates.alternativePhone !== undefined) {
        const nextVal = updates.alternativePhone?.trim() || null;
        if (nextVal !== student.alternativePhone) {
          patch.alternativePhone = nextVal;
          changes['alternativePhone'] = { before: student.alternativePhone, after: nextVal };
        }
      }

      if (updates.emergencyContact !== undefined) {
        const nextVal = updates.emergencyContact?.trim() || null;
        if (nextVal !== student.emergencyContact) {
          patch.emergencyContact = nextVal;
          changes['emergencyContact'] = { before: student.emergencyContact, after: nextVal };
        }
      }

      if (updates.emergencyPhone !== undefined) {
        const nextVal = updates.emergencyPhone?.trim() || null;
        if (nextVal !== student.emergencyPhone) {
          patch.emergencyPhone = nextVal;
          changes['emergencyPhone'] = { before: student.emergencyPhone, after: nextVal };
        }
      }

      if (updates.program !== undefined && updates.program.trim()) {
        const trimmed = updates.program.trim();
        if (trimmed !== student.program) {
          patch.program = trimmed;
          changes['program'] = { before: student.program, after: trimmed };
        }
      }

      if (updates.machineryCategory !== undefined && updates.machineryCategory.trim()) {
        const trimmed = updates.machineryCategory.trim();
        if (trimmed !== student.machineryCategory) {
          patch.machineryCategory = trimmed;
          changes['machineryCategory'] = { before: student.machineryCategory, after: trimmed };
          await ctx.paymentRepo.updateMachineryCategoryByStudentId(student.id, trimmed);
        }
      }

      if (updates.licenseType !== undefined && updates.licenseType.trim()) {
        const trimmed = updates.licenseType.trim();
        if (trimmed !== student.licenseType) {
          patch.licenseType = trimmed;
          changes['licenseType'] = { before: student.licenseType, after: trimmed };
        }
      }

      const updatedStudent = await ctx.studentRepo.update(student.id, patch);

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'UPDATE_STUDENT',
        entityAffected: 'STUDENTS',
        entityId: updatedStudent.studentId,
        payload: {
          updatedFields: updates,
          changes,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      const studentPayments = await ctx.paymentRepo.findByStudentId(updatedStudent.id);
      return enrichStudentWithLedger(updatedStudent, studentPayments);
    });
  }
}

