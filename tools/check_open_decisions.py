#!/usr/bin/env python3
"""Считает записи OPEN_DECISIONS.md и проверяет, что каждый ID решения из документов есть в реестре.
Запуск из корня проекта: python3 tools/check_open_decisions.py  (код возврата 1 — есть расхождения)."""
import re, glob, sys
reg = open('docs/audits/OPEN_DECISIONS.md', encoding='utf-8').read()
def section(a, b):
    s = reg.index(a); return reg[s:reg.index(b, s)]
A = re.findall(r'\n\| ([A-Z0-9]+-A\d+) \|', section('## 1. APPROVED', '## 2. OPEN'))
O = re.findall(r'\n\| ([A-Z0-9]+-O\d+) \|', section('## 2. OPEN', '## 3. PROPOSED'))
P = re.findall(r'\n\| ([A-Z0-9]+-P\d+) \|', section('## 3. PROPOSED', '## 4.'))
C = re.findall(r'\n\| ([A-Z0-9]+-O\d+) \|', reg[reg.index('## 5. Закрытые'):]) if '## 5. Закрытые' in reg else []  # закрытые вопросы: известны, но не считаются
known = set(A) | set(O) | set(P) | set(C)
problems = [f'дубль ID: {x}' for L in (A, O, P) for x in set(L) if L.count(x) > 1]
files = glob.glob('docs/specifications/[0-9][0-9]_*.md') + glob.glob('docs/audits/*.md') + glob.glob('docs/architecture/*.md') \
      + glob.glob('supabase/migrations/*.sql')
for f in files:
    for m in set(re.findall(r'\b([A-Z][A-Z0-9]{1,5}-[AOP]\d{1,2})\b', open(f, encoding='utf-8').read())):
        base = m
        if base not in known and not re.match(r'(OD|SA|BL|E|G|B)-', base):
            problems.append(f'{f}: ссылка на {m}, которого нет в реестре')
print(f'APPROVED: {len(A)} · OPEN: {len(O)} · PROPOSED: {len(P)} · всего: {len(A)+len(O)+len(P)}')
for p in sorted(set(problems)): print('  ⚠', p)
sys.exit(1 if problems else 0)
