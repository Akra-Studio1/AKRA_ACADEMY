// Бейдж редкости: у каждой редкости своё название и знак, не только цвет (A11Y).
import { Circle, Diamond, Hexagon, Sparkles, Triangle } from "lucide-react";
import { cn } from "@/lib/cn";
export type Rarity = "SPAWN" | "UNCOMMON" | "EPIC" | "ASCENDED" | "MYTHIC";
const R: Record<Rarity, { icon: typeof Circle; cls: string }> = {
  SPAWN: { icon: Circle, cls: "text-[#56625A]" },
  UNCOMMON: { icon: Triangle, cls: "text-[#8A5426]" },
  EPIC: { icon: Diamond, cls: "text-[#2A5F9E]" },
  ASCENDED: { icon: Hexagon, cls: "text-[#6B3FA0]" },
  MYTHIC: { icon: Sparkles, cls: "text-[#8A5C0E]" },
};
export function RarityBadge({ rarity, className }: { rarity: Rarity; className?: string }) {
  const { icon: I, cls } = R[rarity];
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-current/25 bg-white px-2.5 py-0.5 text-xs font-semibold tracking-wide", cls, className)}><I className="size-3" aria-hidden />{rarity}</span>;
}
