-- Add missing indexes on payments foreign keys and hot filter/sort columns
CREATE INDEX IF NOT EXISTS "idx_payments_student_id" ON "payments"("student_id");
CREATE INDEX IF NOT EXISTS "idx_payments_payment_date" ON "payments"("payment_date");
CREATE INDEX IF NOT EXISTS "idx_payments_created_at" ON "payments"("created_at");
CREATE INDEX IF NOT EXISTS "idx_payments_recorded_by" ON "payments"("recorded_by");
