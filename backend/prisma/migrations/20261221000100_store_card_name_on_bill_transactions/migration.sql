-- A materialized bill transaction's description is now just the card's name;
-- the frontend wraps it in a translated "<card> bill" label instead of the
-- backend baking English into the stored text.
UPDATE "transactions"
SET "description" = regexp_replace("description", ' bill$', '')
WHERE "credit_card_bill_id" IS NOT NULL;
