-- Restore missing financial tables

CREATE TABLE "accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "type" VARCHAR(32) NOT NULL,
    "balance" DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "account_number" VARCHAR(64),
    "institution" VARCHAR(128),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "accounts_user_id_type_idx"
ON "accounts"("user_id","type");

ALTER TABLE "accounts"
ADD CONSTRAINT "accounts_user_id_fkey"
FOREIGN KEY ("user_id")
REFERENCES "users"("id")
ON DELETE CASCADE;


CREATE TABLE "investments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "symbol" VARCHAR(32),
    "type" VARCHAR(32) NOT NULL,
    "quantity" DECIMAL(15,4) NOT NULL,
    "buy_price" DECIMAL(15,2) NOT NULL,
    "current_price" DECIMAL(15,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "investments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "investments_user_id_type_idx"
ON "investments"("user_id","type");

ALTER TABLE "investments"
ADD CONSTRAINT "investments_user_id_fkey"
FOREIGN KEY ("user_id")
REFERENCES "users"("id")
ON DELETE CASCADE;


CREATE TABLE "budgets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "period" VARCHAR(32) NOT NULL DEFAULT 'monthly',
    "start_date" TIMESTAMPTZ NOT NULL,
    "end_date" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);


CREATE TABLE "goals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "title" VARCHAR(128) NOT NULL,
    "target_amount" DECIMAL(15,2) NOT NULL,
    "current_amount" DECIMAL(15,2) DEFAULT 0,
    "currency" VARCHAR(3) DEFAULT 'USD',
    "target_date" TIMESTAMPTZ,
    "category" VARCHAR(64) DEFAULT 'General',
    "status" VARCHAR(32) DEFAULT 'in_progress',
    "created_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "goals_pkey" PRIMARY KEY ("id")
);


ALTER TABLE transactions
ADD COLUMN IF NOT EXISTS account_id UUID;


CREATE INDEX IF NOT EXISTS
"transactions_account_id_idx"
ON transactions(account_id);


ALTER TABLE transactions
ADD CONSTRAINT "transactions_account_id_fkey"
FOREIGN KEY(account_id)
REFERENCES accounts(id)
ON DELETE SET NULL;
