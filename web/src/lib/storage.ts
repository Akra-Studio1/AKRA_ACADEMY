// Лёгкие настройки посетителя в браузере. Хранилище может быть недоступно — тогда просто работаем без него.
export const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* приватный режим */ } },
};
