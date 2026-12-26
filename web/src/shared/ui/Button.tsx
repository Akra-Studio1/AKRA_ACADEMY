import { cva, type VariantProps } from "class-variance-authority";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/cn";

// Кнопки по №08 §7: Primary — sage-700 + белый (4.51:1), Secondary — рамка border-input, Ghost — для навигации.
export const button = cva(
  "inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors duration-[var(--duration-fast)] disabled:opacity-50 active:translate-y-px disabled:pointer-events-none whitespace-nowrap",
  {
    variants: {
      variant: {
        primary: "[background:var(--btn)] text-[var(--btn-ink)] shadow-[inset_0_1px_0_rgb(255_255_255/.22),0_10px_20px_-12px_rgb(var(--glow)/1)] hover:[background:var(--btn-hover)]",
        secondary: "border border-border-input text-ink bg-surface/50 hover:bg-surface",
        ghost: "text-ink hover:bg-ink/5",
        onScene: "border border-white/45 bg-white/10 text-white hover:bg-white/20",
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
