import pathlib
raiz = pathlib.Path(__file__).resolve().parent.parent
src = raiz/'src'
css = (src/'style.css').read_text()
js = '\n'.join((src/f).read_text() for f in ['graf.js','pergunta.js','gaveta.js','sincro.js','juntar.js','temas.js','importer.js','cartoes.js','ciclo.js','engine.js','parcelas.js','projecao.js','auto.js','modelo.js','virada.js','tela_virada.js','tendencia.js','lupa_ritmo.js','caixinhas.js','conjunta.js','diagnostico.js','planejarpct.js','micro.js','icones_svg.js','micro_app.js','icones.js','tela_caixinhas.js','liberdade.js','saude.js','tela_saude.js','tela_liberdade.js','carteira.js','patrimonio.js','mapacalor.js','fluxo.js','tela_analises.js','estratificacao.js','grupos.js','limites.js','tela_estrat.js','previsao.js','tela_previsao.js','tela_projecao.js','acertos.js','rendas.js','tela_acertos.js','desejos.js','tela_desejos.js','cotacoes.js','aporte.js','tela_aporte.js','tela_plano.js','planejados_ano.js','tela_planejados.js','tela_correlacao.js','lembretes.js','pendencias.js','tela_inicio.js','tela_cv.js','novogasto.js','desfazer.js','tela_novogasto.js','exportar.js','tela_extrato.js','moeda.js','bloqueio.js','uso.js','explorar.js','fotos.js','tela_quadro.js','app.js'])
import datetime
import subprocess, zoneinfo
ramo = subprocess.run(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], capture_output=True, text=True, cwd=raiz).stdout.strip()
VERSAO = (ramo if ramo.startswith('v') else 'dev') + ' · ' + datetime.datetime.now(zoneinfo.ZoneInfo('America/Sao_Paulo')).strftime('%d/%m %H:%M')
js = "window.VERSAO_APP = '" + VERSAO + "';\n" + js
html = f'''<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="theme-color" content="#2F5D8A">
<title>Minhas finanças</title>
<link rel="manifest" href="manifest.json">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Finanças">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230f8b8d'/%3E%3Cpath d='M14 44 L28 30 L36 38 L50 20' stroke='white' stroke-width='6' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
<style>
{css}</style>
<script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js" defer></script>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js" defer></script>
<script src="config.js" defer onerror="this.remove()"></script>
</head>
<body>
<main class="app" id="app"></main>
<nav class="abas" id="abas"></nav>
<dialog id="dlg"></dialog>
<script>
window.addEventListener('DOMContentLoaded', function () {{
{js}
}});
</script>
</body>
</html>
'''
(raiz/'index.html').write_text(html)
print(len(html))

# mapa dos arquivos (docs/mapa.md) sempre junto com o build
subprocess.run(['python3', str(raiz / 'tools' / 'mapa.py')], check=False)
