import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

type ButtonProps = ComponentProps<"button"> & {
  size?: "default" | "sm" | "icon";
  variant?: "primary" | "secondary" | "ghost" | "destructive";
};

export function Button({
  variant = "primary",
  size = "default",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "button",
        `button-${variant}`,
        `button-size-${size}`,
        className,
      )}
      {...props}
    />
  );
}
