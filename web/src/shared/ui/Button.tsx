import { cva, type VariantProps } from "class-variance-authority";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/cn";

// Кнопки по №08 §7: Primary — sage-700 + белый (4.51:1), Secondary — рамка border-input, Ghost — для навигации.
export const button = cva(
  "inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors duration-[var(--duration-fast)] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
  {
    variants: {
      variant: {
        primary: "bg-sage-700 text-white hover:bg-sage-800",
        secondary: "border border-border-input text-ink bg-transparent hover:bg-charcoal/5",
        ghost: "text-ink hover:bg-charcoal/5",
        dark: "bg-charcoal text-ivory hover:bg-charcoal/90",
      },
      size: { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5 text-[15px]", lg: "h-13 px-7 text-base" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);
type Props = HTMLMotionProps<"button"> & VariantProps<typeof button>;
export function Button({ className, variant, size, ...p }: Props) {
  return <motion.button whileTap={{ scale: 0.98 }} transition={{ duration: 0.15 }} className={cn(button({ variant, size }), className)} {...p} />;
}
