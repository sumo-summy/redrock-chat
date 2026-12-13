import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn("ai-textarea block w-full resize-none bg-transparent text-base", className)} {...props} />;
}
