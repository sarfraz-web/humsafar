"use client";

import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Accordion = AccordionPrimitive.Root;

export function AccordionItem({
  className,
  ...props
}: ComponentProps<typeof AccordionPrimitive.Item>) {
  return (
    <AccordionPrimitive.Item
      className={cn("border-b border-border", className)}
      {...props}
    />
  );
}

export function AccordionTrigger({
  children,
  ...props
}: ComponentProps<typeof AccordionPrimitive.Trigger>) {
  return (
    <AccordionPrimitive.Header>
      <AccordionPrimitive.Trigger
        {...props}
        className="flex w-full items-center justify-between gap-4 rounded-sm py-5 text-left font-semibold focus-visible:outline-2 focus-visible:outline-ring [&[data-state=open]>svg]:rotate-180"
      >
        {children}
        <ChevronDown
          className="size-4 shrink-0 text-primary-strong transition-transform"
          aria-hidden="true"
        />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

export function AccordionContent({
  children,
  ...props
}: ComponentProps<typeof AccordionPrimitive.Content>) {
  return (
    <AccordionPrimitive.Content
      {...props}
      className="overflow-hidden text-muted-foreground data-[state=closed]:animate-[accordion-up_160ms_ease-out] data-[state=open]:animate-[accordion-down_180ms_ease-out]"
    >
      <div className="pb-5 pr-7 leading-relaxed">{children}</div>
    </AccordionPrimitive.Content>
  );
}
