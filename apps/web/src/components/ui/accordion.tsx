"use client";

import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { Plus } from "lucide-react";

export function Faq({ items }: { items: readonly { q: string; a: string }[] }) {
  return (
    <AccordionPrimitive.Root type="single" collapsible className="divide-y divide-line border-y border-line">
      {items.map((item, i) => (
        <AccordionPrimitive.Item key={item.q} value={`item-${i}`}>
          <AccordionPrimitive.Header asChild>
            <h3>
              <AccordionPrimitive.Trigger className="group flex w-full items-center justify-between gap-6 py-5 text-left text-base font-medium text-fg transition-colors hover:text-accent">
                {item.q}
                <Plus
                  aria-hidden
                  className="size-5 shrink-0 text-muted transition-transform duration-200 group-data-[state=open]:rotate-45"
                />
              </AccordionPrimitive.Trigger>
            </h3>
          </AccordionPrimitive.Header>
          <AccordionPrimitive.Content className="overflow-hidden data-[state=closed]:hidden">
            <p className="max-w-3xl pb-5 leading-relaxed text-muted">{item.a}</p>
          </AccordionPrimitive.Content>
        </AccordionPrimitive.Item>
      ))}
    </AccordionPrimitive.Root>
  );
}
