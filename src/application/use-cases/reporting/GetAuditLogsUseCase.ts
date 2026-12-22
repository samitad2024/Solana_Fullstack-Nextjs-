import 'server-only';
import type { AuditLog, User } from '@/domain/entities';
import { assertPermission } from '@/domain/policies/AccessPolicy';
import type {
  AuditLogFilterQuery,
  IAuditLogRepository,
  PaginatedResult,
} from '@/domain/ports';

export class GetAuditLogsUseCase {
  constructor(private readonly auditLogRepo: IAuditLogRepository) {}

  public async execute(
    actor: User,
    query: AuditLogFilterQuery = {},
  ): Promise<PaginatedResult<AuditLog>> {
    assertPermission(
      actor,
      'VIEW_AUDIT_LOGS',
      'Access Denied: Only Super Administrator is authorized to inspect system audit logs.',
    );
    return this.auditLogRepo.findManyPaginated(query);
  }
}

