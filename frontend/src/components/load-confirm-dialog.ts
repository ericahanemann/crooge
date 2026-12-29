/** `ConfirmDialog`, for `useLazyDialog`. */
export const loadConfirmDialog = () =>
  import("./confirm-dialog").then((module) => module.ConfirmDialog);
