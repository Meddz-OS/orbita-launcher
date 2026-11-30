import re, glob, json, sys
import os
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..') + os.sep
files = sorted(glob.glob(ROOT+'src/renderer/js/*.js')) + [ROOT+'main.js'] + sorted(glob.glob(ROOT+'src/main/**/*.js', recursive=True))
skipfiles = ('i18n.js','demo.js','sounds.js','music.js','nav.js')
PT = re.compile(r'[ãçéêóúíáõâÁÉÍÓÚÃÕÇ]|\b(de|do|da|dos|das|para|com|não|jogo|jogos|você|seu|sua|uma?|os|as|no|na|em|ao|pelo|pela|e|ou|se|que|por)\b', re.I)
CODEY = re.compile(r'^[\w.:/#\-\[\]*+?^$|(){}\\=<>&;,%@!]*$|<path|<svg|https?://|\.(js|css|json|png|svg|exe|dll|ini|m3u)\b|^\s*$|=>|\bfunction\b|querySelector|^--|^[a-z0-9_-]+( [a-z0-9_-]+)*$')
LOGCTX = re.compile(r'(\.log\(|hotkey\.log\(|log\(|console\.\w+\(|Write-Log|throw new Error\(\s*$)')
seen = {}; pats = {}
def unesc(t):
    return re.sub(r'\\(.)', lambda m: {'n': '\n', 'r': '\r', 't': '\t'}.get(m.group(1), m.group(1)), t)
def add(t, f, kind):
    t = unesc(t).strip()
    if t.startswith('<') or '=>' in t or 'forEach' in t or t.startswith('-') or t.startswith('%') or t.startswith('.'): return
    if f.endswith('portable.js') and '\n' in t: return
    if not t or len(t) < 2: return
    if kind == 's':
        if CODEY.match(t) and not PT.search(t) and not re.match(r'^[A-ZÀ-Ú][a-zà-ú]+( [A-Za-zÀ-ú]+)*[.…:!?]?$', t): return
        if not re.search(r'[A-Za-zÀ-ú]{2,}', t): return
        words = re.findall(r'[A-Za-zÀ-ú]+', t)
        if len(words) == 1 and not re.match(r'^[A-ZÀ-Ú]', t) and not PT.search(t): return
        if re.match(r'^[a-z]+[A-Z]\w*$', t): return  # camelCase
        seen.setdefault(t, set()).add(f.split('/')[-1])
    else:
        pats.setdefault(t, set()).add(f.split('/')[-1])
for f in files:
    if f.endswith(skipfiles) or 'shots' in f: continue
    s = open(f, encoding='utf8').read()
    s_nocomment = re.sub(r'/\*[\s\S]*?\*/', '', s)
    s_nocomment = re.sub(r'(^|[^:\\\'"`])//[^\n]*', r'\1', s_nocomment)
    main = '/src/main/' in f or f.endswith('main.js')
    for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`", s_nocomment):
        before = s_nocomment[max(0, m.start()-40):m.start()]
        if LOGCTX.search(before): continue
        if re.search(r'(require|import|from|querySelector(All)?|addEventListener|classList\.\w+|getElementById|ipcMain\.handle|invoke|on)\(\s*$|\bfrom\s*$|class:\s*$|\bcls:\s*$|id:\s*$|icon:\s*$|value:\s*$|key:\s*$|kind:\s*$|type:\s*$|source:\s*$|status:\s*$|presetId:\s*$|platform:\s*$|mode:\s*$|\[\s*$', before): continue
        if m.group(1) is not None or m.group(2) is not None:
            t = (m.group(1) if m.group(1) is not None else m.group(2))
            if main and not PT.search(t): continue
            add(t, f, 's')
        else:
            t = m.group(3)
            if '${' not in t:
                if main and not PT.search(t): continue
                add(t, f, 's'); continue
            # modelo: troca ${...} por {n}
            out=''; i=0; n=0; depth=0
            while i < len(t):
                if t.startswith('${', i):
                    j=i+2; d=1
                    while j < len(t) and d:
                        if t[j]=='{': d+=1
                        elif t[j]=='}': d-=1
                        j+=1
                    out += '{%d}' % n; n += 1; i = j
                else: out += t[i]; i += 1
            core = re.sub(r'\{\d+\}', '', out)
            if not re.search(r'[A-Za-zÀ-ú]{3,}', core): continue
            if main and not PT.search(core): continue
            if re.search(r'<path|https?://|\\\\|\.(css|ini|exe)', out): continue
            # modelos que começam/terminam só com valor e espaço viram mais genéricos; mantém
            add(out.strip(), f, 'p')
json.dump({'strings': sorted(seen), 'patterns': sorted(pats)}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'extracted.json'),'w'), ensure_ascii=False, indent=0)
print(len(seen), 'strings,', len(pats), 'patterns')
