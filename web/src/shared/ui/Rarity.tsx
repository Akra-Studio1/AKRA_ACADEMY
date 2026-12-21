// Бейдж редкости: у каждой редкости своё название и знак, не только цвет (A11Y).
import { Circle, Diamond, Hexagon, Sparkles, Triangle } from "lucide-react";
import { cn } from "@/lib/cn";
export type Rarity = "SPAWN" | "UNCOMMON" | "EPIC" | "ASCENDED" | "MYTHIC";
const R: Record<Rarity, { icon: typeof Circle; cls: string }> = {
  SPAWN: { icon: Circle, cls: "text-ink-muted border-line" },
  UNCOMMON: { icon: Triangle, cls: "text-sage-800 border-sage/50" },
  EPIC: { icon: Diamond, cls: "text-info-700 border-info-700/40" },
  ASCENDED: { icon: Hexagon, cls: "text-lavender-700 border-lavender/50" },
  MYTHIC: { icon: Sparkles, cls: "text-warning-700 border-warning-700/40 bg-warning-700/5" },
};
export function RarityBadge({ rarity, className }: { rarity: Rarity; className?: string }) {
  const { icon: I, cls } = R[rarity];
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide", cls, className)}><I className="size-3" aria-hidden />{rarity}</span>;
}
