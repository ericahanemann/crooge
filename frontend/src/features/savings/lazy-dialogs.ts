/**
 * The dialogs of the savings page, for `useLazyDialog`. Nothing on the page
 * should import them directly: both of its views share their JavaScript, so
 * one static import is enough to make every visit download the dialog.
 */

export const loadEnvelopeForm = () =>
  import("./envelope-form-dialog").then((module) => module.EnvelopeFormDialog);

export const loadMoneyDialog = () =>
  import("./money-dialog").then((module) => module.MoneyDialog);

export const loadInviteDialog = () =>
  import("./invite-dialog").then((module) => module.InviteDialog);
