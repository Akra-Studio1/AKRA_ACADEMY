// Этап 1: регистрация → письмо → кабинет → заказ → «Я оплатил» → подтверждение владельцем → доступ. Плюс попытки обойти защиту.
import { createClient } from "@supabase/supabase-js";
import { browser, done, keys, login, mail, ok, SITE, snap, sql, totp } from "./lib.mjs";
const { b, open, mobile } = await browser(), stamp = Date.now(), S = `dana${stamp}@akra.test`, O = `owner${stamp}@akra.test`, PW = "Uchus-2026!", PW2 = "Novyi-Parol-7";
try {
  const p = await open(); await p.goto(SITE); await p.waitForSelector("text=16 990 ₸"); ok("Гость видит цены из базы", true); await p.shot("01-home");
  await p.goto(`${SITE}/courses/techlab`); ok("Обычные адреса страниц работают", await p.locator("h1", { hasText: "TechLab" }).isVisible()); await p.waitForSelector("text=Продажи откроются, когда будут готовы уроки"); ok("Пока уроков нет, купить нельзя", !(await p.locator("a:has-text('Записаться')").count())); await p.shot("02-course");
  await p.goto(`${SITE}/app`); await p.waitForURL("**/login?next=*"); ok("Гостя из кабинета отправляет на вход", true);

  await p.goto(`${SITE}/register`); await p.fill("[name=name]", "Дана"); await p.fill("[name=email]", S); await p.fill("[name=password]", PW); await p.click("button[type=submit]");
  ok("Без галочек согласия форма не отправляется", await p.locator("input[type=checkbox]").first().evaluate((x) => !x.validity.valid)); await p.shot("03-register");
  for (const c of await p.locator("input[type=checkbox]").all()) await c.check(); await p.click("button[type=submit]"); await p.waitForSelector(`text=${S}`); ok("После регистрации показан адрес письма", true); await p.shot("04-mail");
  const m = await mail(S); await p.goto(m.link); await p.waitForURL("**/app"); ok("Ссылка из письма подтверждает почту и открывает кабинет", true);
  await p.waitForSelector("h1:has-text('Дана')"); ok("Кабинет здоровается по имени", true); await p.shot("05-dashboard-empty");
  await p.goto(`${SITE}/admin`); await p.waitForSelector("text=404"); ok("Ученику админка не видна", true);

  // Владелец: роль выдаётся только в базе, затем обязателен второй фактор
  const c = createClient(keys.url, keys.anon, { auth: { persistSession: false } }); await c.auth.signUp({ email: O, password: PW, options: { data: { display_name: "Акрам" } } }); await fetch((await mail(O)).link, { redirect: "manual" });
  sql("delete from public.user_roles where role = 'owner'"); sql(`insert into public.user_roles select id, 'owner' from auth.users where email = '${O}'`);
  const a1 = await c.auth.signInWithPassword({ email: O, password: PW }); ok("Владелец без второго фактора данных не получает", (await c.rpc("owner_dashboard")).error?.message === "FORBIDDEN" && !a1.error);
  const w = await open(); await login(w, O, PW, "/admin"); const secret = await w.locator("span.font-mono.select-all").innerText(); ok("Показан QR-код для приложения", await w.locator("img[alt^='QR']").isVisible()); await w.shot("06-mfa");
  await w.fill("[name=code]", "000000"); await w.click("button[type=submit]"); await w.waitForSelector("text=Код не подошёл"); ok("Неверный код не пускает", true);
  await w.fill("[name=code]", totp(secret)); await w.click("button[type=submit]"); await w.waitForSelector("h1:has-text('Сводка')"); ok("С верным кодом админка открыта", true); await w.shot("07-admin");

  await w.click("a:has-text('Настройки')"); await w.fill("[name=phone]", "+7 700 000 00 00"); await w.fill("[name=name]", "Акрам А."); await w.locator("form:has([name=phone]) button[type=submit]").click(); await w.waitForSelector("text=Сохранено"); ok("Реквизиты Kaspi сохраняются в базе", sql("select value #>> '{}' from public.platform_settings where key = 'payments.kaspi_phone'") === "+7 700 000 00 00"); await w.shot("08-admin-settings");
  await w.click("a:has-text('Курсы')"); await w.locator("section:has(h2:has-text('TechLab')) button:has-text('Изменить')").click(); await w.locator("dialog [name=sales]").check(); await w.shot("09-admin-course", false); await w.locator("dialog button[type=submit]").click(); await w.waitForSelector("text=Продажи открыты"); ok("Продажи TechLab открыты из админки", true); await w.shot("10-admin-readiness");
  await w.click("a:has-text('Промокоды')"); await w.click("button:has-text('Новый код')"); await w.fill("[name=code]", "start15"); await w.fill("[name=percent]", "15"); await w.fill("[name=max]", "5"); await w.locator("dialog button[type=submit]").click(); await w.waitForSelector("text=START15"); ok("Промокод создан", true); await w.shot("11-admin-promo");

  // Покупка с телефона
  const f = await open(mobile); await login(f, S, PW, "/app/buy/techlab"); await f.waitForSelector("text=К оплате"); await f.fill("[aria-label=Промокод]", "нет-такого"); await f.click("button:has-text('Применить')"); await f.waitForSelector("text=Такого промокода нет"); ok("Неизвестный промокод отклонён", true);
  await f.fill("[aria-label=Промокод]", "start15"); await f.click("button:has-text('Применить')"); await f.waitForSelector("text=14 441 ₸"); ok("Скидка 15% посчитана сервером: 14 441 ₸", true); await f.shot("12-m-checkout");
  await f.click("button:has-text('Перейти к оплате')"); await f.waitForURL("**/app/payments"); await f.waitForSelector("text=+7 700 000 00 00"); ok("Ученик видит номер, сумму и код заказа", await f.locator("text=Код заказа").first().isVisible()); await f.shot("13-m-pay");
  await f.click("button:has-text('Я оплатил')"); await f.waitForSelector("text=Проверяем оплату"); ok("«Я оплатил» отправляет заявку, доступа ещё нет", sql(`select count(*) from public.course_access_entitlements e join auth.users u on u.id = e.user_id where u.email = '${S}'`) === "0"); await f.shot("14-m-wait");

  await w.click("a:has-text('Оплаты')"); await w.waitForSelector(`text=${S}`); ok("Заявка появилась у владельца", true); await w.shot("15-admin-orders");
  const hold = w.locator("button:has-text('Подтвердить оплату')").first(); await hold.click(); await w.waitForTimeout(1500); ok("Случайное нажатие оплату не подтверждает", sql("select count(*) from public.payments") === "0");
  const box = await hold.boundingBox(); await w.mouse.move(box.x + 30, box.y + 15); await w.mouse.down(); await w.waitForTimeout(1200); await w.mouse.up(); await w.waitForSelector("text=Оплата подтверждена, доступ открыт"); ok("Удержание кнопки подтверждает оплату", true);
  await f.waitForSelector("text=Доступ: Открыт", { timeout: 30000 }); ok("Экран ученика обновился сам, без перезагрузки", true); await f.shot("16-m-paid");
  await f.goto(`${SITE}/app/courses/techlab`); await f.waitForSelector("text=Урок готовится"); ok("Курс открыт, неготовые уроки честно помечены", true); await f.shot("17-m-course");
  await w.click("a:has-text('Сводка')"); await w.waitForSelector("text=Курсы по продажам"); ok("Выручка в сводке", await w.locator("text=14 441 ₸").first().isVisible()); await w.shot("18-admin-overview");
  await w.goto(`${SITE}/admin/students`); await w.waitForSelector(`text=${S}`); await w.shot("19-admin-students"); await w.click(`a:has-text('${S}')`); await w.waitForSelector("text=Выдать доступ"); await w.shot("20-admin-student");

  // Обход защиты: прямые запросы от имени ученика
  const s = createClient(keys.url, keys.anon, { auth: { persistSession: false } }); const { data: su } = await s.auth.signInWithPassword({ email: S, password: PW }), me = su.user.id;
  ok("Прямой запрос: чужие заказы и профили не видны", (await s.from("profiles").select("id")).data.length === 1 && (await s.from("orders").select("user_id")).data.every((x) => x.user_id === me));
  ok("Прямой запрос: AP себе не записать", !!(await s.from("ap_ledger").insert({ user_id: me, source: "task", source_id: me, amount: 100 })).error);
  ok("Прямой запрос: роль владельца себе не выдать", !!(await s.from("user_roles").insert({ user_id: me, role: "owner" })).error);
  ok("Прямой запрос: срок доступа не продлить", ((await s.from("course_access_entitlements").update({ ends_at: "2099-01-01" }).eq("user_id", me).select()).data ?? []).length === 0 && sql(`select max(ends_at) < now() + interval '4 months' from public.course_access_entitlements where user_id = '${me}'`) === "t");
  ok("Прямой запрос: цену не изменить", ((await s.from("courses").update({ price_kzt: 1 }).eq("slug", "techlab").select()).data ?? []).length === 0 && sql("select price_kzt::int from public.courses where slug = 'techlab'") === "16990");

  // Восстановление пароля
  const r = await open(); await r.goto(`${SITE}/reset`); await r.fill("[name=email]", S); await r.click("button[type=submit]"); await r.waitForSelector("text=письмо уже в пути"); await r.goto((await mail(S, 2)).link); await r.waitForURL("**/new-password*"); await r.fill("[name=password]", PW2); await r.click("button[type=submit]"); await r.waitForURL("**/app"); ok("Пароль меняется по ссылке из письма", true);
  ok("Старый пароль больше не подходит", !!(await createClient(keys.url, keys.anon, { auth: { persistSession: false } }).auth.signInWithPassword({ email: S, password: PW })).error);
  await r.goto(`${SITE}/app/settings`); await r.waitForSelector("text=Обезличить аккаунт"); await r.click("button:has-text('Қазақша') >> nth=0"); await r.waitForSelector("h1:has-text('Баптаулар')"); await r.waitForTimeout(500); ok("Язык интерфейса сохраняется в профиле", sql(`select interface_lang from public.profiles where id = '${me}'`) === "kk"); await r.shot("21-settings-kk");
  await r.goto(`${SITE}/app/history`); await r.waitForTimeout(600); await r.shot("22-history");
  for (const [n, x] of Object.entries({ ученик: p, владелец: w, телефон: f, сброс: r })) ok(`Нет ошибок на страницах: ${n}`, x.errors.length === 0, x.errors.slice(0, 3).join(" | "));
} catch (e) { await snap(); ok("Сценарий дошёл до конца", false, e.message.slice(0, 600)); } finally { await b.close(); done(); }
