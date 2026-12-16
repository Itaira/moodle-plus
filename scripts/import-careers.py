#!/usr/bin/env python3
"""Copy the Career data from the TAUy project into this app (public/careers.json).

The data lives in TAUy as SQL seed files (supabase/migrations/*careers*.sql): `career_courses` and `career_roles`
rows written as `insert ... values (...)`. This reads those statements in file order (a later file may replace a
role with the same slug, like the database's `on conflict ... do update`) and writes one JSON file with the Hebrew
texts the Career screen shows. Run it again whenever the TAUy data changes:

    python3 scripts/import-careers.py ../tauy
"""
import glob, json, os, re, sys

def tuples(sql, i):
    """The (...) groups of a VALUES list starting at position i, each as a list of Python values.
    Stops at the first thing after a group that is not a comma (`on conflict`, `;`)."""
    out, n = [], len(sql)
    while True:
        while i < n and sql[i].isspace(): i += 1
        if i >= n or sql[i] != '(':
            return out
        i += 1
        row, cur = [], None
        while True:
            c = sql[i]
            if c == "'":                      # a string; '' is an escaped quote
                j, buf = i + 1, []
                while True:
                    if sql[j] == "'":
                        if sql[j + 1:j + 2] == "'":
                            buf.append("'"); j += 2; continue
                        break
                    buf.append(sql[j]); j += 1
                cur = ''.join(buf); i = j + 1
            elif sql.startswith('array[', i):  # array['a', 'b']::text[]
                j = sql.index(']', i)
                cur = [x.replace("''", "'") for x in re.findall(r"'((?:[^']|'')*)'", sql[i + 6:j])]
                i = j + 1
                if sql.startswith('::text[]', i): i += 8
            elif c == ',':
                row.append(cur); cur = None; i += 1
            elif c == ')':
                row.append(cur); i += 1; break
            elif c.isdigit():
                j = i
                while sql[j].isdigit(): j += 1
                cur = int(sql[i:j]); i = j
            else:
                i += 1
        out.append(row)
        while i < n and sql[i].isspace(): i += 1
        if i < n and sql[i] == ',': i += 1

def inserts(text, table):
    """(columns, rows) for every `insert into public.<table> (...) values ...` in the file."""
    for m in re.finditer(r'insert into public\.%s\s*\(([^)]*)\)\s*values' % table, text):
        yield [c.strip() for c in m.group(1).split(',')], tuples(text, m.end())

def main():
    tauy = sys.argv[1] if len(sys.argv) > 1 else '../tauy'
    files = sorted(glob.glob(os.path.join(tauy, 'supabase', 'migrations', '*careers*.sql')))
    if not files: sys.exit('no careers migrations found under ' + tauy)
    courses, roles = {}, {}
    for f in files:
        text = re.sub(r'(?m)^\s*--[^\n]*$', '', open(f, encoding='utf-8').read())  # whole-line comments may hold quotes and brackets
        for cols, rows in inserts(text, 'career_courses'):
            for r in rows:
                d = dict(zip(cols, r)); assert len(r) == len(cols), (f, r)
                courses[d['code']] = {'code': d['code'], 'name': d['name_he'], 'area': d['area']}
        for cols, rows in inserts(text, 'career_roles'):
            for r in rows:
                assert len(r) == len(cols), (f, len(r), len(cols), r[:2])
                d = dict(zip(cols, r))
                roles[d['slug']] = {
                    'slug': d['slug'], 'title': d['title_he'], 'titleEn': d['title_en'], 'family': d['family'],
                    'summary': d['summary_he'], 'day': d['day_to_day_he'],
                    'entry': [d['entry_min'], d['entry_max']], 'mid': [d['mid_min'], d['mid_max']], 'senior': [d['senior_min'], d['senior_max']],
                    'basis': d['salary_basis'], 'note': d['salary_note_he'],
                    'employers': d['employers'], 'courses': d['course_codes'],
                    'source': {'name': d['source_name'], 'url': d['source_url'], 'year': d['source_year']},
                    'order': d['sort_order'],
                }
    used = {c for r in roles.values() for c in r['courses']}
    missing = sorted(used - set(courses))
    if missing: sys.exit('roles point at courses that are not in career_courses: ' + ', '.join(missing))
    data = {
        'from': 'TAUy (supabase/migrations/*careers*.sql)', 'files': [os.path.basename(f) for f in files],
        'roles': sorted(roles.values(), key=lambda r: (r['order'], r['slug'])),
        'courses': {c: courses[c]['name'] for c in sorted(used)},
    }
    # Not in a folder called data/: .gitignore and .vercelignore both skip every folder with that name.
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'careers.json')
    json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    fam = {}
    for r in data['roles']: fam[r['family']] = fam.get(r['family'], 0) + 1
    print(f"{len(data['roles'])} roles, {len(data['courses'])} courses used ({len(courses)} seeded) -> {os.path.normpath(out)} ({os.path.getsize(out)} bytes)")
    print('families:', fam, '| derived:', sum(r['basis'] == 'derived' for r in data['roles']))

main()
