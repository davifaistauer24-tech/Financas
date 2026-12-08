# Minhas finanças (app web)

Um arquivo só (`index.html`). Abre no navegador de qualquer computador ou celular.

## 1. Publicar (GitHub Pages, grátis)
1. github.com > New repository > nome `financas` > Public > Create.
2. "uploading an existing file" > envie `index.html` (e `config.js`, se criar) > Commit.
3. Settings > Pages > Branch: `main` / root > Save.
4. Em ~1 min fica em `https://SEU-USUARIO.github.io/financas/`.
O código fica público; os dados não (ficam no Supabase, só com o seu login).

## 2. Nuvem (Supabase, grátis)
1. supabase.com > New project (região São Paulo). Guarde a senha do banco.
2. SQL Editor > New query > cole `supabase.sql` > Run.
3. Authentication > Sign In / Providers > Email: deixe ligado; desligue "Confirm email" (mais simples).
4. Project Settings > API: copie a Project URL e a chave `anon public`.
5. No app: Config > Nuvem > cole URL e chave > Ligar nuvem > Criar conta > Entrar.
6. Depois de criar a sua conta: Authentication > desligue "Allow new users to sign up".
7. Config > Importar Gastos.xlsm (uma vez). Nos outros aparelhos é só entrar.

Projeto grátis do Supabase pausa depois de 7 dias sem uso; é só reativar no site.

## 3. Cotações automáticas (Edge Function, grátis)
O navegador não pode chamar o Yahoo Finance direto; a função `cotacoes` do seu Supabase busca e repassa (cotações, câmbio, histórico de 5 anos para a Correlação, CDI e IPCA do Banco Central).
1. supabase.com > seu projeto > **Edge Functions** > **Deploy a new function** > **Via Editor**.
2. Nome: `cotacoes` (exatamente assim).
3. Apague o exemplo e cole todo o conteúdo de `supabase/functions/cotacoes/index.ts` (abra o arquivo no GitHub > botão "Copy raw file").
4. **Deploy function**. Deixe "Verify JWT" ligado (só quem está logado no app usa).
5. No app (logado): Mais > Carteira > **Atualizar cotações**. Depois disso atualiza sozinho ao abrir (a cada 4 h) e a Correlação recalcula 1×/mês.
Ativo com "Valor manual" (Tesouro, renda fixa) não usa cotação. Ticker diferente no Yahoo: `dados.carteira.yahoo` (ex.: B3 = `WEGE3.SA`, Londres = `CSPX.L`, cripto = `BTC-BRL`).

## Código
Mapa dos arquivos (o que cada um faz, funções exportadas, rota da tela): `docs/mapa.md`, refeito a cada `python3 tools/build.py`.

- `src/` — importer.js (lê o .xlsm), cartoes.js (Cartões e conta: ModuloCartoes), engine.js (motor: cascata, Ritmo completo com Projeção e Modelo do Ritmo, custo de vida), app.js (telas), style.css (cores = aba Temas).
- `python3 tools/build.py` gera o `index.html` (um arquivo só).
- `npm i xlsx@0.18.5 && node tools/validar.js Gastos.xlsm 2026-12-07` compara o motor com os valores da planilha (Painel_Mensal, Distribuição, Aux_Burndown com a Projeção, faixa do fim do mês, Pago dos cartões, custo de vida).
