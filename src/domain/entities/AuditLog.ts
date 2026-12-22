// Domain Entity: AuditLog & SystemStats
// Pure domain model — zero framework or infrastructure dependencies.

export interface AuditLog {
  id: string;
  userId: string | null;
  actorName: string | null;
  actionType: string;
  entityAffected: string;
  entityId: string;
  payload: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface SystemStats {
  totalStudents: number;
  activeStudents: number;
  cocReadyStudents: number;
  pendingApprovalsCount: number;
  pendingApprovalsAmount: string;
  totalVerifiedCollected: string;
  totalOutstandingBalance: string;
}

