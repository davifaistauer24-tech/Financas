# Uso do app (v1.19)

`src/uso.js` anota as telas, os botões e as janelas usados. **Nunca** anota valores, nomes, descrições nem o que é digitado: só os nomes fixos do código (lista `VALOR`); de qualquer outro botão fica só o tipo. O PIN fica de fora. Desliga e apaga em Configurações › Uso do app.

## Onde fica
- No aparelho: `localStorage['financas.uso']`.
- Na nuvem: tabela `public.financas`, coluna `dados` (jsonb), chave `uso`: `dados->'uso'->'<aparelho>'->'semanas'->'<segunda-feira>'`. Não há tabela nem coluna nova.
- Vai de carona quando o app grava outra coisa (um gasto, a cotação automática ao abrir). O fim da última sessão pode chegar só na gravação seguinte.
- Guarda as últimas 8 semanas em que houve uso, por aparelho. Aparelho parado há 120 dias sai.
- `dados->'usoDesligado' = true`: registro desligado, sem dados.

## Campos de cada aparelho
`tipo` (celular ou computador, pela largura da tela), `desde` e `ate` (primeiro e último dia anotados), `semanas`.

## Campos de cada semana
| Campo | O que é |
|---|---|
| `versao` | última versão do app usada naquela semana (nomes de telas e botões podem mudar entre versões) |
| `dias` | dias com uso |
| `aberturas` | vezes que o app foi aberto (ou voltou depois de 5 min fora) |
| `horas` | aberturas por período: [0–6h, 6–12h, 12–18h, 18–24h] |
| `telas.<tela>.n` | vezes que a tela abriu |
| `telas.<tela>.seg` | segundos nela (parado mais de 1 min conta 1 min) |
| `telas.<tela>.voltas` | abriu, não tocou em nada e voltou em menos de 8 s |
| `telas.<tela>.fundo` ÷ `fundoN` | até onde rolou, em média (% da altura) |
| `acoes."tela\|ação"` | toques. `ir:x` abre a tela x; `abre:x` tocou na linha que guarda x (v1.22); `campo:x` mudou um campo; `janela y\|ação` foi dentro da janela y. As 60 mais usadas da semana |
| `caminhos."a>b"` | foi da tela a para a b. Os 40 mais usados |
| `janelas.<janela>` | `n` vezes que fechou, `salvou` gravações, `segSalvar` segundos somados das que gravaram, `desistiu` fechou sem gravar, `desistiuDepoisDeMexer` dessas, as em que já havia digitado |
| `vazio.<tela>` | toques em lugar que não faz nada |
| `insistiu."tela\|ação"` | 4 toques seguidos no mesmo botão (nas setas de mês é normal) |

Nomes das telas: `TITULOS` em `src/app.js`. Uma tela que não aparece em `telas` não foi aberta no período. Janelas: `fmNovo` Novo gasto, `fmGasto` Editar gasto, `fmRenda` Renda, `fmAss` Assinatura, `fmPlan` Gasto programado, `fmPar` Parcelas; as outras levam o nome do botão que as abriu.

## Quanto uso basta
- **Muito usado, voltas e desistências:** 14 dias corridos, 10 dias com uso e 100 toques. Uma volta ou desistência só conta como padrão com 5 casos ou mais.
- **Quase nunca usado:** 35 dias corridos e 20 dias com uso, para passar por uma virada de mês (Virada, Aporte e Orçamento são de uma vez por mês).
- **Celular × computador:** 20 aberturas em cada um.
- Mudou a tela numa versão nova: comparar só semanas com a mesma `versao`.

## Como ler (só SELECT)
Não ler o resto de `dados`: são os gastos.

```sql
with s as (
  select a.key as aparelho, a.value->>'tipo' as tipo, a.value->>'desde' as desde, w.key as semana, w.value as v
  from public.financas f, jsonb_each(f.dados->'uso') a, jsonb_each(a.value->'semanas') w
), n as (
  select tipo, 'tela' as grupo, t.key as nome, c.key as medida, c.value::numeric as q from s, jsonb_each(coalesce(v->'telas', '{}')) t, jsonb_each_text(t.value) c
  union all select tipo, 'janela', t.key, c.key, c.value::numeric from s, jsonb_each(coalesce(v->'janelas', '{}')) t, jsonb_each_text(t.value) c
  union all select tipo, 'acao', c.key, 'n', c.value::numeric from s, jsonb_each_text(coalesce(v->'acoes', '{}')) c
  union all select tipo, 'caminho', c.key, 'n', c.value::numeric from s, jsonb_each_text(coalesce(v->'caminhos', '{}')) c
  union all select tipo, 'vazio', c.key, 'n', c.value::numeric from s, jsonb_each_text(coalesce(v->'vazio', '{}')) c
  union all select tipo, 'insistiu', c.key, 'n', c.value::numeric from s, jsonb_each_text(coalesce(v->'insistiu', '{}')) c
  union all select tipo, 'geral', 'aberturas', 'n', (v->>'aberturas')::numeric from s where v ? 'aberturas'
  union all select 'todos', 'geral', 'dias com uso', 'n', count(distinct d) from s, jsonb_array_elements_text(coalesce(v->'dias', '[]')) d
  union all select 'todos', 'geral', 'dias corridos', 'n', current_date - min(desde)::date + 1 from s having count(*) > 0
)
select tipo, grupo, nome, medida, sum(q) as total from n group by 1, 2, 3, 4 order by 2, 1, 5 desc;
```

Semanas e versões: `select a.key, a.value->>'tipo', w.key, w.value->>'versao', w.value->'dias' from public.financas f, jsonb_each(f.dados->'uso') a, jsonb_each(a.value->'semanas') w order by 3;`
