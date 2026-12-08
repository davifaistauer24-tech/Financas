# Gera docs/mapa.md: uma linha por arquivo de src/ (descrição do topo, nome global, funções exportadas, rota da tela).
# Rodar depois de criar/renomear arquivo ou função exportada: python3 tools/mapa.py
import pathlib, re
raiz = pathlib.Path(__file__).resolve().parent.parent
src = raiz / 'src'
build = (raiz / 'tools' / 'build.py').read_text()
ordem = re.findall(r"'([a-z_]+\.js)'", build)
app = (src / 'app.js').read_text()
rotas = {}
for aba, glob in re.findall(r"E\.aba === '([a-z]+)'\) corpo \+= (\w+)\.", app):
    rotas.setdefault(glob, []).append(aba)
for aba, fn in re.findall(r"E\.aba === '([a-z]+)'\) corpo \+= (\w+)\(", app):
    rotas.setdefault('app.js:' + fn, []).append(aba)
linhas = ['# Mapa do app (gerado por tools/mapa.py — não editar à mão)', '',
          'Ordem = ordem de carga no index.html (tools/build.py). Lógica pura em arquivos sem "tela_"; telas em "tela_*" (sem cálculo).',
          'Validação de tudo contra o Gastos.xlsm: tools/validar.js. Cotações: supabase/functions/cotacoes/index.ts.', '',
          '| Arquivo | Global | O que faz | Exporta | Rota (E.aba) |', '|---|---|---|---|---|']
for f in ordem:
    p = src / f
    if not p.exists(): continue
    t = p.read_text()
    desc = []
    for l in t.splitlines():
        if l.startswith('//'): desc.append(l[2:].strip())
        elif desc or l.strip(): break
    d = ' '.join(desc)
    d = (d[:220] + '…') if len(d) > 220 else d
    g = re.search(r"root\.(\w+)\s*=\s*api", t)
    glob = g.group(1) if g else ('—' if f != 'app.js' else 'app')
    m = re.search(r"const api = \{([^}]*)\}", t)
    exp = ', '.join(x.strip() for x in m.group(1).split(',') if x.strip()) if m else ''
    exp = (exp[:200] + '…') if len(exp) > 200 else exp
    rota = ', '.join(rotas.get(glob, []))
    linhas.append(f"| {f} | {glob} | {d.replace('|', '/')} | {exp} | {rota} |")
fns = [(fn, abas) for fn, abas in rotas.items() if fn.startswith('app.js:')]
if fns:
    linhas += ['', 'Telas desenhadas dentro do app.js: ' + '; '.join(f"{fn[7:]} → {', '.join(a)}" for fn, a in fns) + '.']
linhas += ['', 'Convenções de app.js: botões `bt(key, ícone, título)` (lateral) e `it(...)` (menu Mais); clique por `data-xx` no closest() do listener de click; entrada por `data-xxin` no listener de change; contexto das telas = ctxVirada().']
(raiz / 'docs' / 'mapa.md').write_text('\n'.join(linhas) + '\n')
print(len(linhas), 'linhas')
