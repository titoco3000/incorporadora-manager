# Plano: carregamento de dados em maior volume

Escrito em 18/12/2026. Nada daqui foi implementado ainda.

## Como é hoje

`GET /api/table/:table` devolve a tabela inteira. Busca, filtros, ordenação, totais e o arquivo para
Excel são feitos no navegador, sobre todas as linhas (`DataTable.svelte`, `src/lib/tables.ts`). A tela
desenha 150 linhas e acrescenta mais ao rolar, mas os dados já estão todos no navegador.

A única tabela que cresce sem parar é `transaction`. As outras continuam como estão em todas as etapas.

Medidas com dados fictícios, servidor local e processador 4x mais lento (sem o tempo de internet):

| Transações | Download | Abrir | Buscar |
| ---------- | -------- | ----- | ------ |
| 2 mil      | 0,3 MB   | 0,9 s | 0,3 s  |
| 10 mil     | 1,5 MB   | 0,7 s | 0,4 s  |
| 30 mil     | 4,4 MB   | 1,0 s | 0,9 s  |

O limite rígido é a resposta do Lambda, de 6 MB. A resposta viaja como texto dentro de outro JSON, e
30 mil transações já ocupam 5,2 MB. A tabela deixa de abrir por volta de **35 mil transações**.

## Quando fazer cada etapa

| Etapa                           | Quando                                        | Tamanho |
| ------------------------------- | --------------------------------------------- | ------- |
| 1. Comprimir as respostas       | Já: pouco código e nenhuma mudança na tela    | Pequena |
| 2. Abrir só o período escolhido | Perto de 10 mil transações, ou se ficar lento | Média   |
| 3. Consulta completa no backend | Se um único período passar de 10 mil linhas   | Grande  |

Contar as transações de produção antes de começar. É possível que a etapa 3 nunca seja necessária.

## Etapa 1: comprimir as respostas

- Usar o middleware `compress()` do Hono em `api/src/app.ts`. O adaptador do Lambda já trata
  respostas comprimidas.
- A compressão precisa ser feita no Lambda: a do CloudFront só acontece depois do limite de 6 MB.
- Medido: 30 mil transações caem de 4,5 MB para 0,8 MB. Em base64, como o Lambda envia, 1,1 MB. O
  limite sobe para algo perto de 170 mil transações.
- Não muda o trabalho do navegador, que continua recebendo todas as linhas.

Conferir em dev: `content-encoding: gzip` na resposta de `/api/table/transaction`, e login, gravação e
erros funcionando como antes.

## Etapa 2: abrir só o período escolhido

A tabela de transações abre em "Este ano" e o backend devolve só esse período. Busca, filtros,
ordenação, totais e Excel continuam no navegador, sem mudança de código.

- API: `/api/table/transaction` aceita `date_de` e `date_ate`, os mesmos nomes do endereço da página.
- Site: `table/[table]/+page.ts` repassa essas datas. Mudar o período faz uma nova carga; hoje
  `saveInAddress()` só troca o endereço.
- O período padrão vale para quem entra pelo menu. Links com filtros e sem data continuam mostrando
  tudo, senão os números da página inicial deixariam de bater com a tabela.
- "Todo o período" continua disponível e traz tudo.
- Índice em `transaction (date)`.

Cuidado principal: buscar algo antigo e não achar. Quando a busca não achar nada, mostrar
"Nada em Este ano" e um botão "Procurar em todo o período".

## Etapa 3: consulta completa no backend

Busca, filtros, ordenação, totais e páginas precisam mudar **juntos**. Paginar sozinho deixaria totais,
ordenação e Excel errados, porque o navegador só teria parte das linhas.

### API

`GET /api/table/transaction?<filtros>&busca=&ordem=date&direcao=desc&pagina=0`

```json
{ "rows": [], "count": 1234, "total": 30000, "income": "0.00", "expense": "0.00" }
```

- Filtros com os mesmos nomes do endereço de hoje (`companyId=3`, `date_de=`, `value_ate=`), para que
  links e "Voltar" continuem valendo.
- 150 linhas por página. Ordem sempre desempatada por `id desc`, com células vazias no fim.
- Colunas de ordenação e filtro vêm de uma lista fixa, nunca direto do endereço para o SQL.
- Totais e contagem calculados com as mesmas condições das linhas, sem paginação.
- Opções do filtro de cada coluna: `GET /api/table/transaction/options/:coluna`, que aplica os outros
  filtros, como a tela faz hoje.

### Site

- `DataTable` passa a pedir dados ao mudar filtro, ordem ou busca (busca com espera de 300 ms) e
  descarta respostas que chegam fora de ordem.
- Ao rolar até o fim, pede a próxima página e ignora `id` repetido.
- Depois de salvar, excluir ou desfazer, recarrega desde o começo e mantém a posição da tela.
- As outras tabelas continuam no modo atual.

### Excel

O arquivo precisa ter todas as linhas do filtro. O navegador pede essas linhas em blocos de 5 mil,
por `id`, junta, ordena e usa o `toCsv()` que já existe.

Gerar o arquivo inteiro no backend também funcionaria, mas esbarra no mesmo limite de 6 MB e duplica
a formatação. Em blocos não há esse limite. Mostrar o andamento e, se um bloco falhar, não entregar
arquivo incompleto.

### Banco

- Índices em `transaction`: `(date, id)`, `(company_id, date)`, `(building_id, date)` e
  `(transaction_type_id, date)`. Criar só os que a medição justificar, pois cada um encarece a gravação.
- A busca ignora acentos e olha também os nomes de empresa, tipo e imóvel. Reaproveitar a expressão
  `lower(translate(...))` de `drizzle/0001_unique_names.sql`, com `join` para os nomes.
- Essa busca lê todas as linhas do período. Medir em dev, no Aurora DSQL, antes de decidir: o Postgres
  local não serve de referência.
- Confirmar no DSQL a ordem de nomes com acento. Se for diferente, ordenar pela mesma expressão.

## Conferência das etapas 2 e 3

1. Gerar 50 mil transações fictícias em um banco local separado.
2. Comparar com a versão atual, para os mesmos filtros: quantidade, totais, ordem das linhas e o
   arquivo para Excel.
3. Testar F5, "Voltar", links da página inicial, edição e "Desfazer" com filtros ativos.
4. Meta: abrir em até 1,5 s e responder a filtro em até 0,5 s, medido em dev pela internet.
