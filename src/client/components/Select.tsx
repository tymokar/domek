import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <span className="select-field">
      <select className={cn("field-control", className)} {...props} />
      <ChevronDown className="select-chevron" aria-hidden="true" />
    </span>
  );
}
