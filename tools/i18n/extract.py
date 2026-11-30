# Popis tekstova sučelja koji još nemaju prijevod: python3 tools/i18n/extract.py web/app.js web/index.html web/model.js
# (ispis ide u /tmp/tr/src_keys.json; popis sadrži i upute AI-ju koje se ne prevode).
# Vadi tekstove sučelja iz izvornog koda: dijelove nizova i predložaka između HTML oznaka; umetnute vrijednosti ${…} postaju „#”.
import re, json, sys, os
NUM = re.compile(r'\d+(?:[.,]\d+)*'); PREF = re.compile(r'^(?:[ⓘ●+↶✓✔⚠★•→←▸▾✕×]\s+)+')
def literals(src):
    i, n, out = 0, len(src), []
    while i < n:
        c = src[i]
        if c == '/' and src[i+1:i+2] == '/':
            j = src.find('\n', i); i = n if j < 0 else j; continue
        if c == '/' and src[i+1:i+2] == '*':
            j = src.find('*/', i); i = n if j < 0 else j + 2; continue
        if c in '\'"':
            j = i + 1
            while j < n and src[j] != c and src[j] != '\n':
                j += 2 if src[j] == '\\' else 1
            out.append(src[i+1:j]); i = j + 1; continue
        if c == '`':
            j, buf, depth = i + 1, '', 0
            while j < n:
                ch = src[j]
                if ch == '\\': buf += src[j:j+2]; j += 2; continue
                if ch == '$' and src[j+1:j+2] == '{':
                    # preskoči izraz, ali ugniježđene predloške obradi posebno
                    k, d = j + 2, 1; inner_start = k
                    while k < n and d:
                        if src[k] == '`':
                            # ugniježđeni predložak: nađi njegov kraj (rekurzivno preko literals na podnizu)
                            m = k + 1; dd = 0
                            while m < n:
                                if src[m] == '\\': m += 2; continue
                                if src[m] == '$' and src[m+1:m+2] == '{': dd += 1; m += 2; continue
                                if src[m] == '}' and dd: dd -= 1; m += 1; continue
                                if src[m] == '`' and dd == 0: break
                                m += 1
                            k = m + 1; continue
                        if src[k] in '\'"':
                            q = src[k]; k += 1
                            while k < n and src[k] != q: k += 2 if src[k] == '\\' else 1
                            k += 1; continue
                        if src[k] == '{': d += 1
                        elif src[k] == '}': d -= 1
                        k += 1
                    out.extend(literals(src[inner_start:k-1]))
                    buf += '\x00'; j = k; continue
                if ch == '`': break
                buf += ch; j += 1
            out.append(buf); i = j + 1; continue
        i += 1
    return out
def segs(lit):
    lit = lit.replace('\\n', ' ').replace("\\'", "'").replace('\\"', '"').replace('\\`', '`')
    for part in re.split(r'<[^>]*>', lit):
        for sub in re.split(r'\x00', part) if False else [part]:
            t = re.sub(r'\s+', ' ', sub.replace('\x00', '#')).strip()
            t = re.sub(r'&[a-z]+;', ' ', t).strip()
            if len(t) < 2 or not re.search(r'[A-Za-zČĆĐŠŽčćđšž]{2}', t): continue
            yield t
def looks_text(t):
    if re.search(r'[čćđšžČĆĐŠŽ]', t): return True
    if re.fullmatch(r'[#\w\-./:\[\]=>#,*() "\']+', t) and ' ' not in t: return False       # identifikatori, selektori
    if re.search(r'[{};]|=>|\b(function|const|return|var|px|rgba?|solid|none|flex|grid)\b', t): return False
    words = re.findall(r'[A-Za-zčćđšž]{3,}', t)
    return len(words) >= 2 or (len(words) == 1 and t[0].isupper() and len(t) <= 30)
def keys_of(path):
    src = open(path, encoding='utf-8').read(); out = {}
    for lit in literals(src):
        for t in segs(lit):
            if looks_text(t):
                k = PREF.sub('', t).strip(); out.setdefault(NUM.sub('#', k), k)
    return out
if __name__ == '__main__':
    # rječnik se čita iz web/lang/en.js (dio „export const D = {…};” je valjan JSON)
    js = open(os.path.join(os.path.dirname(__file__), '..', '..', 'web', 'lang', 'en.js'), encoding='utf-8').read()
    D = json.loads(js[js.index('export const D = ') + 17: js.index(';\n// Patterns')]); have = set(NUM.sub('#', re.sub(r'\s+', ' ', k).strip()) for k in D)
    res = {}
    for f in sys.argv[1:]:
        for kn, k in keys_of(f).items():
            if kn not in have: res.setdefault(kn, k)
    keys = sorted(res.values(), key=lambda s: s.lower())
    json.dump(keys, open('/tmp/tr/src_keys.json', 'w', encoding='utf-8'), ensure_ascii=False)
    print(len(keys), sum(len(k) for k in keys))
