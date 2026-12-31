import type { ReactNode } from "react";
import { FieldError } from "@/components/field-error";

/** The label, control and error of one field in this feature's dialogs. The control takes `fieldErrorProps` itself. */
export function FormField({
  id,
  label,
  error,
  children,
}: {
  /** The control's own id. */
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="font-sans text-sm text-muted-foreground uppercase"
      >
        {label}
      </label>
      {children}
      <FieldError fieldId={id} error={error} />
    </div>
  );
}
