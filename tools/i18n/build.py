import json, re, os
HERE = os.path.dirname(os.path.abspath(__file__))
strings = {}; patterns = []
for f in ['en_part1.txt','en_part2.txt','en_part3.txt','en_part4.txt']:
    for line in open(os.path.join(HERE, f), encoding='utf8'):
        line = line.rstrip('\n')
        if not line.strip(): continue
        pt, en = line.split(' ⟶ ', 1)
        strings[pt.strip()] = en.strip()
for line in open(os.path.join(HERE, 'en_patterns.txt'), encoding='utf8'):
    line = line.rstrip('\n')
    if not line.strip(): continue
    pt, en = line.split(' ⟶ ', 1)
    patterns.append([pt.strip(), en.strip()])
# modelos mais específicos primeiro (mais texto fixo)
patterns.sort(key=lambda p: -len(re.sub(r'\{\d+\}', '', p[0])))
out = '// Tradução para o inglês (gerada por tools/i18n). Chave = texto em português do código.\n'
out += 'export const strings = ' + json.dumps(strings, ensure_ascii=False, indent=1) + ';\n\n'
out += '// Frases com valores: {0}, {1}… são trocados pelos valores reais.\nexport const patterns = ' + json.dumps(patterns, ensure_ascii=False, indent=1) + ';\n'
import os
os.makedirs(os.path.join(HERE, '..', '..', 'src', 'renderer', 'locales'), exist_ok=True)
open(os.path.join(HERE, '..', '..', 'src', 'renderer', 'locales', 'en.js'), 'w', encoding='utf8').write(out)
ex = json.load(open(os.path.join(HERE, 'extracted.json')))
same = set(l.rstrip('\n').replace('\\n', '\n') for l in open(os.path.join(HERE, 'iguais.txt'), encoding='utf8') if not l.startswith('#'))
missing = [s for s in ex['strings'] if s not in strings and s not in same]
print(len(strings), 'strings,', len(patterns), 'patterns; extracted not translated:', len(missing))
for m in missing: print('  -', repr(m)[:110])
