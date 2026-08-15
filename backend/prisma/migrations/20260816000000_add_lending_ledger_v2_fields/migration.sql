-- AlterTable: Add Lending Ledger V2 counterparty, audit, and lifecycle fields
ALTER TABLE "lend_requests" 
ADD COLUMN IF NOT EXISTS "counterparty_id" UUID,
ADD COLUMN IF NOT EXISTS "accepted_at" TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS "accepted_by_id" UUID,
ADD COLUMN IF NOT EXISTS "rejected_at" TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS "rejected_by_id" UUID,
ADD COLUMN IF NOT EXISTS "rejection_reason" TEXT,
ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMPTZ;

-- AlterTable: Add recorded_by_id actor field to lend_transactions
ALTER TABLE "lend_transactions" 
ADD COLUMN IF NOT EXISTS "recorded_by_id" UUID;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "lend_requests_counterparty_id_status_idx" ON "lend_requests"("counterparty_id", "status");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'lend_requests_counterparty_id_fkey'
    ) THEN
        ALTER TABLE "lend_requests" 
        ADD CONSTRAINT "lend_requests_counterparty_id_fkey" 
        FOREIGN KEY ("counterparty_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
