import { RuleError } from "../../http/rule-error.ts";

/** A rule about shares was broken. */
export class ShareError extends RuleError {}

/** Also the answer when the share exists but the action belongs to the other person. */
export const shareNotFound = () =>
  new ShareError(404, "shared expense not found");

export const notFriends = () =>
  new ShareError(
    409,
    "expenses can only be shared with accepted friends",
    "not_friends",
  );

export const currencyMismatch = () =>
  new ShareError(
    409,
    "both people have to use the same currency",
    "currency_mismatch",
  );

export const sharesExceedAmount = () =>
  new ShareError(
    422,
    "shares add up to more than the expense",
    "shares_exceed_amount",
  );

export const shareNotOpen = () =>
  new ShareError(
    409,
    "this share was already paid or declined",
    "share_not_open",
  );

export const shareNotPaid = () =>
  new ShareError(409, "this share isn't paid", "share_not_paid");

export const shareAmountChanged = () =>
  new ShareError(
    409,
    "the amount of this share has changed",
    "share_amount_changed",
  );

export const sharingNotSupported = () =>
  new ShareError(
    409,
    "only one-time and installment expenses can be shared",
    "sharing_not_supported",
  );

export const expenseAlreadyAdded = () =>
  new ShareError(
    409,
    "the expense for this share was already added",
    "expense_already_added",
  );

export const categoryNotFound = () =>
  new ShareError(404, "category not found", "category_not_found");
