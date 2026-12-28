"use client";

import { ChevronDown } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { cn } from "@/lib/utils";

/** A list that starts folded behind its title, for shares that need nothing from the user right now. */
export function CollapsibleGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <div className="border-t border-border pt-2 mt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between py-1 font-karantina text-2xl tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
      >
        {title}
        <ChevronDown
          size={18}
          strokeWidth={1.5}
          className={cn("transition-transform", open && "rotate-180")}
        />
      </button>
      <div id={id} hidden={!open}>
        {children}
      </div>
    </div>
  );
}
