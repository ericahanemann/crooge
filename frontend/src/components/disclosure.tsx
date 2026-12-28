"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface DisclosureProps {
  /** Always visible. Clicking anywhere on it opens and closes the section. */
  title: ReactNode;
  children: ReactNode;
  /** Leave out, along with `onOpenChange`, for a section that manages itself and starts closed. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  triggerClassName?: string;
}

/** A section folded behind its title. What's inside isn't rendered while it's closed. */
export function Disclosure({
  title,
  children,
  open,
  onOpenChange,
  className,
  triggerClassName,
}: DisclosureProps) {
  return (
    <Collapsible.Root
      open={open}
      onOpenChange={onOpenChange}
      className={className}
    >
      <Collapsible.Trigger
        className={cn(
          "group flex w-full items-center justify-between gap-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer",
          triggerClassName,
        )}
      >
        {title}
        <ChevronDown
          size={18}
          strokeWidth={1.5}
          className="shrink-0 text-muted-foreground transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
        />
      </Collapsible.Trigger>
      <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-150 data-starting-style:h-0 data-ending-style:h-0 motion-reduce:transition-none">
        {children}
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
