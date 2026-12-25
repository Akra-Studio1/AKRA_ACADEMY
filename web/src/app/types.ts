// Формы ответов серверных функций (миграции 9–12).
export type AccessState = "active" | "expired" | "pending_payment" | "cancelled" | "refunded" | "revoked";
export type LessonRef = { id: string; n: string; title: string; course: string; ready?: boolean };
export type CourseSummary = { uid: string; id: string; name: string; price: number; sales_open: boolean; months: number; state: AccessState | null; open: boolean; starts_at: string | null; ends_at: string | null; renewed_until: string | null; total: number; ready: number; done: number; percent: number; ap: number; next: LessonRef | null };
export type RarityId = "spawn" | "uncommon" | "epic" | "ascended" | "mythic";
export type Dashboard = { name: string | null; today: string; ap: number; ap_today: number; streak: number; best_streak: number; streak_goal: number; week: { d: string; on: boolean }[]; courses: CourseSummary[];
  last_lesson: (LessonRef & { at: string; position: number; watched: number; duration: number }) | null; achievements: { count: number; total: number; last: { id: string; rarity: RarityId; icon: string; at: string; name: string }[] }; discounts: { kind: "streak_50" | "all_achievements"; percent: number; earned_at: string; used: boolean }[] };
export type LessonRow = { id: string; n: string; title: string; ready: boolean; minutes: number | null; done: boolean; watched: number; ap: number };
export type ProjectStatus = "draft" | "submitted" | "changes_requested" | "accepted" | "archived";
export type CourseDetail = CourseSummary & { goal: string; modules: { n: number; section: string; section_no: number; title: string; goal: string; lessons: LessonRow[] }[]; project: { id: string; status: ProjectStatus; content_ref: string | null; description: string | null; feedback: string | null; submitted_at: string | null } | null; certificate: { number: string; code: string; issued_at: string } | null };
export type OrderStatus = "pending_payment" | "awaiting_confirmation" | "confirmed" | "rejected" | "cancelled";
export type Order = { id: string; code: string; course: string; name: string; at: string; base: number; percent: number; promo: number | null; final: number; status: OrderStatus; reason: string | null; access: { state: AccessState; starts_at: string; ends_at: string } | null; refund: { percent: number; amount: number; at: string } | null };
export type Orders = { pay: { phone?: string; name?: string; note?: string } | null; orders: Order[] };
export type Quote = { course_id: string; base: number; percent: number; final: number; cap: number; earned: number; earned_used: boolean; promo: number; promo_used: boolean; promo_error: string | null; months: number; sales_open: boolean };
export type HistoryData = { days: Record<string, number>; events: { at: string; source: "task" | "achievement" | "manual"; amount: number; note: string | null; kind: "video" | "interactive" | "practice" | "recap" | null; lesson: LessonRef | null; name: string | null }[] };
