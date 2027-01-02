-- AlterTable
ALTER TABLE "users" ADD COLUMN     "emergency_envelope_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "users_emergency_envelope_id_key" ON "users"("emergency_envelope_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_emergency_envelope_id_fkey" FOREIGN KEY ("emergency_envelope_id") REFERENCES "envelopes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
