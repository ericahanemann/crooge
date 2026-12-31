const errorId = (fieldId: string) => `${fieldId}-error`;

/**
 * What a control needs while its field has an error: the red border and ring
 * (the `aria-invalid:` styles of `Input` and `SelectTrigger`), and a screen
 * reader saying it's invalid and why. Spread it on the control, next to the
 * `FieldError` of the same field.
 */
export function fieldErrorProps(
  fieldId: string,
  error: string | null | undefined,
) {
  return error
    ? { "aria-invalid": true, "aria-describedby": errorId(fieldId) }
    : {};
}

/** The message under a control that has an error. Nothing without one. */
export function FieldError({
  fieldId,
  error,
}: {
  /** The control's own id. */
  fieldId: string;
  error: string | null | undefined;
}) {
  if (!error) return null;
  return (
    <p id={errorId(fieldId)} className="text-xs text-destructive">
      {error}
    </p>
  );
}
