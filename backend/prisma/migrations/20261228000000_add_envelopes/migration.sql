-- CreateEnum
CREATE TYPE "EnvelopeEntryKind" AS ENUM ('STARTING', 'DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT');

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "envelope_entry_id" TEXT;

-- CreateTable
CREATE TABLE "envelopes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal_amount" DECIMAL(12,2),
    "goal_date" DATE,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "envelopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "envelope_entries" (
    "id" TEXT NOT NULL,
    "envelope_id" TEXT NOT NULL,
    "kind" "EnvelopeEntryKind" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "envelope_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "envelopes_user_id_idx" ON "envelopes"("user_id");

-- CreateIndex
CREATE INDEX "envelope_entries_envelope_id_date_idx" ON "envelope_entries"("envelope_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_envelope_entry_id_key" ON "transactions"("envelope_entry_id");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_envelope_entry_id_fkey" FOREIGN KEY ("envelope_entry_id") REFERENCES "envelope_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envelopes" ADD CONSTRAINT "envelopes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envelope_entries" ADD CONSTRAINT "envelope_entries_envelope_id_fkey" FOREIGN KEY ("envelope_id") REFERENCES "envelopes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

