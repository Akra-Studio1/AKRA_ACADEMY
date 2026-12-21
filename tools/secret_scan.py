#!/usr/bin/env python3
"""Поиск секретов в файлах проекта. Значения НЕ выводятся: только файл, строка и тип находки.
Запуск: python3 tools/secret_scan.py <папка>  (код возврата 1 — есть подозрительные находки)."""
import os, re, sys
P = {
 'Supabase secret key (sb_secret_)':      r'sb_secret_[A-Za-z0-9_\-]{10,}',
 'Supabase publishable key (sb_publishable_)': r'sb_publishable_[A-Za-z0-9_\-]{10,}',
 'JWT (eyJ…, в т.ч. anon/service_role)':   r'eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{5,}',
 'OpenAI/Anthropic-подобный ключ (sk-)':   r'\bsk-(?:ant-|proj-)?[A-Za-z0-9_\-]{20,}',
 'GitHub token':                           r'\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}',
 'AWS access key':                         r'\bAKIA[0-9A-Z]{16}\b',
 'Google API key':                         r'\bAIza[0-9A-Za-z_\-]{35}\b',
 'Slack token':                            r'\bxox[baprs]-[A-Za-z0-9\-]{10,}',
 'Приватный ключ (PEM)':                   r'-----BEGIN [A-Z ]*PRIVATE KEY-----',
 'Строка подключения с паролем':           r'postgres(?:ql)?://[^:\s/]+:[^@\s]{3,}@',
 'Присваивание пароля/секрета':            r'(?i)\b(password|passwd|secret|api[_-]?key|access[_-]?token|client[_-]?secret)\s*[:=]\s*["\'][^"\'\s]{6,}["\']',
}
INFO = {'Телефон (+7 …)': r'\+7[\s\-]?\(?\d{3}\)?[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}', 'E-mail': r'\b[\w.+-]+@[\w-]+\.[\w.-]+\b'}
root = sys.argv[1] if len(sys.argv) > 1 else '.'
hits, info = [], {}
for d, _, fs in os.walk(root):
    if any(x in d for x in ('node_modules', '.git', 'pgdata')): continue
    for f in fs:
        p = os.path.join(d, f)
        if f.startswith('.env') and not f.endswith('.example'): hits.append((p, 0, 'Файл .env в проекте'))
        try: lines = open(p, encoding='utf-8').read().split('\n')
        except Exception: continue
        for i, l in enumerate(lines, 1):
            for k, r in P.items():
                if re.search(r, l): hits.append((os.path.relpath(p, root), i, k))
            for k, r in INFO.items():
                for m in set(re.findall(r, l)): info.setdefault((k, m if k == 'E-mail' else m[:5] + '…'), set()).add(os.path.relpath(p, root))
print(f'Секреты: {len(hits)} находок')
for h in hits: print(f'  ⚠ {h[0]}:{h[1]} — {h[2]}')
print('Персональные данные (не секреты, но решите, публиковать ли):')
for (k, m), fs in sorted(info.items()): print(f'  • {k} {m} — файлов: {len(fs)}')
sys.exit(1 if hits else 0)
