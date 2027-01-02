"use client";

import { type ReactNode, useId, useState } from "react";

/** A list that starts with its first rows. They all come rendered from the server. */
export function ExpandableList({
  children,
  rest,
  showAll,
  showLess,
}: {
  /** The rows that are always there. */
  children: ReactNode;
  rest: ReactNode[];
  showAll: string;
  showLess: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <ul id={id} className="-mt-1 divide-y divide-border font-sans text-sm">
        {children}
        {open && rest}
      </ul>
      {rest.length > 0 && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="self-center rounded-lg border border-border px-4 py-1.5 font-karantina text-xl tracking-wide text-muted-foreground uppercase transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
        >
          {open ? showLess : showAll}
        </button>
      )}
    </>
  );
}
