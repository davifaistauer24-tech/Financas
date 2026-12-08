# Exportar para a planilha (formato 1)

Config → **Exportar para a planilha** baixa `financas-para-planilha-aaaa-mm-dd.zip`. Código: `src/exportar.js` (o inverso de `src/importer.js`). Serve para a volta app → Gastos.xlsm; a macro de importação no VBA (vba_src do repositório Planilha_financeira) ainda vai ser escrita.

## Regras gerais
- Um `.csv` por aba ou por bloco de aba. Colunas na mesma ordem da aba. A 1ª linha é o cabeçalho.
- Separador `;`. Campo entre aspas quando tem `;`, aspas, quebra de linha ou espaço no começo/fim; aspas dentro viram `""`. Observações podem ter quebra de linha dentro das aspas.
- UTF-8 com BOM, linhas CRLF. No VBA: `ADODB.Stream` com `Charset = "utf-8"` (o BOM é ignorado).
- Datas `aaaa-mm-dd` → `DateSerial`. Data e hora `aaaa-mm-ddThh:mm`. Mês `aaaa-mm`: gravar como texto (com apóstrofo), como as abas já guardam.
- Números com ponto decimal e sem milhar → `Val()` (lê o ponto em qualquer Windows). Vazio = célula vazia.
- Percentuais saem como estão guardados na aba: `% investir` e `Caixinhas_Config` em fração (0,04), `DB_Percentuais` em número inteiro (20), `Meta %` da Carteira em fração.
- **Cada arquivo traz a tabela inteira:** importar = apagar as linhas de dados da tabela e gravar as do CSV (não somar).
- `manifesto.json` lista arquivo, aba, onde gravar, colunas e quantas linhas. O `LEIA-ME.txt` traz o mesmo em texto.

## Arquivos
| Arquivo | Aba | Onde |
|---|---|---|
| Gastos | Gastos | Tabela1 A:G |
| Renda | Renda | Tabela2 A:E |
| Outras_entradas | Outras entradas | A:D desde a linha 2 |
| Acertos | Acertos | A:K desde a linha 2 |
| DB_Entradas | DB_Entradas | A:C (Campo `pm_ajuste`/`pm_pago`, Mês, Valor); o log G:L fica |
| DB_Percentuais | DB_Percentuais | A:E |
| DB_PlanoCongelado | DB_PlanoCongelado | A:H |
| DB_Notas | DB_Notas | A:B (chave `aaaa|mês por extenso`) |
| Caixinhas_Cadastro | Caixinhas_Cadastro | A:T (casar pelo cabeçalho) |
| Caixinhas_Config | Caixinhas_Config | A:C |
| Caixinhas_Dela | Caixinhas_Dela | A:E |
| Caixinhas_Saidas | Caixinhas_Saidas | A:D (criar a aba se faltar) |
| Caixinhas_Saldo | Caixinhas_Saldo | A:D |
| Aux_Cartoes_Pagamentos / _Alocacoes / _Conferencias | Aux_Cartoes | A:F / H:L / N:T |
| Assinaturas_Cadastro | Assinaturas_Cadastro | A:F (+ G:H ícone e cor da grade, se as colunas existirem) |
| Assinaturas_Config | Assinaturas_Config | A:C |
| Aux_Planejados_Itens / _Meses | Aux_Planejados | A:O / R:T |
| Aux_Grupos | Aux_Grupos | A:C (D Natureza fica) |
| Carteira_Classes | Carteira | tabela "Classe | Meta %" (Questionário, Fração) |
| Carteira_Ativos | Carteira | tabela de ativos pelo nome da coluna (Classe, Ticker, Qtd, Valor manual, Valor R$, Nota) |
| Carteira_Compras | Carteira_Compras | tabela "Data | Classe | Ticker | Qtd | Valor R$ | Aporte" |
| Carteira_Notas | Carteira_Notas | respostas R1..R11 por ticker |
| Desejos | Desejos | tabela "Item": B, C, D, E, H, K (as colunas calculadas ficam) |
| Carro_Config | Carro_Config | linhas abaixo de "Palavra | Tipo" |
| Liberdade_Historico | Liberdade | tabela J:P "Mês | Patrimônio | Custo | Meta | Liberdade | Aporte | Anos" |
| Config | — | `Nome;Valor`: nomes definidos (`cfg_*`, `cx_*`, `pp_*`, `cv_Meses`, `bd_FaseProj`, `plan_ValorHoraCent`), `lib_Extra` (célula que o nome aponta), `tema` (Consolidado!Z1), `saude.*` e `liberdade.*` (campos amarelos das abas, pelo rótulo) |

Fica de fora (a planilha recalcula no Atualizar): Painel_Mensal, Distribuição, Fechamentos, Aux_Burndown, Aux_ModeloRitmo, Previsão, Projeção, Correlação, Temas.

## Macro (a fazer)
Sugestão: `ImportarDoApp` num módulo novo. Pede o .zip, extrai com `Shell.Application` numa pasta temporária, confere `manifesto.json` (formato 1), lê cada CSV, apaga e grava a tabela, roda `BsInvalidar` e o Atualizar. Antes de tudo, `SalvarBackup`. Desligar eventos durante a gravação (Worksheet_Change do Consolidado, SheetChange de Gastos/Renda).
