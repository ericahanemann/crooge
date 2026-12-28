"use client";

import { useTranslations } from "next-intl";
import type { TransactionErrorCode } from "./actions";

/** For `attempt`: the request itself didn't go through. */
export const FAILED_REQUEST = {
  ok: false as const,
  code: "unknown" as const,
  message: "",
};

/** The message for a failed create or update, shared by the expense dialogs. */
export function useTransactionError() {
  const t = useTranslations();

  return (code: TransactionErrorCode): string => {
    switch (code) {
      case "no_credit_card":
        return t("dialogs.expense.errorNoCard");
      case "credit_limit_exceeded":
        return t("dialogs.expense.errorCreditLimitExceeded");
      case "unknown":
        return t("dialogs.common.errorGeneric");
      default:
        return t(`sharedExpenses.errors.${code}`);
    }
  };
}
