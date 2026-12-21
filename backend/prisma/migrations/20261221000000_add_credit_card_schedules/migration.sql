-- CreateTable
CREATE TABLE "credit_card_schedules" (
    "id" TEXT NOT NULL,
    "credit_card_id" TEXT NOT NULL,
    "effective_from" TEXT NOT NULL,
    "closing_day" INTEGER NOT NULL,
    "due_day" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_card_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_card_schedules_credit_card_id_effective_from_key" ON "credit_card_schedules"("credit_card_id", "effective_from");

-- AddForeignKey
ALTER TABLE "credit_card_schedules" ADD CONSTRAINT "credit_card_schedules_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "credit_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill from the dates already stored on each card's bills: one schedule
-- row per run of consecutive cycles sharing the same closing/due day, the
-- first run reaching back to the beginning of time ('0000-01'). Paid bills
-- kept their original dates through past edits, so this recovers whatever
-- schedule history still exists.
INSERT INTO "credit_card_schedules" ("id", "credit_card_id", "effective_from", "closing_day", "due_day")
SELECT
    gen_random_uuid()::text,
    "credit_card_id",
    CASE WHEN "rn" = 1 THEN '0000-01' ELSE "cycle_month" END,
    "closing_day",
    "due_day"
FROM (
    SELECT
        "credit_card_id",
        "cycle_month",
        EXTRACT(DAY FROM "closing_date")::int AS "closing_day",
        EXTRACT(DAY FROM "due_date")::int AS "due_day",
        LAG(EXTRACT(DAY FROM "closing_date")::int) OVER w AS "prev_closing_day",
        LAG(EXTRACT(DAY FROM "due_date")::int) OVER w AS "prev_due_day",
        ROW_NUMBER() OVER w AS "rn"
    FROM "credit_card_bills"
    WINDOW w AS (PARTITION BY "credit_card_id" ORDER BY "cycle_month")
) AS "runs"
WHERE "rn" = 1
   OR "closing_day" <> "prev_closing_day"
   OR "due_day" <> "prev_due_day";

-- Cards with no bills get their current days from the beginning of time;
-- cards whose latest bill predates an edit (every bill already paid, so the
-- edit refreshed none of them) get their current days from the cycle after
-- that latest bill.
INSERT INTO "credit_card_schedules" ("id", "credit_card_id", "effective_from", "closing_day", "due_day")
SELECT
    gen_random_uuid()::text,
    c."id",
    COALESCE(
        to_char(to_date("bills"."last_cycle_month", 'YYYY-MM') + INTERVAL '1 month', 'YYYY-MM'),
        '0000-01'
    ),
    c."closing_day",
    c."due_day"
FROM "credit_cards" c
LEFT JOIN LATERAL (
    SELECT s."closing_day", s."due_day"
    FROM "credit_card_schedules" s
    WHERE s."credit_card_id" = c."id"
    ORDER BY s."effective_from" DESC
    LIMIT 1
) AS "latest" ON true
LEFT JOIN LATERAL (
    SELECT MAX(b."cycle_month") AS "last_cycle_month"
    FROM "credit_card_bills" b
    WHERE b."credit_card_id" = c."id"
) AS "bills" ON true
WHERE "latest"."closing_day" IS NULL
   OR "latest"."closing_day" <> c."closing_day"
   OR "latest"."due_day" <> c."due_day";
