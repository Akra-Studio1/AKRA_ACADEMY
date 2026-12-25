-- СОБРАНО АВТОМАТИЧЕСКИ: supabase/seed/build_seed.py
insert into public.platform_settings(key, value, is_public) values
  ('content.required_langs', '["ru", "kk", "en"]', false),
  ('discounts.max_total_percent', '40', false),
  ('discounts.streak_days', '50', false),
  ('discounts.streak_percent', '10', false),
  ('discounts.achievements_percent', '10', false),
  ('discounts.promo_stacks', 'false', false),
  ('holiday.mode', '"auto"', true),
  ('holiday.founder_visibility', '"all"', true)
on conflict (key) do nothing;
