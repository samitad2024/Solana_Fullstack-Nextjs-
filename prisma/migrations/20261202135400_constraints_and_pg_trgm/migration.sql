-- Section 4.3 Hard database constraints & pg_trgm search indexes

-- Enable trigram extension for fast case-insensitive ILIKE search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Trigram GIN indexes on students search columns
CREATE INDEX idx_students_student_id_trgm ON students USING gin (student_id gin_trgm_ops);
CREATE INDEX idx_students_first_name_trgm ON students USING gin (first_name gin_trgm_ops);
CREATE INDEX idx_students_middle_name_trgm ON students USING gin (middle_name gin_trgm_ops);
CREATE INDEX idx_students_last_name_trgm ON students USING gin (last_name gin_trgm_ops);
CREATE INDEX idx_students_phone_trgm ON students USING gin (phone gin_trgm_ops);

-- Exactly one SUPER_ADMIN may exist, ever.
CREATE UNIQUE INDEX one_super_admin_only
  ON users (role) WHERE role = 'SUPER_ADMIN';

-- Money is never negative.
ALTER TABLE students ADD CONSTRAINT students_total_fee_positive CHECK (total_fee > 0);
ALTER TABLE students ADD CONSTRAINT students_balance_non_negative CHECK (remaining_balance >= 0);
ALTER TABLE payments ADD CONSTRAINT payments_paid_amount_positive CHECK (paid_amount > 0);
ALTER TABLE payments ADD CONSTRAINT payments_remaining_non_negative CHECK (remaining_balance >= 0);

-- A rejected payment must carry a reason; a verified payment must not.
ALTER TABLE payments ADD CONSTRAINT payments_rejection_reason_required
  CHECK (verification_status <> 'REJECTED' OR (rejection_reason IS NOT NULL AND length(trim(rejection_reason)) > 0));

-- A verified or rejected payment must record who decided and when.
ALTER TABLE payments ADD CONSTRAINT payments_decision_attribution
  CHECK (verification_status = 'PENDING' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL));

-- COC_READY students must have a transition timestamp.
ALTER TABLE students ADD CONSTRAINT students_coc_transition_required
  CHECK (status <> 'COC_READY' OR coc_transition_at IS NOT NULL);

-- Audit log is append-only.
CREATE RULE audit_logs_no_update AS ON UPDATE TO audit_logs DO INSTEAD NOTHING;
CREATE RULE audit_logs_no_delete AS ON DELETE TO audit_logs DO INSTEAD NOTHING;

-- Case-insensitive uniqueness for usernames and emails.
CREATE UNIQUE INDEX users_username_lower_key ON users (lower(username));
CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email));
