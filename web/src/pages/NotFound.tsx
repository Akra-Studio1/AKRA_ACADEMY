import { Link } from "react-router";
import { useI18n } from "@/i18n/I18n";
import { button } from "@/shared/ui/Button";
export function NotFound() {
  const { t } = useI18n();
  return <section className="mx-auto max-w-xl px-5 py-28 text-center"><p className="text-6xl font-semibold text-sage">404</p><h1 className="mt-4 text-2xl font-semibold text-ink">{t.nf_title}</h1><Link to="/" className={button({ className: "mt-8" })}>{t.nf_back}</Link></section>;
}
