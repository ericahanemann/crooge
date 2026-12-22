-- Both indexes duplicate the leading column of a unique index on the same
-- table, which Postgres already uses for lookups by that column alone
-- (`credit_card_bills_credit_card_id_cycle_month_key`,
-- `categories_user_id_kind_label_key`). Keeping them only cost an extra
-- index write on every insert/update.

-- DropIndex
DROP INDEX "credit_card_bills_credit_card_id_idx";

-- DropIndex
DROP INDEX "categories_user_id_idx";
