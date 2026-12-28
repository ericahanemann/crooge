-- CreateEnum
CREATE TYPE "SharedExpenseStatus" AS ENUM ('PENDING', 'DECLINED', 'PAID');

-- CreateEnum
CREATE TYPE "SharedExpenseSettler" AS ENUM ('OWNER', 'FRIEND');

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "settled_share_id" TEXT;

-- CreateTable
CREATE TABLE "shared_expenses" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "friend_id" TEXT NOT NULL,
    "transaction_id" TEXT,
    "series_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "status" "SharedExpenseStatus" NOT NULL DEFAULT 'PENDING',
    "settled_by" "SharedExpenseSettler",
    "expense_prompt_open" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shared_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shared_expenses_owner_id_status_date_idx" ON "shared_expenses"("owner_id", "status", "date");

-- CreateIndex
CREATE INDEX "shared_expenses_friend_id_status_date_idx" ON "shared_expenses"("friend_id", "status", "date");

-- CreateIndex
CREATE INDEX "shared_expenses_series_id_idx" ON "shared_expenses"("series_id");

-- CreateIndex
CREATE UNIQUE INDEX "shared_expenses_transaction_id_friend_id_key" ON "shared_expenses"("transaction_id", "friend_id");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_settled_share_id_type_key" ON "transactions"("settled_share_id", "type");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_settled_share_id_fkey" FOREIGN KEY ("settled_share_id") REFERENCES "shared_expenses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_expenses" ADD CONSTRAINT "shared_expenses_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_expenses" ADD CONSTRAINT "shared_expenses_friend_id_fkey" FOREIGN KEY ("friend_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_expenses" ADD CONSTRAINT "shared_expenses_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

