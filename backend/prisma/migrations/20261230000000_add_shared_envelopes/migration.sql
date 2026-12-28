-- AlterTable
ALTER TABLE "envelopes" ADD COLUMN     "joined_at" TIMESTAMP(3),
ADD COLUMN     "shared_envelope_id" TEXT;

-- CreateTable
CREATE TABLE "shared_envelopes" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal_amount" DECIMAL(12,2),
    "goal_date" DATE,
    "manager_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shared_envelopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "envelope_invites" (
    "id" TEXT NOT NULL,
    "shared_envelope_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "invited_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "envelope_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "envelope_departures" (
    "id" TEXT NOT NULL,
    "shared_envelope_id" TEXT NOT NULL,
    "user_id" TEXT,
    "date" DATE NOT NULL,

    CONSTRAINT "envelope_departures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "envelope_invites_user_id_idx" ON "envelope_invites"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "envelope_invites_shared_envelope_id_user_id_key" ON "envelope_invites"("shared_envelope_id", "user_id");

-- CreateIndex
CREATE INDEX "envelope_departures_shared_envelope_id_idx" ON "envelope_departures"("shared_envelope_id");

-- CreateIndex
CREATE UNIQUE INDEX "envelopes_shared_envelope_id_user_id_key" ON "envelopes"("shared_envelope_id", "user_id");

-- AddForeignKey
ALTER TABLE "envelopes" ADD CONSTRAINT "envelopes_shared_envelope_id_fkey" FOREIGN KEY ("shared_envelope_id") REFERENCES "shared_envelopes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_envelopes" ADD CONSTRAINT "shared_envelopes_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envelope_invites" ADD CONSTRAINT "envelope_invites_shared_envelope_id_fkey" FOREIGN KEY ("shared_envelope_id") REFERENCES "shared_envelopes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envelope_invites" ADD CONSTRAINT "envelope_invites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envelope_invites" ADD CONSTRAINT "envelope_invites_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envelope_departures" ADD CONSTRAINT "envelope_departures_shared_envelope_id_fkey" FOREIGN KEY ("shared_envelope_id") REFERENCES "shared_envelopes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envelope_departures" ADD CONSTRAINT "envelope_departures_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

